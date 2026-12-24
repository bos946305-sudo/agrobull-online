'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const attachTournament = require('../server-tournament');

function harness(startCardsRoom) {
  const rooms = new Map();
  const sockets = new Map();
  const broadcasts = [];
  const removed = [];
  const io = {
    sockets: { sockets },
    on(event, fn) { assert.equal(event, 'connection'); this.connect = fn; },
    to(code) { return { emit(event, data) { broadcasts.push({ code, event, data }); } }; },
    startCardsRoom
  };
  function leaveRoom(socket) {
    const { roomCode, playerId } = socket.data;
    const room = rooms.get(roomCode);
    if (!room) return;
    const index = room.players.findIndex(player => player.id === playerId);
    if (index !== -1) room.players.splice(index, 1);
    socket.leave(roomCode);
    socket.data.roomCode = null;
    socket.data.playerId = null;
    if (!room.players.length) rooms.delete(roomCode);
    removed.push(socket.id);
  }

  let poll;
  let now = Date.now();
  const oldInterval = global.setInterval;
  try {
    global.setInterval = (fn, ms) => {
      assert.equal(ms, 1000);
      poll = fn;
      return { unref() {} };
    };
    attachTournament(io, { rooms, getRoomForSocket: s => rooms.get(s.data.roomCode), sendLobby() {}, leaveRoom });
  } finally {
    global.setInterval = oldInterval;
  }
  assert.equal(typeof poll, 'function');

  function tick(ms = 1000) {
    now += ms;
    const oldNow = Date.now;
    try { Date.now = () => now; poll(); }
    finally { Date.now = oldNow; }
  }

  function makeSocket(n) {
    const s = {
      id: `socket-${n}`, connected: true, data: { accountId: `account-${n}` },
      handlers: {}, messages: [], memberships: new Set(),
      on(event, fn) { this.handlers[event] = fn; },
      use(fn) { this.middleware = fn; },
      emit(event, data) { this.messages.push({ event, data }); },
      join(code) { this.memberships.add(code); },
      leave(code) { this.memberships.delete(code); }
    };
    sockets.set(s.id, s);
    io.connect(s);
    return s;
  }

  async function open({ full = false } = {}) {
    const participants = Array.from({ length: full ? 8 : 4 }, (_, i) => makeSocket(i + 1));
    await participants[0].handlers.tournamentCreate({ size: 8, name: 'Player 1' });
    const tournament = [...io.tournaments.values()][0];
    for (const s of participants.slice(1)) {
      await s.handlers.tournamentJoin({ id: tournament.id, name: s.id });
    }
    tick(full ? 1000 : 5 * 60 * 1000 + 1000);
    assert.equal(tournament.state, 'running');
    assert.equal(broadcasts.length, full ? 2 : 1);
    assert.equal(broadcasts[0].data.startsIn, 5);
    return { tournament, participants, tables: tournament.rounds[0] };
  }

  return { rooms, sockets, removed, tick, open, leaveRoom };
}

