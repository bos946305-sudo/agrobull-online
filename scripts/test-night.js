'use strict';
const assert=require('node:assert/strict');
const {Frames,Journal,quiz,grade,cleanCode,lineFor,lines,filters}=require('../public/night-core');
const catalog=require('../public/agro-catalog');
const f=new Frames(4);
assert.equal(f.read(),null);
[0,4,14,24,44,104].forEach(n=>f.add(n));
assert.deepEqual(f.read(),{n:4,mean:25,fps:40,p95:60,p99:60,slow:1});
f.reset();f.add(5000);assert.equal(f.read(),null);
const log=new Journal(6);
const s={gameId:'one',phase:'playing',round:1,players:[{id:1,name:'Alpha',hand:[{name:'PRIVATE'}]},{id:2,name:'Beta'}],
 lastPlay:{playerId:1,count:1,cards:[{name:'HIDDEN'}]},pileCount:1,currentId:2};
assert.deepEqual(log.record(s).map(e=>e.kind),['round','play','turn']);
assert.deepEqual(log.record(s),[]);
s.phase='rodeo';s.reveal={playedById:1,callerId:2,isLie:false};s.rodeo={level:1,playerId:2};
assert.deepEqual(log.record(s).map(e=>e.kind),['wrong','ride']);
s.rodeo={playerId:1,level:2,callerId:2,revenged:true,saved:true};
assert.deepEqual(log.record(s).map(e=>e.kind),['revenge','ride','saved']);
assert.equal(log.lines.length,6);
assert(!/PRIVATE|HIDDEN/.test(JSON.stringify(log)));
assert(log.lines.some(t=>t.includes('реванш')));
const autoLog=new Journal();autoLog.record({...s,reveal:{...s.reveal,trigger:'last-card'}});
assert(autoLog.lines.some(t=>t.includes('Автопроверка последней карты · Alpha')));
assert(!autoLog.lines.some(t=>t.includes('Beta проверяет')));
assert.equal(cleanCode(' 4#a*bcГ'),'4ABC');
const w={coins:125,crystals:0,owned:['classic']};
assert(filters(catalog.get('hazmat'),w,'пуст','afford'));
assert(!filters(catalog.get('classic'),w,'','afford'));
assert(filters(catalog.get('classic'),w,'','owned'));
assert(filters(catalog.get('ivory'),w,'','crystals'));
let seed=857;
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const outcomes=new Set();
for(let n=0;n<100;n++){
  const group=quiz(random);
  assert.equal(group.length,5);
  for(const task of group){
    const lie=task.cards.some(c=>c!==task.table&&c!=='🐂');
    assert.equal(task.count,task.cards.length);
    assert(task.seen>=0&&task.seen<=6&&task.seenBulls>=0&&task.seenBulls<=2);
    assert.equal(lie,8-task.seen-task.seenBulls<task.count);
    assert(grade(task,lie).correct);assert(!grade(task,!lie).correct);outcomes.add(lie);
  }
}
assert.equal(outcomes.size,2);
assert.equal(new Set(Object.values(lines).flat()).size,36);
for(const c of Object.keys(lines))for(const e of ['play','ride','win','saved','wrong','caught'])assert(lineFor(c,e));
console.log('NIGHT CORE OK · 500 quiz deals, 36 lines, filters, privacy, duplicate events, frame percentiles.');

// Run the real resumption client against deterministic clocks, storage and transport events.
function resumeChecks() {
 const vm=require('node:vm'), source=require('node:fs').readFileSync(require.resolve('../public/agro-resume.js'),'utf8');
 const ids=new Map(), listeners={}, storage=new Map(), timers={}, sent=[];
 let now=1e6, connects=0;
 const socket={connected:false,on(k,f){(listeners[k]??=[]).push(f);},emit(k,...args){
   sent.push([k,...args]);if(k==='ping2')args.at(-1)();
 },connect(){connects++;}};
 const fire=(k,p)=>listeners[k].forEach(f=>f(p));
 const body={append(n){ids.set(n.id,n);},classList:{remove(){}}};
 const cx={socket,localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
   Date:{now:()=>now},crypto:{randomUUID:()=>'client-A'},performance:{now:()=>now},setInterval:(f,t)=>timers[t]=f,setTimeout(){},
   document:{head:{appendChild(){}},body,createElement:()=>({style:{}}),getElementById:k=>ids.get(k)},
   room:'1234',selfId:'one',lobby:{},gameState:{phase:'playing'},selected:new Set([1]),
   emitProfile:()=>({name:'North'}),notify(){},showView:k=>{cx.view=k;}};
 vm.runInNewContext(source,cx,{filename:'agro-resume.js'});
 assert.equal(cx.emitProfile().deviceId,'client-A');
 const key='agro_session_v1',seat={code:cx.room,playerId:cx.selfId,token:'test-only'};
 socket.connected=true;fire('joined');fire('session',seat);
 assert.equal(JSON.parse(storage.get(key)).savedAt,now);
 now+=30000;timers[3000]();assert.equal(JSON.parse(storage.get(key)).savedAt,now);
 socket.connected=false;fire('disconnect','transport close');
 const banner=ids.get('netB');assert.equal(banner.style.display,'block');
 assert.match(banner.textContent,/60 с/);
 now+=12500;timers[1000]();assert.match(banner.textContent,/48 с/);
 socket.connected=true;fire('connect');
 assert.equal(sent.at(-1)[0],'rejoin');assert.equal(sent.at(-1)[1].deviceId,'client-A');
 assert.equal(banner.style.display,'none');fire('joined');
 fire('replaced');assert.equal(cx.gameState,null);assert.equal(cx.selfId,null);assert.equal(cx.room,null);
 assert.equal(cx.selected.size,0);assert.equal(cx.view,'homeView');assert(storage.has(key));
 const n=sent.length;fire('disconnect','io server disconnect');fire('connect');
 assert.equal(connects,1);assert.equal(sent.length,n,'old tab must not reclaim the seat');
 fire('joined');fire('session',seat);fire('rejoinFailed');
 assert(!storage.has(key));assert.equal(cx.view,'homeView');assert.equal(banner.style.display,'none');
 fire('session',seat);socket.emit('leaveRoom');assert(!storage.has(key));
}
resumeChecks();
console.log('RESUME CLIENT OK · fake clock, refresh, 60s countdown, replacement, failed return, leave.');

// A real startRoomGame with an eligible two-account snapshot, deterministic deal callback.
function modeChecks(){
 const fs=require('node:fs'),vm=require('node:vm');
 const text=fs.readFileSync(require.resolve('../server.js'),'utf8');
 const src=text.slice(text.indexOf('function startRoomGame('),text.indexOf('// Public entry point used by the unified ranked queue'));
 for (const [mode,expected] of [['classic',true],['sprint',false],['double',false],['chaos',false]]) {
   const r={code:'3210',players:[{ready:true,connected:true},{ready:true,connected:true}]};
   const cx={rooms:new Map([[r.code,r]]),MIN_PLAYERS:2,id:()=>1,dealRound:()=>{},io:{
     settingsOf:()=>({mode,fallMin:3,fallMax:3}),prepareRankedRoom(room){room.ranked=true;}
   }};
   vm.runInNewContext(src,cx);
   assert(cx.startRoomGame(r));assert.equal(r.ranked,expected,mode);
   assert(r.players.every(p=>p.fallAt===(mode==='sprint'?1:3)));
 }
}
modeChecks();
console.log('CARD MODES OK · classic eligible, sprint, double and chaos casual.');
