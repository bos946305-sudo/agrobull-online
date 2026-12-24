'use strict';
// Local test only. Deterministic cards; the app still applies its own rules,
// including the real challenge, Revenge, Second Wind and rejoin handlers.
const path=require('node:path');
const root=path.join(__dirname,'..');
const mode=process.env.AGRO_QA_RODEO_SCENARIO;
if(!['revenge','bluff','save','last-truth','last-lie','last-revenge'].includes(mode))throw Error('Expected test scenario');
const attachPath=require.resolve(path.join(root,'server-specials'));
const attach=require(attachPath);
require.cache[attachPath].exports=function(io,ctx){
 const result=attach(io,ctx);
 const roundInit=io.cardFx.roundInit.bind(io.cardFx);
 io.cardFx.roundInit=(room,table)=>{
  if(room.game?.round===0 && room.players.length===2){
   const [red,other]=room.players;
   const truth={...table};
   const lie={id:table.id==='c'?'w':'c',name:table.id==='c'?'Пшеница':'Кукуруза',icon:table.id==='c'?'🌾':'🌽'};
   red.hand.fill(truth);other.hand.fill(truth);
   if(mode==='bluff')red.hand[0]=lie;
   if(mode.startsWith('last-'))red.hand=[mode==='last-lie'?lie:truth];
   if(mode==='revenge'||mode==='last-revenge')other.hand[0]={id:'revenge',name:'Реванш',icon:'⚔️',special:true};
   if(mode==='save')other.fallAt=1;
   return {};
  }
  return roundInit(room,table);
 };
 return result;
};
