/* server-tournament.js — турниры AGROBULL: 8/16/32 игроков. */
'use strict';

const crypto = require('crypto');

module.exports = function attachTournament(io, ctx = {}) {
  const { getRoomForSocket: roomFor, rooms, sendLobby } = ctx;
  if (typeof roomFor !== 'function' || !rooms || typeof sendLobby !== 'function') {
    throw new Error('server-tournament: передай getRoomForSocket, rooms, sendLobby');
  }

  const getAccountId = ctx.getAccountId || (socket => socket.data && socket.data.accountId);
  const leaveCurrentRoom = ctx.leaveRoom || (socket => {
    const handler = socket.listeners('leaveRoom')[0];
    if (roomFor(socket) && handler) handler();
  });
  const SIZES = [8, 16, 32];
  const TABLE_SIZE = 4;
  const START_IN = 5000;
  const START_RETRY_MS = 1500;
  const START_GRACE_MS = 10000;
  const MAX_START_ATTEMPTS = 4;
  const RESULT_PAUSE = 8000;
  const OPEN_MS = 5 * 60 * 1000;
  const MIN_PLAYERS = 4;
  const MAX_OPEN = 3;
  const LOCKED_EVENTS = [
    'startGame', 'setReady', 'diceStart', 'pokerStart',
    'addBots', 'setSettings', 'kick', 'rematch',
    'diceRematch', 'pokerRematch'
  ];
  const CHARACTERS = ['walter', 'saul', 'jesse', 'gus', 'red', 'vega'];
  const catalog=require('./public/agro-catalog');
  const tournaments = new Map();
  const rateLimits = new Map();

  function isLimited(key, max, duration) {
    const now = Date.now();
    const recent = (rateLimits.get(key) || []).filter(time => now - time < duration);
    if (recent.length >= max) {
      rateLimits.set(key, recent);
      return true;
    }
    recent.push(now);
    rateLimits.set(key, recent);
    return false;
  }

  const socketsForAccount = accountId =>
    [...io.sockets.sockets.values()].filter(socket =>
      socket.connected && getAccountId(socket) === accountId);
  const provider = () => ctx.provider || io.rankedProvider;

  async function accountName(accountId, fallback) {
    try {
      const current = provider();
      const name = current && typeof current.getName === 'function'
        ? await current.getName(accountId)
        : null;
      return name || fallback;
    } catch (_) {
      return fallback;
    }
  }

  const shuffle = values => {
    const result = values.slice();
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  };

  function uniqueRoomCode() {
    let value;
    do {
      value = crypto.randomBytes(3).toString('hex').slice(0, 4).toUpperCase();
    } while (rooms.has(value));
    return value;
  }

  function publicTournament(tournament) {
    return {
      id: tournament.id,
      size: tournament.size,
      state: tournament.state,
      count: tournament.players.length,
      round: tournament.round,
      createdBy: tournament.names[tournament.createdBy] || '—',
      opensLeft: Math.max(0, Math.ceil(
        (tournament.createdAt + OPEN_MS - Date.now()) / 1000
      )),
      players: tournament.players.map(player => tournament.names[player.id] || 'Игрок'),
      champion: tournament.champion ? tournament.names[tournament.champion] : null,
      rounds: tournament.rounds.map(round => round.map(table => ({
        players: table.ids.map(id => tournament.names[id] || '—'),
        status: table.status,
        winner: table.winner ? tournament.names[table.winner] : null,
        alive: (table.lastAlive || []).map(id => tournament.names[id] || '—')
      })))
    };
  }

  const tournamentMembers = tournament =>
    tournament.players.flatMap(player => socketsForAccount(player.id));

  function publish(tournament) {
    const data = publicTournament(tournament);
    tournamentMembers(tournament).forEach(socket =>
      socket.emit('tournamentUpdate', data));
  }

  function activeTournamentFor(accountId) {
    if (!accountId) return null;
    return [...tournaments.values()].find(tournament =>
      (tournament.state === 'open' || tournament.state === 'running') &&
      tournament.players.some(player => player.id === accountId)
    ) || null;
  }

  function sendTournamentList(socket) {
    const accountId = getAccountId(socket);
    const mine = activeTournamentFor(accountId);
    socket.emit('tournamentData', {
      list: [...tournaments.values()]
        .filter(t => t.state === 'open' || t.state === 'running')
        .map(t => {
          const data = publicTournament(t);
          return {
            id: data.id, size: data.size, state: data.state,
            count: data.count, round: data.round,
            createdBy: data.createdBy, opensLeft: data.opensLeft
          };
        }),
      mine: mine ? publicTournament(mine) : null
    });
  }

  function createTournamentRoom(entries, tournament, roundIndex, tableIndex) {
    const roomCode = uniqueRoomCode();
    const players = entries.map(entry => ({
      id: crypto.randomBytes(6).toString('hex'),
      socketId: entry.socket.id,
      accountId: entry.accountId,
      name: tournament.names[entry.accountId],
      character: entry.profile.character,
      skin: entry.profile.skin,
      ready: true,
      connected: true,
      alive: true,
      rides: 0,
      fallAt: 2 + Math.floor(Math.random() * 4),
      hand: [],
      abilityUsed: false
    }));
    const room = {
      code: roomCode,
      hostId: players[0].id,
      players,
      game: null,
      tournament: {
        id: tournament.id,
        round: roundIndex + 1,
        table: tableIndex + 1
      }
    };

    rooms.set(roomCode, room);
    entries.forEach((entry, index) => {
      const socket = entry.socket;
      socket.data.roomCode = roomCode;
      socket.data.playerId = players[index].id;
      socket.join(roomCode);
      socket.emit('joined', { playerId: players[index].id, roomCode });
    });
    sendLobby(room);
    return room;
  }

  function spawnTable(tournament, roundIndex, tableIndex) {
    const table = tournament.rounds[roundIndex][tableIndex];
    const entries = [];

    for (const accountId of table.ids) {
      const socket = socketsForAccount(accountId).find(candidate => !candidate.data.roomCode);
      if (!socket) continue;
      leaveCurrentRoom(socket);
      entries.push({
        accountId,
        socket,
        profile: tournament.profiles[accountId]
      });
    }

    if (entries.length === 0) {
      table.status = 'done';
      table.winner = null;
      return;
    }
    if (entries.length === 1) {
      table.status = 'done';
      table.winner = entries[0].accountId;
      entries[0].socket.emit('tournamentInfo', {
        id: tournament.id,
        message: 'Соперники не вышли на связь — тебе засчитана победа в раунде.'
      });
      return;
    }

    const room = createTournamentRoom(entries, tournament, roundIndex, tableIndex);
    table.code = room.code;
    table.room = room;
    table.accountBySeat = new Map(room.players.map(player => [player.id, player.accountId]));
    table.startAt = Date.now() + START_IN;
    table.startDeadline = table.startAt + START_GRACE_MS;
    table.startAttempts = 0;
    table.status = 'play';
    io.to(room.code).emit('tournamentTable', {
      id: tournament.id,
      round: roundIndex + 1,
      table: tableIndex + 1,
      startsIn: START_IN / 1000,
      players: entries.map(entry => tournament.names[entry.accountId]),
      final: tournament.rounds[roundIndex].length === 1
    });

  }

  function tableInfo(tournament, table, message) {
    for (const accountId of table.ids) {
      for (const socket of socketsForAccount(accountId)) {
        socket.emit('tournamentInfo', { id: tournament.id, message });
      }
    }
  }

  function finishTable(tournament, table, winner = null, technical = false) {
    table.status = 'done';
    table.winner = table.ids.includes(winner) ? winner : null;
    table.technical = technical;
    if (technical) {
      tableInfo(tournament, table, 'Стол не удалось запустить. Победа не присуждена.');
    }
    publish(tournament);
  }

  function closeTableRoom(table) {
    const room = table.room;
    if (!room || rooms.get(room.code) !== room) return;
    // leaveCurrentRoom mutates room.players, so iterate a snapshot.
    for (const player of [...room.players]) {
      const socket = io.sockets.sockets.get(player.socketId);
      if (socket?.data.roomCode !== room.code || socket.data.playerId !== player.id) continue;
      socket.data.voice = false;
      delete socket.data.voiceRequestId;
      socket.emit('voiceForceLeave');
      leaveCurrentRoom(socket);
      socket.emit('tournamentRoomClosed', { code: room.code, playerId: player.id });
    }
    if (rooms.get(room.code) === room) rooms.delete(room.code);
  }

  function failStart(tournament, table) {
    finishTable(tournament, table, null, true);
    // Clear a partially initialized match before normal room teardown can award a result.
    table.room.game = null;
    closeTableRoom(table);
  }

  function updateTable(tournament, table, now) {
    const room = table.room;
    const game = room.game;
    // A finished game's winner may leave before the tournament poll. Use the original seats,
    // never an arbitrary still-present player, and still resolve a finished removed room.
    if (game?.phase === 'finished') {
      return finishTable(tournament, table, table.accountBySeat.get(game.winnerId));
    }
    if (rooms.get(table.code) !== room) return finishTable(tournament, table);

    table.lastAlive = room.players.filter(player => player.alive && player.accountId)
      .map(player => player.accountId);
    if (game?.phase) return;
    // A partial game object cannot safely be restarted by startCardsRoom.
    if (game) return failStart(tournament, table);
    if (now < table.startAt) return;

    const present = room.players.filter(player => {
      const socket = io.sockets.sockets.get(player.socketId);
      return player.connected && socket?.connected && socket.data.roomCode === room.code &&
        socket.data.playerId === player.id && table.accountBySeat.has(player.id);
    });
    if (present.length < 2) {
      if (now < table.startDeadline) return;
      const winner = present[0]?.accountId;
      table.lastAlive = winner ? [winner] : [];
      if (winner) {
        tableInfo(tournament, table, 'Остался один игрок — ему засчитана победа в раунде.');
      }
      finishTable(tournament, table, winner);
      return closeTableRoom(table);
    }
    if (now >= table.startDeadline || typeof io.startCardsRoom !== 'function') {
      return failStart(tournament, table);
    }

    table.startAttempts += 1;
    try {
      io.startCardsRoom(room);
    } catch (err) {
      console.error('[tournament] card start failed:', err?.message || err);
    }
    // Only an initialized game counts as a start; a false/undefined return or exception
    // with no new game may be transient. Once initialized, never call start again.
    if (room.game?.phase) return;
    if (room.game || table.startAttempts >= MAX_START_ATTEMPTS) {
      return failStart(tournament, table);
    }
    table.startAt = now + START_RETRY_MS;
    if (table.startAttempts === 1) {
      tableInfo(tournament, table, 'Стол ещё не готов. Пробуем запустить его снова.');
    }
  }

  function finishTournament(tournament, championId) {
    tournament.state = 'finished';
    tournament.champion = championId || null;
    tournament.finishedAt = Date.now();
    publish(tournament);
    tournamentMembers(tournament).forEach(socket => {
      socket.emit('tournamentDone', {
        id: tournament.id,
        champion: championId ? tournament.names[championId] : null,
        you: getAccountId(socket) === championId
      });
    });
  }

  function startRound(tournament, accountIds) {
    if (accountIds.length <= 1) {
      finishTournament(tournament, accountIds[0] || null);
      return;
    }

    const tableCount = accountIds.length <= TABLE_SIZE
      ? 1
      : Math.ceil(accountIds.length / TABLE_SIZE);
    const groups = Array.from({ length: tableCount }, () => []);
    accountIds.forEach((accountId, index) =>
      groups[index % tableCount].push(accountId));

    tournament.round += 1;
    tournament.rounds.push(groups.map(ids => ({
      ids, status: 'wait', winner: null, code: null, lastAlive: []
    })));
    groups.forEach((_, index) =>
      spawnTable(tournament, tournament.round - 1, index));
    publish(tournament);
  }

  io.on('connection', socket => {
    const error = message => socket.emit('tournamentError', { message });

    socket.use(([event, data], next) => {
      if (event === 'joinRoom') {
        const targetCode = String(data && data.code || '')
          .trim().toUpperCase().slice(0, 4);
        const targetRoom = rooms.get(targetCode);
        if (targetRoom && targetRoom.tournament) {
          socket.emit('roomError', { message: 'Это закрытая комната турнира.' });
          return next(new Error('tournament-locked'));
        }
      }
      if (LOCKED_EVENTS.includes(event)) {
        const room = roomFor(socket);
        if (room && room.tournament) {
          socket.emit('roomError', {
            message: 'В комнате турнира это действие недоступно.'
          });
          return next(new Error('tournament-locked'));
        }
      }
      next();
    });

    socket.on('tournamentList', () => sendTournamentList(socket));

    async function addPlayer(tournament, playerSocket, data) {
      const accountId = getAccountId(playerSocket);
      if (!accountId || tournament.state !== 'open' ||
          tournament.players.length >= tournament.size ||
          tournament.players.some(player => player.id === accountId)) return false;

      const fallbackName = String(data && data.name || 'Игрок')
        .replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 18) || 'Игрок';
      const profile = {
        character: CHARACTERS.includes(data && data.character) ? data.character : 'walter',
        skin: catalog.equipped(data && data.skin,playerSocket.data.account?.wallet?.owned)
      };

      // Reserve the account synchronously before awaiting the database name lookup.
      tournament.players.push({ id: accountId });
      tournament.names[accountId] = fallbackName;
      tournament.profiles[accountId] = profile;
      const resolvedName = await accountName(accountId, fallbackName);
      if (tournament.players.some(player => player.id === accountId)) {
        tournament.names[accountId] = String(resolvedName).slice(0, 18);
        publish(tournament);
      }
      return true;
    }

    socket.on('tournamentCreate', async (data = {}) => {
      const accountId = getAccountId(socket);
      if (!accountId) return error('Для турнира нужен аккаунт.');
      if (socket.data.roomCode) return error('Сначала выйди из текущей комнаты.');
      if (activeTournamentFor(accountId)) return error('Ты уже участвуешь в турнире.');
      if (isLimited('create:' + accountId, 2, 10 * 60 * 1000)) {
        return error('Слишком часто. Попробуй через несколько минут.');
      }
      if ([...tournaments.values()].filter(t => t.state === 'open').length >= MAX_OPEN) {
        return error('Сейчас уже открыто три набора — присоединись к одному из них.');
      }

      const requestedSize = Number(data.size);
      const size = SIZES.includes(requestedSize) ? requestedSize : 8;
      const tournament = {
        id: crypto.randomBytes(4).toString('hex'),
        size,
        state: 'open',
        createdBy: accountId,
        createdAt: Date.now(),
        players: [],
        names: {},
        profiles: {},
        rounds: [],
        round: 0,
        champion: null,
        nextAt: null
      };
      tournaments.set(tournament.id, tournament);
      await addPlayer(tournament, socket, data);
      sendTournamentList(socket);
    });

    socket.on('tournamentJoin', async (data = {}) => {
      const accountId = getAccountId(socket);
      if (!accountId) return error('Для турнира нужен аккаунт.');
      if (socket.data.roomCode) return error('Сначала выйди из текущей комнаты.');
      if (activeTournamentFor(accountId)) return error('Ты уже участвуешь в турнире.');
      if (isLimited('join:' + accountId, 10, 60 * 1000)) {
        return error('Слишком часто.');
      }
      const tournament = tournaments.get(String(data.id || '').slice(0, 32));
      if (!tournament || tournament.state !== 'open') return error('Набор уже закрыт.');
      if (tournament.players.length >= tournament.size) return error('Турнир заполнен.');
      await addPlayer(tournament, socket, data);
      sendTournamentList(socket);
    });

    socket.on('tournamentLeave', () => {
      const accountId = getAccountId(socket);
      const tournament = activeTournamentFor(accountId);
      if (!tournament || tournament.state !== 'open') {
        return error('Выйти можно только до старта турнира.');
      }
      tournament.players = tournament.players.filter(player => player.id !== accountId);
      delete tournament.names[accountId];
      delete tournament.profiles[accountId];
      socket.emit('tournamentUpdate', null);
      publish(tournament);
      if (!tournament.players.length) tournaments.delete(tournament.id);
      sendTournamentList(socket);
    });
  });

  const timer = setInterval(() => {
    const now = Date.now();
    for (const tournament of [...tournaments.values()]) {
      if (tournament.state === 'open') {
        const full = tournament.players.length >= tournament.size;
        const expired = now - tournament.createdAt >= OPEN_MS;
        if (full || (expired && tournament.players.length >= MIN_PLAYERS)) {
          tournament.state = 'running';
          startRound(tournament, shuffle(tournament.players.map(player => player.id)));
        } else if (expired) {
          tournamentMembers(tournament).forEach(socket => socket.emit('tournamentInfo', {
            id: tournament.id,
            message: 'Турнир отменён: не набралось игроков.'
          }));
          tournaments.delete(tournament.id);
        }
        continue;
      }

      if (tournament.state === 'finished') {
        if (now - tournament.finishedAt > 10 * 60 * 1000) {
          tournaments.delete(tournament.id);
        }
        continue;
      }

      const round = tournament.rounds[tournament.round - 1];
      if (!round) continue;

      for (const table of round) {
        if (table.status === 'play') updateTable(tournament, table, now);
      }

      if (round.every(table => table.status === 'done')) {
        if (!tournament.nextAt) {
          tournament.nextAt = now + RESULT_PAUSE;
          publish(tournament);
        } else if (now >= tournament.nextAt) {
          tournament.nextAt = null;
          round.forEach(table => {
            closeTableRoom(table);
            // Retain only bracket state during the result display, not dead room objects.
            delete table.room;
            delete table.accountBySeat;
          });
          if (round.some(table => table.technical)) finishTournament(tournament, null);
          else startRound(tournament, round.map(table => table.winner).filter(Boolean));
        }
      }
    }
  }, 1000);
  if (typeof timer.unref === 'function') timer.unref();
  io.tournaments = tournaments;
  io.closeTournaments = () => clearInterval(timer);
};
