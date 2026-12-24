'use strict';
// Start the real app in a child process, connect two real Socket.IO clients.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {io}=require('socket.io-client');
const net=require('node:net');
async function freePort(){const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p;}
const peers=[];let child;
function event(peer,name,check=()=>true){return new Promise((resolve,reject)=>{
 const t=setTimeout(()=>{peer.off(name,handler);reject(new Error('Timed out '+name));},10000);
 function handler(d){if(check(d)){clearTimeout(t);peer.off(name,handler);resolve(d);}}
 peer.on(name,handler);
});}
async function peer(url){const s=io(url,{transports:['websocket'],reconnection:false});peers.push(s);await event(s,'connect');return s;}
async function emit(s,e,d,resp,check){const p=event(s,resp,check);s.emit(e,d);return p;}
async function play(s,indexes){return new Promise((r,j)=>s.timeout(5000).emit('playCards',{indexes},(e,data)=>e?j(e):r(data)));}
// Optional 63-second scenario. Use actual server timers with four seats occupied.
async function reconnectTwice(url) {
 const delay=ms=>new Promise(r=>setTimeout(r,ms));
 const sockets=await Promise.all(Array.from({length:4},()=>peer(url)));
 const host=sockets[0], seats=[];
 seats.push(await emit(host,'createRoom',{name:'North',character:'red',deviceId:'seat0'},'joined'));
 await emit(host,'setSettings',{mode:'classic',maxPlayers:4},'settings');
 for(let i=1;i<4;i++) {
   seats.push(await emit(sockets[i],'joinRoom',{name:['','South','East','West'][i],character:'vega',
       code:seats[0].roomCode,deviceId:'seat'+i},'joined'));
   await emit(sockets[i],'setReady',true,'lobby',s=>s.players.some(p=>p.id===seats[i].playerId&&p.ready));
 }
 const id=seats[3].playerId;
 const ticket={...await emit(sockets[3],'getSession',{deviceId:'seat3'},'session'),deviceId:'seat3'};
 const starting=sockets.map(s=>event(s,'gameState',g=>g.phase==='playing'));
 host.emit('startGame');const initial=await Promise.all(starting);
 function checkHand(state,index){
   assert.equal(state.players.length,4);assert.equal(state.gameId,initial[0].gameId);
   const me=state.players.find(p=>p.id===seats[index].playerId);
   assert.equal(me.hand.length,5);
   for (const p of state.players)if(p.id!==me.id)assert.equal(p.hand,undefined);
   return me.hand;
 }
 const original=initial.map(checkHand)[3];
 assert.notEqual(initial[0].currentId,id);
 async function leave(s) {
   const offline=event(host,'lobby',m=>m.players.some(p=>p.id===id&&p.connected===false));
   s.disconnect();await offline;
 }
 async function returnToSeat(){
   const s=await peer(url);
   const state=event(s,'gameState',g=>g.gameId===initial[0].gameId);
   const join=await emit(s,'rejoin',ticket,'joined');
   assert(join.rejoined);assert.equal(join.playerId,id);
   assert.deepEqual(checkHand(await state,3),original);
   return s;
 }
 await leave(sockets[3]);const first=Date.now();
 await delay(9500);const fresh=await returnToSeat();
 await leave(fresh);const second=Date.now();
 console.log('Two disconnects observed, waiting for the first 60s deadline');
 await delay(Math.max(0,first+62500-Date.now()));
 assert(Date.now()-first>60000 && Date.now()-second<60000);
 const online=await returnToSeat();
 const replaced=event(online,'replaced');
 const replacement=await returnToSeat();await replaced;
 assert.equal(online.connected,false);
 assert(replacement.connected);
 console.log('RECONNECT OK · 4 seats, double disconnect, past stale deadline, private hand retained, active tab replaced.');
}