function testClientClosure() {
  const handlers = {};
  const outgoing = [];
  const exits = [];
  let saved = JSON.stringify({ code: 'ABCD', playerId:'#old' });
  const sandbox = {
    window: {}, room: 'ABCD', selfId: '#old',
    document: {
      head: { appendChild() {} }, body: { appendChild() {} },
      createElement() { return { style: {}, addEventListener() {} }; }, querySelector() { return null; }
    },
    socket: { on(event, fn) { handlers[event] = fn; }, emit(...args) { outgoing.push(args); } },
    localStorage: { getItem() { return saved; }, removeItem() { saved = null; } },
    exitTable(send) { exits.push(send); }
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/agro-tournament.js'), 'utf8'), sandbox);
  handlers.tournamentRoomClosed({ code: 'NEW1', playerId: '#old' });
  handlers.tournamentRoomClosed({ code: 'ABCD', playerId: '#other' });
  assert.equal(exits.length, 0);
  assert(saved);
  handlers.tournamentRoomClosed({ code: 'ABCD', playerId: '#old' });
  assert.deepEqual(exits, [false]);
  assert.equal(saved, null);
  assert.equal(outgoing.length, 0, 'the client must not send leaveRoom after a server closure');

  // Even reuse of the same code cannot clear a different/new seat.
  sandbox.selfId = '#new';
  saved = JSON.stringify({ code: 'ABCD', playerId:'#new' });
  handlers.tournamentRoomClosed({ code: 'ABCD', playerId: '#old' });
  assert.deepEqual(exits, [false]);
  assert(saved.includes('#new'));
}

async function testRealTransport() {
  const { createServer } = require('node:http');
  const { once } = require('node:events');
  const { Server } = require('socket.io');
  const { io: clientOf } = require('socket.io-client');
  const server = createServer();
  const io = new Server(server);
  const rooms = new Map();
  let nextAccount = 0;
  let attempts = 0;
  let poll;
  let now = Date.now();
  const clients = [];
  io.use((socket, next) => { socket.data.accountId = 'test-account-' + (++nextAccount); next(); });
  io.startCardsRoom = room => {
    if (++attempts === 1) return false;
    room.game = { phase: 'playing' };
    io.to(room.code).emit('gameState', { roomCode: room.code, phase: room.game.phase });
    return true;
  };
  const realInterval = global.setInterval;
  try {
    global.setInterval = fn => { poll = fn; return { unref() {} }; };
    attachTournament(io, {
      rooms,
      getRoomForSocket: s => rooms.get(s.data.roomCode), sendLobby() {},
      leaveRoom(socket) {
        const code = socket.data.roomCode;
        socket.leave(code);
        const players = rooms.get(code)?.players;
        const idx = players?.findIndex(p => p.id === socket.data.playerId);
        if (idx >= 0) players.splice(idx, 1);
        socket.data.roomCode = socket.data.playerId = null;
      }
    });
  } finally {
    global.setInterval = realInterval;
  }
  const tick = delta => {
    const realNow = Date.now;
    try { now += delta; Date.now = () => now; poll(); }
    finally { Date.now = realNow; }
  };
  function wait(socket, event) {
    return new Promise((resolve, reject) => {
      const callback = data => { clearTimeout(deadline); resolve(data); };
      const deadline = setTimeout(() => { socket.off(event, callback); reject(new Error(`timeout: ${event}`)); }, 2500);
      socket.once(event, callback);
    });
  }
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const url = `http://127.0.0.1:${server.address().port}`;
    for (let i = 0; i < 4; i++) {
      const s = clientOf(url, { transports: ['websocket'], reconnection: false, forceNew: true, autoConnect: false });
      clients.push(s);
      const p = wait(s, 'connect');
      s.connect();
      await p;
    }
    const first = clients[0];
    const created = wait(first, 'tournamentData');
    first.emit('tournamentCreate', { size: 8, name: 'Owner' });
    const id = (await created).mine.id;
    for (const [i, s] of clients.slice(1).entries()) {
      const joined = wait(s, 'tournamentData');
      s.emit('tournamentJoin', { id, name: `Player ${i + 1}` });
      assert.equal((await joined).mine.id, id);
    }
    const seated = wait(first, 'joined');
    tick(5 * 60 * 1000 + 1000);
    const { roomCode, playerId } = await seated;
    const retry = wait(first, 'tournamentInfo');
    tick(5000);
    assert.match((await retry).message, /снова/);
    const playing = wait(first, 'gameState');
    tick(2000);
    assert.equal((await playing).phase, 'playing');
    assert.equal(attempts, 2);
    rooms.get(roomCode).game = { phase: 'finished', winnerId: playerId };
    tick(1000);
    const closed = Promise.all(clients.map(s => wait(s, 'tournamentRoomClosed')));
    const finished = wait(first, 'tournamentDone');
    tick(8000);
    assert((await closed).every(p => p.code === roomCode && p.playerId));
    assert.equal((await finished).champion, 'Owner');
    assert.equal(rooms.size, 0);
  } finally {
    clients.forEach(s => s.close());
    await io.close();
  }
}

