'use strict';
// Real local sockets, isolated ephemeral server, no external account database.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {io}=require('socket.io-client');
const net=require('node:net');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
function event(s,name,pred=()=>true){return new Promise((resolve,reject)=>{
 const timer=setTimeout(()=>{s.off(name,handler);reject(Error('timeout '+name))},12000);
 function handler(d){if(pred(d)){clearTimeout(timer);s.off(name,handler);resolve(d);}}
 s.on(name,handler);
});}
(async()=>{
 const port=await new Promise(r=>{const s=net.createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p))})});
 const url='http://127.0.0.1:'+port;
 const server=spawn(process.execPath,['server.js'],{cwd:require('path').resolve(__dirname,'..'),env:{...process.env,PORT:String(port),DATABASE_URL:''},stdio:['ignore','ignore','inherit']});
 const all=[];
 const peer=async name=>{const s=io(url,{transports:['websocket'],reconnection:false});all.push(s);s.name=name;s.events=[];s.onAny((e,d)=>s.events.push({e,d}));await event(s,'connect');return s;};
 const search=(s,mode)=>s.emit('quickPlay',{name:s.name,mode});
 const health=async()=>await (await fetch(url+'/health')).json();
 const join=async(a,b,mode)=>{const queued=event(a,'quickSearching');search(a,mode);await queued;
  const found=[event(a,'quickMatchFound'),event(b,'quickMatchFound')];search(b,mode);const [x,y]=await Promise.all(found);assert.equal(x.roomCode,y.roomCode);assert.equal(x.mode,mode);return x.roomCode;};
 try{
  for(let i=0;i<100;i++){try{await health();break}catch(_){}await delay(75)}
  const a=await peer('A'),b=await peer('B'),c=await peer('C');
  const old=await join(a,b,'cards');const session=event(a,'session');a.emit('getSession',{deviceId:'qa-a'});const saved=await session;
  const tick=event(a,'quickMatchCountdown',d=>d.seconds===2);await tick;
  const canceled=[event(a,'quickMatchCancelled'),event(b,'quickMatchCancelled')];b.emit('leaveRoom');for(const d of await Promise.all(canceled))assert.equal(d.roomCode,old);
  assert.equal((await health()).rooms,0);
  // Rejoin token for the cancelled room must not revive it.
  const failed=event(a,'rejoinFailed');a.emit('rejoin',{...saved,deviceId:'qa-a'});await failed;
  const next=await join(a,c,'cards');assert.notEqual(next,old);
  const start=[event(a,'gameState',d=>d.phase==='playing'),event(c,'gameState',d=>d.phase==='playing')];await Promise.all(start);
  assert.equal(a.events.filter(x=>x.e==='quickMatchCancelled').length,1);
  assert.equal(a.events.filter(x=>x.e==='gameState'&&x.d.phase==='playing').length,1);
  assert(!a.events.some(x=>x.e==='ratingChange'));
  a.disconnect();b.disconnect();c.disconnect();
  // A not-ready guest triggers a failed automatic initializer (not a match result).
  const d=await peer('D'),e=await peer('E');const failCode=await join(d,e,'dice');
  const tick2=event(e,'quickMatchCountdown',v=>v.seconds===2);await tick2;e.emit('setReady',false);
  const failures=[event(d,'quickMatchCancelled'),event(e,'quickMatchCancelled')];for(const v of await Promise.all(failures)){assert.equal(v.roomCode,failCode);assert.match(v.message,/не запустился/);}
  assert(!d.events.some(x=>x.e==='diceState'||x.e==='ratingChange'));
  const fresh=event(d,'quickSearching');search(d,'dice');await fresh;
  console.log('QUICK ROOM LIVE OK: cancellation, old token rejected, fresh match, failed initializer and search, no rating');
 }finally{all.forEach(s=>s.disconnect());server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