(async()=>{
 const port=await freePort(),url='http://127.0.0.1:'+port;
 child=spawn(process.execPath,['server.js'],{cwd:require('node:path').resolve(__dirname,'..'),env:{...process.env,PORT:String(port),DATABASE_URL:''},stdio:['ignore','pipe','pipe']});
 child.stdout.pipe(process.stdout);child.stderr.pipe(process.stderr);
 for(let i=0;i<60;i++){try{if((await fetch(url+'/health')).ok)break}catch(_){}await new Promise(r=>setTimeout(r,100));}
 assert.equal((await(await fetch(url+'/health')).json()).ok,true);
 if(process.argv.includes('--double-disconnect'))return await reconnectTwice(url);
 const a=await peer(url),b=await peer(url);
 const host=await emit(a,'createRoom',{name:'Alpha',character:'red',deviceId:'a'},'joined');
 const mode=await emit(a,'setSettings',{mode:'sprint',maxPlayers:2},'settings');
 assert.equal(mode.mode,'sprint');
 const guest=await emit(b,'joinRoom',{name:'Beta',character:'vega',code:host.roomCode,deviceId:'b'},'joined');
 const ticket=await emit(b,'getSession',{deviceId:'b'},'session');
 await emit(b,'setReady',true,'lobby',d=>d.canStart);
 const states=[a,b].map(sock=>event(sock,'gameState',s=>s.phase==='playing'));
 a.emit('startGame');
 const [A,B]=await Promise.all(states);
 const mine=(s,id)=>s.players.find(p=>p.id===id);
 assert.equal(A.currentId,host.playerId);assert.equal(A.ranked,false);assert.equal(A.mode,'sprint');
 assert(!('reserve' in A));assert(!('reserve' in B));
 for(const [s,id,other] of [[A,host.playerId,guest.playerId],[B,guest.playerId,host.playerId]]){
   const me=mine(s,id);
   assert.equal(me.hand.length,3);assert.equal(me.fallAt,1);
   assert(me.hand.every(c=>['w','c','k','b'].includes(c.id)));
   assert.equal(mine(s,other).hand,undefined);
 }
 assert.equal(mine(A,host.playerId).ability.id,'redraw');
 assert.equal(mine(B,guest.playerId).ability.id,'scout');
 assert.equal(mine(A,host.playerId).ability2.id,'fake');
 assert.equal(mine(B,guest.playerId).ability2.id,'jam');
 await emit(a,'useAbility',{type:'redraw',index:3},'roomError');
 await emit(b,'useAbility',{type:'scout'},'roomError');
 const after=await emit(a,'useAbility',{type:'redraw',index:0},'gameState',s=>mine(s,host.playerId).abilityUsed);
 const cards=mine(after,host.playerId).hand;
 assert.equal(cards.length,3);
 assert.deepEqual(cards.slice(1),mine(A,host.playerId).hand.slice(1));
 await emit(a,'useAbility',{type:'redraw',index:1},'roomError');
 const waiting=event(b,'gameState',s=>s.lastPlay?.count===1);
 assert((await play(a,[0])).ok);
 assert.equal((await waiting).lastPlay.cards,null);
 let leak=false;
 a.on('privatePeek',()=>{leak=true;});
 const hidden=event(a,'gameState',s=>mine(s,guest.playerId).abilityUsed);
 const peek=await emit(b,'useAbility',{type:'scout'},'privatePeek');
 assert.deepEqual(peek.cards,[{name:cards[0].name,icon:cards[0].icon}]);
 assert.equal((await hidden).lastPlay.cards,null);assert(!leak);
 await emit(b,'useAbility',{type:'scout'},'roomError');
 b.disconnect();
 const c=await peer(url);
 await emit(c,'rejoin',{...ticket,token:'bad',deviceId:'b'},'rejoinFailed');
 const resumed=event(c,'gameState',s=>s.gameId===A.gameId);
 assert.equal((await emit(c,'rejoin',{...ticket,deviceId:'b'},'joined')).rejoined,true);
 const R=await resumed;
 assert.equal(R.currentId,guest.playerId);assert(mine(R,guest.playerId).abilityUsed);
 assert.deepEqual(mine(R,guest.playerId).hand,mine(B,guest.playerId).hand);
 assert(!mine(R,host.playerId).hand);
 const rodeo=event(a,'gameState',s=>s.phase==='rodeo');
 const win=event(c,'gameState',s=>s.phase==='finished');
 c.emit('callBluff');assert.equal((await rodeo).rodeo.out,true);
 const result=await win;
 assert(result.winnerId);assert.equal(result.players.filter(p=>p.alive).length,1);
 const d=await peer(url),e=await peer(url);
 const table=await emit(d,'createRoom',{name:'Defender',character:'saul'},'joined');
 await emit(d,'setSettings',{mode:'classic',abilities:false},'settings');
 await emit(e,'joinRoom',{name:'Other',code:table.roomCode,character:'vega'},'joined');
 await emit(e,'setReady',true,'lobby',s=>s.canStart);
 const start=event(d,'gameState',s=>s.phase==='playing');d.emit('startGame');
 assert.equal(mine(await start,table.playerId).hand.length,5);
 const last=event(e,'gameState',s=>!!s.lastPlay);assert((await play(d,[0])).ok);await last;
 const direct=event(e,'gameState',s=>!!s.begging||s.phase==='rodeo');
 e.emit('callBluff');assert.equal((await direct).phase,'rodeo');
 console.log('NIGHT LIVE OK · real Socket.IO, sprint to winner, skill privacy, used abilities, reconnect, classic without abilities.');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{peers.forEach(p=>p.disconnect());child?.kill();});
