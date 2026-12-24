'use strict';
// CI-friendly deterministic two-player endgame. Real local server and Socket.IO.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {io}=require('socket.io-client');
const net=require('node:net');
const root=require('node:path').resolve(__dirname,'..');
function event(peer,name,predicate=()=>true){return new Promise((resolve,reject)=>{
 const timer=setTimeout(()=>{peer.off(name,handler);reject(Error('Timed out '+name));},10000);
 function handler(d){if(predicate(d)){clearTimeout(timer);peer.off(name,handler);resolve(d);}}
 peer.on(name,handler);
});}
async function port(){const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p;}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function run(mode){
 const p=await port(),url='http://127.0.0.1:'+p,peers=[];
 const child=spawn(process.execPath,['--require','./scripts/test-rodeo-deal-fixture.js','server.js'],{
  cwd:root,env:{...process.env,PORT:String(p),DATABASE_URL:'',AGRO_QA_RODEO_SCENARIO:mode},
  stdio:['ignore','pipe','pipe']
 });
 child.stderr.pipe(process.stderr);
 try{
  let health=false;for(let i=0;i<100;i++){try{if((await fetch(url+'/health')).ok){health=true;break;}}catch(_){}await delay(75);}
  assert(health);
  const peer=async()=>{const s=io(url,{transports:['websocket'],reconnection:false});peers.push(s);await event(s,'connect');return s;};
  const a=await peer(),b=await peer();
  const joinA=event(a,'joined');a.emit('createRoom',{name:'Ред',character:'red'});const A=await joinA;
  const joinB=event(b,'joined');b.emit('joinRoom',{name:'Вега',character:'vega',code:A.roomCode});const B=await joinB;
  const lobby=event(a,'lobby',s=>s.canStart);b.emit('setReady',true);await lobby;
  const starts=peers.map(s=>event(s,'gameState',d=>d.phase==='playing'));a.emit('startGame');const initial=await Promise.all(starts);
  assert.equal(initial[0].currentId,A.playerId);assert.equal(initial[0].players.find(x=>x.id===A.playerId).hand.length,1);
  const recorded=peers.map(()=>[]);
  peers.forEach((s,i)=>s.on('gameState',d=>{if(d.phase==='rodeo')recorded[i].push(d);}));
  const reveals=peers.map(s=>event(s,'gameState',d=>d.phase==='rodeo'&&!d.rodeo.revenged));
  const ack=await new Promise((r,j)=>a.timeout(5000).emit('playCards',{indexes:[0]},(e,d)=>e?j(e):r(d)));
  assert(ack.ok);const truth=mode!=='last-lie';
  for(const d of await Promise.all(reveals)){
   assert.equal(d.reveal.trigger,'last-card');assert.equal(d.reveal.callerId,B.playerId);
   assert.equal(d.reveal.playedById,A.playerId);assert.equal(d.reveal.cards.length,1);
   assert.equal(d.reveal.isLie,!truth);
   assert.equal(d.rodeo.playerId,truth?B.playerId:A.playerId);
   assert.equal(d.rodeo.trigger,'last-card');
  }
  if(mode==='last-revenge'){
   const revised=peers.map(s=>event(s,'gameState',d=>d.phase==='rodeo'&&d.rodeo.revenged));
   b.emit('useCard',{type:'revenge'});
   for(const d of await Promise.all(revised)){
    assert.equal(d.reveal.trigger,'last-card');assert.equal(d.rodeo.trigger,'last-card');
    assert.equal(d.reveal.isLie,false);assert.equal(d.rodeo.playerId,A.playerId);
   }
  }
  await delay(100);
  for(const ds of recorded){assert.equal(ds.filter(d=>!d.rodeo.revenged).length,1);assert.equal(ds.length,mode==='last-revenge'?2:1);}
  console.log('LAST CARD LIVE OK:',mode);
 }finally{peers.forEach(s=>s.disconnect());child.kill();}
}
(async()=>{for(const mode of ['last-truth','last-lie','last-revenge'])await run(mode);})().catch(e=>{console.error(e);process.exitCode=1;});
