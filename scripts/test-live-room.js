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
(async()=>{
 const port=await freePort(),url='http://127.0.0.1:'+port;
 child=spawn(process.execPath,['server.js'],{cwd:require('node:path').resolve(__dirname,'..'),env:{...process.env,PORT:String(port),DATABASE_URL:''},stdio:['ignore','pipe','pipe']});
 child.stdout.pipe(process.stdout);child.stderr.pipe(process.stderr);
 for(let i=0;i<60;i++){try{if((await fetch(url+'/health')).ok)break}catch(_){}await new Promise(r=>setTimeout(r,100));}
 assert.equal((await(await fetch(url+'/health')).json()).ok,true);
 const a=await peer(url),b=await peer(url);
 const err=await emit(a,'createRoom',null,'roomError');assert.match(err.message,/Некорректные/);
 const host=await emit(a,'createRoom',{name:'Host',character:'walter',skin:'royal'},'joined');
 const guest=await emit(b,'joinRoom',{code:host.roomCode,name:'Guest',character:'jesse',skin:'hazmat'},'joined');
 const lobby=await emit(b,'setReady',true,'lobby',d=>d.canStart);
 assert.equal(lobby.players.length,2);assert.equal(lobby.players.find(p=>p.id===host.playerId).skin,'classic');
 const sa=event(a,'gameState',d=>d.phase==='playing'),sb=event(b,'gameState',d=>d.phase==='playing');
 a.emit('startGame');
 const [A,B]=await Promise.all([sa,sb]);
 assert(A.players.find(p=>p.id===host.playerId).hand.length>0);assert.equal(A.players.find(p=>p.id===guest.playerId).hand,undefined);
 assert(B.players.find(p=>p.id===guest.playerId).hand.length>0);assert.equal(B.players.find(p=>p.id===host.playerId).hand,undefined);
 const first=A.currentId===host.playerId?a:b,other=first===a?b:a;
 assert.equal((await play(other,[0])).ok,false);assert.equal((await play(first,[-1])).ok,false);
 const move=event(other,'gameState',d=>d.lastPlay?.count===1&&d.phase==='playing');
 assert.equal((await play(first,[0])).ok,true);
 const after=await move;
 assert.equal(after.lastPlay.cards,null);assert.equal(after.pileCount,1);
 const ride=event(a,'gameState',d=>d.phase==='rodeo');
 other.emit('callBluff');
 const rd=await ride;assert(rd.reveal.cards.length===1);assert.equal(rd.reveal.trigger,'manual');assert.equal(rd.rodeo.trigger,'manual');assert(rd.rodeo.playerId);assert.equal(rd.phase,'rodeo');
 assert.equal((await fetch(url+'/health')).status,200);
 console.log('LIVE ROOM OK: real HTTP + Socket.IO room, malformed input guard, readiness, private cards, guest premium restriction, illegal moves and bluff-to-rodeo.');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{peers.forEach(p=>p.disconnect());child?.kill();});
