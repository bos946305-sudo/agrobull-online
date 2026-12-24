'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const filename = require.resolve('../public/agro-voice.js');
const code = fs.readFileSync(filename, 'utf8');

class Node {
  constructor() { this.style = {}; this.children = []; this.controls = new Map(); }
  append(node) { this.children.push(node); }
  prepend(node) { this.children.unshift(node); }
  setAttribute() {}
  set innerHTML(html) { this.html = html; this.controls.clear(); }
  querySelector(selector) {
    if (!this.html?.includes('id="' + selector.slice(1) + '"')) return null;
    if (!this.controls.has(selector)) this.controls.set(selector, new Node());
    return this.controls.get(selector);
  }
  querySelectorAll() { return []; }
}

function harness() {
  const events = new Map(), windowEvents = new Map(), outgoing = [], emitted = [];
  const timeouts = new Map(), intervals = new Map(), mic = [], notices = [];
  const body = new Node(), topRight = new Node(), graphs = [], peerOffers = [];
  let timerId = 0, closePeers = 0, disconnectNodes = 0, connectedNodes = 0;
  const socket = {
    connected: true,
    on(event, fn) { events.set(event, [...(events.get(event) || []), fn]); },
    onAnyOutgoing(fn) { outgoing.push(fn); },
    emit(event, data) {
      outgoing.forEach(fn => fn(event, data));
      emitted.push({ event, data });
    },
  };
  const sandbox = {
    console, socket, room: 'QA001', RTCPeerConnection: class {
      addTrack() {}
      close() { closePeers++; }
      createOffer() { return new Promise(resolve => peerOffers.push(resolve)); }
      setLocalDescription() { throw Error('an offer resolved after teardown must not be applied'); }
    },
    AudioContext: class {
      constructor() { graphs.push(this); this.closed = false; this.state = 'running'; }
      createAnalyser() { return { disconnect() { disconnectNodes++; } }; }
      createMediaStreamSource() { return { connect() { connectedNodes++; }, disconnect() { disconnectNodes++; } }; }
      close() { this.closed = true; return Promise.resolve(); }
    },
    isSecureContext: true,
    navigator: { mediaDevices: {
      getUserMedia: () => new Promise((resolve, reject) => { mic.push({ resolve, reject }); })
    }},
    document: {
      head: { insertAdjacentHTML() {} }, body,
      createElement: () => new Node(),
      querySelector: selector => selector === '.topright' ? topRight : null,
      addEventListener() {},
    },
    addEventListener: (name, fn) => windowEvents.set(name, fn),
    localStorage: { getItem: () => null, setItem() {} },
    notify: text => notices.push(text),
    setTimeout: (fn, ms) => { const id = ++timerId; timeouts.set(id, { fn, ms }); return id; },
    clearTimeout: id => timeouts.delete(id),
    setInterval: fn => { const id = ++timerId; intervals.set(id, fn); return id; },
    clearInterval: id => intervals.delete(id),
    AgroAccountReady: () => sandbox.loggedIn !== false,
  };
  sandbox.window = sandbox;
  vm.runInNewContext(code, sandbox, { filename });
  const panel = body.children[0];
  const fire = (event, data) => (events.get(event) || []).forEach(fn => fn(data));
  const eventCount = event => emitted.filter(x => x.event === event).length;
  const open = () => topRight.children[0].onclick();
  const press = name => {
    const el = panel.querySelector('#agroVoice' + name);
    assert.equal(typeof el?.onclick, 'function', 'missing button ' + name);
    return el.onclick();
  };
  const lastJoinId = () => emitted.findLast(x => x.event === 'voiceJoin')?.data?.requestId;
  const config = (peers = [], requestId = lastJoinId()) => fire('voiceConfig', { requestId, self: 'a', peers, iceServers: [] });
  const disconnect = () => { socket.connected = false; fire('disconnect'); };
  const roomJoined = (id, rejoined = false) => {
    sandbox.room = id;
    socket.connected = true;
    fire('joined', { roomCode: id, rejoined });
  };
  const media = () => {
    const handlers = {};
    const track = {
      enabled: true, stops: 0,
      stop() { this.stops++; this.enabled = false; },
      addEventListener(name, fn) { handlers[name] = fn; },
      ended() { handlers.ended?.(); }
    };
    return { track, getTracks: () => [track], getAudioTracks: () => [track] };
  };
  const meterCounts = () => ({ connectedNodes, disconnectNodes });
  return { sandbox,lastJoinId, panel, mic, notices, graphs, peerOffers, eventCount, open, press, fire,
    config, roomJoined, disconnect, media, meterCounts, timeouts, intervals, socket,
    pagehide: () => windowEvents.get('pagehide')(), closedPeers: () => closePeers };
}

