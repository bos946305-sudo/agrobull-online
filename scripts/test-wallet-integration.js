'use strict';
// Run only against a DISPOSABLE test database: AGRO_TEST_DB_URL=postgresql://... npm run test:wallet-db
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const http=require('node:http');
const {Server}=require('socket.io');
const {io:clientIo}=require('socket.io-client');
const attach=require('../server-accounts');
const url=process.env.AGRO_TEST_DB_URL;
if(!url){console.error('AGRO_TEST_DB_URL must point to a disposable PostgreSQL database');process.exit(2);}
process.env.DATABASE_URL=url;
process.env.DATABASE_SSL='false';
const rooms=new Map(),server=http.createServer(),io=new Server(server);
attach(io,{rooms});
const peers=[],ids=[],matches=[];
function next(socket,event,timeout=12000){
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{socket.off(event,handler);reject(new Error('Timed out: '+event));},timeout);
    function handler(data){clearTimeout(timer);resolve(data);}
    socket.once(event,handler);
  });
}
async function call(socket,event,payload,response){const result=next(socket,response);socket.emit(event,payload);return result;}
async function socket(url){const peer=clientIo(url,{transports:['websocket'],reconnection:false});peers.push(peer);await next(peer,'connect');return peer;}
async function register(peer){const name='Test_'+crypto.randomBytes(4).toString('hex');const data=await call(peer,'authRegister',{username:name,password:'pass_test_12345'},'authOk');ids.push(data.profile.id);return data;}
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port;
  const a=await socket(base),b=await socket(base),guest=await socket(base);
  const A=await register(a),B=await register(b);
  assert.equal(A.profile.wallet.coins,250);
  assert.equal(A.profile.wallet.crystals,0);
  assert.equal((await call(guest,'walletAction',{action:'buy',skin:'hazmat'},'walletResult')).ok,false);
  let result=await call(a,'walletAction',{action:'buy',skin:'hazmat',price:0,coins:100000},'walletResult');
  assert.equal(result.ok,true);assert.equal(result.wallet.coins,130);assert.equal(result.wallet.skin,'hazmat');
  result=await call(a,'walletAction',{action:'buy',skin:'hazmat'},'walletResult');
  assert.equal(result.wallet.coins,130,'duplicate buy is idempotent');
  assert.equal((await call(a,'walletAction',{action:'equip',skin:'royal'},'walletResult')).ok,false);
  assert.equal((await call(a,'walletAction',{action:'buy',skin:'ivory'},'walletResult')).ok,false);
  assert.equal((await call(a,'walletAction',{action:'buy',skin:'__proto__'},'walletResult')).ok,false);
  const activeA=io.sockets.sockets.get(a.id),activeB=io.sockets.sockets.get(b.id);
  const room={players:[
    {id:'pA',socketId:a.id,accountId:A.profile.id},
    {id:'pB',socketId:b.id,accountId:B.profile.id}
  ]};
  io.prepareRankedRoom(room,'cards');
  const match='wallet-test-'+crypto.randomUUID();matches.push(match);
  const rewardEvent=next(a,'ratingChange');
  await io.settleRankedRoom(room,'pA','cards',match);
  const reward=await rewardEvent;
  assert.equal(reward.ranked,true);assert.deepEqual(reward.reward,{coins:80,crystals:4});
  assert.equal(activeA.data.account.wallet.coins,210);assert.equal(activeA.data.account.wallet.crystals,4);
  assert.equal(activeB.data.account.wallet.coins,270);assert.equal(activeB.data.account.wallet.crystals,1);
  io.prepareRankedRoom(room,'cards');await io.settleRankedRoom(room,'pA','cards',match);
  assert.equal(activeA.data.account.wallet.coins,210,'duplicate match must not pay');
  // Repeat opponents can receive at most five persistent payouts per UTC day.
  for(let i=0;i<5;i++){
    const id='wallet-test-'+crypto.randomUUID();matches.push(id);
    io.prepareRankedRoom(room,'cards');
    const evt=next(a,'ratingChange');
    await io.settleRankedRoom(room,'pA','cards',id);
    const entry=await evt;assert.equal(entry.ranked,i<4);
    if(i===4)assert.equal(entry.reward,undefined);
  }
  assert.equal(activeA.data.account.wallet.coins,530);
  assert.equal(activeA.data.account.wallet.crystals,20);

  // Fixture balance for premium purchase, not a public grant endpoint.
  await io.pool.query('UPDATE agro_accounts SET crystals=40 WHERE id=$1',[A.profile.id]);
  result=await call(a,'walletAction',{action:'buy',skin:'ivory',price:1},'walletResult');
  assert.equal(result.ok,true);assert.equal(result.wallet.crystals,5);assert(result.wallet.owned.includes('ivory'));
  const second=await socket(base);
  const resumed=await call(second,'authResume',{token:A.token},'authOk');
  assert.deepEqual(resumed.profile.wallet,result.wallet);
  const p=next(second,'profile');
  result=await call(a,'walletAction',{action:'equip',skin:'classic'},'walletResult');
  assert.equal(result.wallet.skin,'classic');assert.equal((await p).wallet.skin,'classic');
  await call(a,'authLogout',{},'authOut');
  assert.equal((await call(a,'walletAction',{action:'buy',skin:'lawyer'},'walletResult')).ok,false);
  console.log('WALLET DATABASE INTEGRATION OK: actual PostgreSQL SQL via pg, live Socket.IO registration, purchases, duplicate buys and rewards, unauthorized/insufficient requests, crystal purchase, resume, cross-device sync, logout.');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{
  for(const peer of peers)peer.disconnect();
  try{if(matches.length)await io.pool.query('DELETE FROM agro_matches WHERE match_id=ANY($1::text[])',[matches]);if(ids.length)await io.pool.query('DELETE FROM agro_accounts WHERE id=ANY($1::text[])',[ids]);}catch(e){console.error('cleanup',e.message);}
  await new Promise(resolve=>io.close(resolve));
  await io.pool.end();
});
