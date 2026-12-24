/* Render-independent match feedback. Never infer a verdict from hidden cards. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.AgroMatch=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const find=(state,id)=>state.players?.find(p=>p.id===id);
 function verdict(state){
  if(state?.phase!=='rodeo'||!state.rodeo)return null;
  const r=state.rodeo,v=state.reveal||{};
  const target=find(state,r.playerId)?.name||(v.loserId===r.playerId?v.loserName:null)||'Игрок';
  const caller=find(state,v.callerId||r.callerId)?.name||v.callerName||'Игрок';
  const played=find(state,v.playedById||r.playedById)?.name||v.playedByName||'Игрок';
  const lie=typeof v.isLie==='boolean'?v.isLie:r.isLie;
  const auto=v.trigger==='last-card'||r.trigger==='last-card';
  const title=r.saved?'СПАСЕНИЕ':r.revenged?'РЕВАНШ':lie===true?'БЛЕФ РАСКРЫТ':lie===false?(auto?'ЧЕСТНЫЙ ХОД':'ОШИБОЧНАЯ ПРОВЕРКА'):'РОДЕО';
  const why=auto&&typeof lie==='boolean'?'Автопроверка последней карты: '+played+(lie?' — блеф.':' — честный ход.'):lie===true?'Блеф: '+played+'. Проверка верна: '+caller+'.':lie===false?'Ошибка проверки: '+caller+'. Честный ход: '+played+'.':'';
  const outcome=r.saved?'Спасение: '+target:'На быка: '+target;
  return {title,why,target,line:outcome,level:r.level+'/'+r.threshold,
   cards:(v.cards||[]).map(c=>({icon:c.icon||'🃏',name:c.name||'Карта',matches:c.matchesTable})),
   key:[state.gameId,state.round,r.startedAt,r.playerId,!!r.saved,!!r.revenged].join('|')};
 }
 function result(state,selfId){
  const won=!!state.winnerId&&state.winnerId===selfId;
  // Compatibility with older servers: finished message is authored by server,
  // not by chat. Prefer the winner snapshot retained when the match ended.
  const name=state.winnerName||find(state,state.winnerId)?.name||(/^(.*?) победил!$/.exec(state.message||'')?.[1])||null;
  return {won,name,reward:won?80:15};
 }
 function playerKey(state,selfId){
  return JSON.stringify([selfId,state.phase,state.currentId,(state.players||[]).map(p=>[p.id,p.name,p.character,p.alive,p.handCount,p.rides,p.fallAt,p.ability?.id,p.abilityUsed])]);
 }
 const HAND_MODES=['table','inspect','lowered'];
 function nextHand(mode,action){return action==='inspect'?(mode==='inspect'?'table':'inspect'):action==='lower'?(mode==='lowered'?'table':'lowered'):'table';}
 // Local, original bark lines. No imitation of an actor's real voice.
 const VOICES={gus:{rate:.9,pitch:.79},saul:{rate:1.08,pitch:1.12},walter:{rate:.93,pitch:.93},jesse:{rate:1.13,pitch:1.23}};
 const LINES={gus:['Проверим расчёт.','Решение принято.'],saul:['Убедительная история.','Аргумент принят.'],walter:['Всё по плану.','Посмотрим на результат.'],jesse:['Давай проверим!','Вот это поворот!']};
 return {verdict,result,playerKey,HAND_MODES,nextHand,VOICES,LINES};
});