async function request(h) {
  const joined = h.press('Join');
  const stream = h.media();
  h.mic.at(-1).resolve(stream);
  await joined;
  return stream.track;
}

(async () => {
  {
    const h = harness(); h.open();
    const first = h.press('Join');
    await h.sandbox.AgroVoice.join();
    assert.equal(h.mic.length, 1, 'double click / API join does not prompt twice');
    h.press('Leave');
    assert.match(h.panel.html, /Войти в голосовой чат/);
    const late = h.media();
    h.mic[0].resolve(late);
    await first;
    assert.equal(late.track.stops, 1, 'cancel stops a permission result arriving later');
    assert.equal(h.eventCount('voiceJoin'), 0, 'no server event for cancelled permission');
  }
  {
    const h = harness(); h.open();
    const track = await request(h);
    assert.equal(h.eventCount('voiceJoin'), 1);
    assert.equal(track.enabled, false, 'track is disabled until server confirms');
    assert.equal(h.intervals.size, 0, 'no audio analyser before confirmation');
    assert.match(h.panel.html, /Сервер подтверждает вход/);
    h.fire('voiceError', { message: 'Недоступно.' });
    assert.equal(track.stops, 1, 'server denial discards media');
    assert.equal(h.timeouts.size, 0, 'denial clears the server timeout');
    assert.equal(h.notices.at(-1), 'Недоступно.');
    h.config(['b']);
    assert.equal(h.peerOffers.length, 0, 'late confirmation cannot create a peer after denial');
  }
  {
    const h = harness(); h.open();
    const track = await request(h);
    const timer = [...h.timeouts.values()][0];
    assert(timer && timer.ms === 8000, 'server may silently ignore voiceJoin; bounded request time');
    timer.fn();
    assert.equal(track.stops, 1, 'silently ignored voice join releases the mic');
    assert.equal(h.eventCount('voiceLeave'), 1, 'timeout also clears any server presence');
    assert.match(h.notices.at(-1), /не подтвердил/);
    h.config();
    assert.match(h.panel.html, /Войти в голосовой чат/);
  }
  {
    const h = harness(); h.open();
    const first = h.press('Join');
    h.sandbox.room = 'QA002';
    const later = h.media();
    h.mic[0].resolve(later);
    await first;
    assert.equal(later.track.stops, 1, 'result after silent room change is dropped as well');
    assert.equal(h.eventCount('voiceJoin'), 0);
    const track = await request(h);
    h.roomJoined('QA003');
    assert.equal(track.stops, 1, 'a new room cancels a pending accepted permission');
    assert.equal(h.eventCount('voiceJoin'), 1, 'no automatic join in a different room');
  }
  {
    const h = harness(); h.open();
    const track = await request(h);
    h.config(['b']);
    assert.equal(track.enabled, true);
    assert.equal(h.graphs.length, 1);
    assert.equal(h.intervals.size, 1);
    assert.equal(h.timeouts.size, 0);
    assert.equal(h.peerOffers.length, 1);
    h.press('Mute');
    assert.equal(track.enabled, false);
    assert.equal(track.stops, 0, 'mute toggles sending without stopping the track');
    assert.equal(h.eventCount('voiceMute'), 1);
    h.press('Leave');
    assert.equal(track.stops, 1);
    assert.equal(h.closedPeers(), 1);
    assert.equal(h.intervals.size, 0);
    assert.equal(h.graphs[0].closed, true);
    assert.deepEqual(h.meterCounts(), { connectedNodes: 1, disconnectNodes: 2 });
    h.peerOffers[0]({ type: 'offer' });
    await Promise.resolve();
    assert.equal(h.eventCount('voiceSignal'), 0, 'async offer from an old peer does not send');
  }
  {
    const h = harness(); h.open();
    const track = await request(h);
    h.config();
    h.press('Mute');
    h.disconnect();
    assert.equal(track.stops, 1);
    assert.equal(h.eventCount('voiceLeave'), 0, 'do not enqueue leave into Socket.IO while disconnected');
    h.roomJoined('QA001', true);
    assert.equal(h.mic.length, 1, 'reconnection must not request the microphone by itself');
    assert.match(h.panel.html, /Вернуться в голос без звука/);
    const newTrack = await request(h);
    h.config();
    assert.equal(newTrack.enabled, false, 'explicit reconnect preserves requested mute');
    assert.equal(h.eventCount('voiceMute'), 2);
    h.socket.emit('leaveRoom');
    assert.equal(newTrack.stops, 1, 'outgoing mode-specific room exit releases the mic immediately');
    assert.equal(h.panel.style.display, 'none');
  }
  {
    const h = harness(); h.open();
    const p = h.press('Join');
    h.disconnect();
    const stream = h.media();
    h.mic[0].resolve(stream);
    await p;
    assert.equal(stream.track.stops, 1, 'disconnect invalidates an unresolved browser prompt');
    assert.equal(h.eventCount('voiceJoin'), 0);
  }
  for (const termination of ['voiceForceLeave', 'authOut', 'pagehide', 'ended']) {
    const h = harness(); h.open();
    const track = await request(h);
    h.config();
    if (termination === 'pagehide') h.pagehide();
    else if (termination === 'ended') track.ended();
    else h.fire(termination);
    assert.equal(track.stops, 1, termination + ' releases the local media stream');
    assert.equal(h.timeouts.size, 0, termination + ' leaves no acknowledgement timer');
  }
  {
    const h = harness(); h.open(); h.sandbox.loggedIn = false;
    await h.press('Join');
    assert.equal(h.mic.length, 0, 'guest stays on the no-capture path');
  }
  {
    const h = harness(); h.open();
    const first = await request(h);
    const oldId = h.lastJoinId();
    h.press('Leave');
    assert.equal(first.stops, 1);
    const second = await request(h);
    const newId = h.lastJoinId();
    assert.notEqual(oldId,newId);
    h.config(['b'],oldId);
    h.fire('voiceForceLeave',{requestId:oldId});
    h.fire('voiceError',{requestId:oldId,message:'Это старый ответ'});
    assert.equal(second.stops,0,'old responses cannot stop or authorize the new join');
    assert.equal(second.enabled,false);
    assert.equal(h.peerOffers.length,0);
    h.config([],newId);
    assert.equal(second.enabled,true);
    h.press('Leave');
    assert.equal(second.stops,1);
  }
  await testServerJoinCorrelation();
  console.log('Voice request IDs: delayed replies, actual Socket.IO, legacy joins, missing rooms, and stale leave isolation verified.');
  console.log('VOICE LIFECYCLE OK: actual voice UI handlers with mock DOM/media/socket; rejection, timeout, cancellation, room switch, mute/rejoin, teardown, stale async signalling.');
})().catch(error => { console.error(error); process.exitCode = 1; });