async function test() {
  {
    let calls = 0;
    const env = harness(room => {
      if (++calls === 1) return false;
      room.game = { phase: 'playing' };
      return true;
    });
    const { tournament, tables: [table], participants } = await env.open();
    const room = table.room;
    const member = participants[0];
    let readinessResult;
    member.middleware(['setReady', false], err => { readinessResult = err; });
    assert(readinessResult instanceof Error, 'tournament-ready state is automatic');
    env.tick(4999);
    assert.equal(calls, 0);
    env.tick(1);
    assert.equal(calls, 1);
    assert(room.players.every(player => player.ready));
    assert(member.messages.some(({ event, data }) => event === 'tournamentInfo' && /снова/.test(data.message)));
    env.tick(1499);
    assert.equal(calls, 1);
    env.tick(1);
    assert.equal(calls, 2);
    assert.equal(room.game.phase, 'playing');
    env.tick(10000);
    assert.equal(calls, 2, 'an active game is never restarted');

    const winner = room.players[2];
    room.game = { phase: 'finished', winnerId: winner.id };
    env.leaveRoom(env.sockets.get(winner.socketId));
    env.tick();
    assert.equal(table.winner, winner.accountId, 'winner survives leaving before the bracket poll');
    env.tick(8000);
    assert.equal(tournament.champion, winner.accountId);
    assert.equal(env.rooms.size, 0);
    assert(participants.every(s => !s.data.roomCode && !s.memberships.size), 'every participant leaves the old room');
    assert.equal(env.removed.length, 4, 'mutating the roster must not skip cleanup entries');
    for (const s of participants) assert.equal(s.messages.filter(m => m.event === 'tournamentDone').length, 1);
  }

  {
    let calls = 0;
    const env = harness(() => { calls++; return false; });
    const { tournament, tables: [table], participants } = await env.open();
    env.tick(5000);
    env.tick(2000);
    env.tick(2000);
    env.tick(2000);
    assert.equal(calls, 4);
    assert.equal(table.status, 'done');
    assert.equal(table.winner, null, 'a technical failure must not award an arbitrary winner');
    assert(participants.every(s => s.messages.some(m => m.event === 'tournamentInfo' && /Победа не присуждена/.test(m.data.message))));
    assert(participants.every(s => s.messages.some(m => m.event === 'tournamentRoomClosed')), 'failed table releases its clients before the result pause');
    env.tick(8000);
    env.tick(20000);
    assert.equal(tournament.state, 'finished');
    assert.equal(tournament.champion, null);
    assert.equal(calls, 4, 'technical termination cancels further attempts');
    assert.equal(env.rooms.size, 0);
    assert(participants.every(s => !s.data.roomCode));
  }

  {
    let calls = 0;
    const env = harness(() => { calls++; });
    const { tournament, tables: [table] } = await env.open();
    const [remaining, ...leavers] = table.room.players.slice();
    leavers.forEach(player => env.leaveRoom(env.sockets.get(player.socketId)));
    env.tick(5000);
    assert.equal(table.status, 'play');
    env.tick(9999);
    assert.equal(table.status, 'play');
    env.tick(1);
    assert.equal(calls, 0);
    assert.equal(table.winner, remaining.accountId, 'only a present player can receive a walkover');
    env.tick(8000);
    assert.equal(tournament.champion, remaining.accountId);
  }

  {
    const env = harness(room => { room.game = { phase: 'playing' }; });
    const { tournament, tables: [table] } = await env.open();
    env.tick(5000);
    assert(table.room.players.every(p => p.alive));
    table.room.game = { phase: 'finished', winnerId: null };
    env.tick();
    assert.equal(table.winner, null, 'a finished game with no winner is not a walkover');
    env.tick(8000);
    assert.equal(tournament.champion, null);
  }

  {
    let calls = 0;
    const env = harness(() => { calls++; });
    const { tables: [table] } = await env.open();
    const original = table.room;
    const successor = { code: original.code, players: [] };
    env.rooms.set(original.code, successor);
    env.tick(5000);
    env.tick(8000);
    assert.equal(calls, 0);
    assert.equal(table.winner, null);
    assert.equal(env.rooms.get(original.code), successor, 'stale tournament cannot delete a replacement room');
  }

  {
    const env = harness(room => {
      if (room.tournament.table === 1) return false;
      room.game = { phase: 'finished', winnerId: room.players[0].id };
    });
    const { tournament, tables } = await env.open({ full: true });
    env.tick(5000);
    env.tick(2000);
    env.tick(2000);
    env.tick(2000);
    assert(tables[1].winner, 'an unrelated table can finish normally');
    env.tick(8000);
    assert.equal(tournament.champion, null, 'technical cancellation cannot crown the other table’s winner');
  }

  testClientClosure();
  await testRealTransport();
  console.log('Tournament checks passed: retries, walkover, no fake winner, scoped client close, and real local Socket.IO.');
}

test().catch(err => { console.error(err); process.exitCode = 1; });