async function testServerJoinCorrelation(){
  const http=require('node:http');
  const {Server}=require('socket.io');
  const {io:connect}=require('socket.io-client');
  const server=http.createServer();
  const relay=new Server(server);
  let participant;
  let state={players:[]};
  relay.on('connection',s=>{
    participant=s;
    s.data.playerId='seat-a';
    if(s.handshake.auth.guest!==true)s.data.accountId='test-account';
    state.players=[{id:'seat-a',socketId:s.id}];
    s.on('pingTest', cb=>cb(s.data.voice===true));
  });
  require('../server-voice')(relay,{getRoomForSocket:()=>state});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port;
  const clients=[];
  const open=auth=>{
    const c=connect(base,{auth,reconnection:false,transports:['websocket']});
    clients.push(c);
    return new Promise((resolve,reject)=>{
      c.once('connect',()=>resolve(c));
      c.once('connect_error',reject);
    });
  };
  const receive=(c,name,send)=>{
    const response=new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Missing '+name)),2000);
      c.once(name,data=>{clearTimeout(timer);resolve(data);});
    });
    send();
    return response;
  };
  try{
    const c=await open({});
    const cfg=await receive(c,'voiceConfig',()=>c.emit('voiceJoin',{requestId:1}));
    assert.equal(cfg.requestId,1);
    const left=await receive(c,'voiceForceLeave',()=>c.emit('voiceLeave',{requestId:1}));
    assert.equal(left.requestId,1);
    const next=await receive(c,'voiceConfig',()=>c.emit('voiceJoin',{requestId:2}));
    assert.equal(next.requestId,2);
    c.emit('voiceLeave',{requestId:1});
    const active=await c.timeout(2000).emitWithAck('pingTest');
    assert.equal(active,true);
    c.emit('voiceLeave',{requestId:2});
    state=null;
    const missing=await receive(c,'voiceError',()=>c.emit('voiceJoin',{requestId:3}));
    assert.equal(missing.requestId,3);
    state={players:[{id:'seat-a',socketId:participant.id}]};
    const legacy=await receive(c,'voiceConfig',()=>c.emit('voiceJoin'));
    assert.equal(legacy.requestId,null);
    c.disconnect();
    const guest=await open({guest:true});
    const denied=await receive(guest,'voiceError',()=>guest.emit('voiceJoin',{requestId:4}));
    assert.equal(denied.requestId,4);
    assert.equal(await guest.timeout(2000).emitWithAck('pingTest'),false);
  }finally{
    for(const c of clients)c.disconnect();
    await new Promise(resolve=>relay.close(resolve));
  }
}
