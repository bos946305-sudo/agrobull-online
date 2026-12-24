/* Compact live verdict, optional original local TTS and a non-WebGL table.
 * No full-screen scrims, expensive filters or timers hiding the punishment. */
(()=>{
 'use strict';
 if(typeof socket==='undefined'||!socket||!window.AgroMatch)return;
 const M=window.AgroMatch,$=id=>document.getElementById(id);
 const status=$('statusLine'),glass=status?.parentElement;
 if(!glass)return;
 const verdict=document.createElement('div');verdict.id='agroBluffReveal';verdict.hidden=true;verdict.setAttribute('role','status');
 const title=document.createElement('strong'),rider=document.createElement('b'),reason=document.createElement('span'),cards=document.createElement('div');
 cards.className='agro-verdict-cards';verdict.append(title,rider,reason,cards);glass.append(verdict);
 const deck=document.createElement('div');deck.id='agroDeckIntro';deck.hidden=true;glass.append(deck);
 const fallback=document.createElement('div');fallback.id='agroTableFallback';fallback.setAttribute('aria-hidden','true');
 const felt=document.createElement('div');felt.className='agro-fallback-felt';
 const crop=document.createElement('strong'),seats=document.createElement('div');seats.className='agro-fallback-seats';
 felt.append(crop,seats);fallback.append(felt);document.body.prepend(fallback);
 let priorKey='',game='',oldPlay='',lastVoice='',deckTimer=0,fallbackKey='';
 const controls=document.createElement('div');controls.id='agroHandControls';controls.hidden=true;
 const inspect=document.createElement('button'),lower=document.createElement('button'),voice=document.createElement('button');
 for(const b of [inspect,lower,voice]){b.type='button';controls.append(b);}
 inspect.textContent='👁 Рука';lower.textContent='↓ Опустить карты';voice.textContent='🔇 Реплики';
 inspect.title='Посмотреть карты (H)';lower.title='Убрать карты со стола (C)';voice.title='Оригинальные локальные синтезированные реплики';
 $('bottom')?.prepend(controls);
 let mode='table',voiceOn=false,unlocked=false;
 try{voiceOn=localStorage.getItem('agro_local_dialogue')==='1';}catch(_){}
 function setMode(next){
  mode=M.HAND_MODES.includes(next)?next:'table';
  document.body.dataset.agroHandMode=mode;
  inspect.setAttribute('aria-pressed',String(mode==='inspect'));
  lower.setAttribute('aria-pressed',String(mode==='lowered'));
  inspect.textContent=mode==='inspect'?'↗ К столу':'👁 Рука';
  lower.textContent=mode==='lowered'?'↑ Поднять карты':'↓ Опустить карты';
  if(mode==='lowered')$('hand')?.setAttribute('inert','');else $('hand')?.removeAttribute('inert');
 }
 function voiceLabel(){voice.textContent=voiceOn?'🔊 Реплики':'🔇 Реплики';voice.setAttribute('aria-pressed',String(voiceOn));}
 function changeMode(action){
  setMode(M.nextHand(mode,action));
  // Only explicit input refreshes the action controls; state-driven reset is
  // called inside renderGameState when a new hand arrives.
  if(typeof renderGameState==='function'&&gameState?.phase==='playing')renderGameState(gameState);
 }
 inspect.onclick=()=>changeMode('inspect');lower.onclick=()=>changeMode('lower');
 voice.onclick=()=>{unlocked=true;voiceOn=!voiceOn;voiceLabel();window.Night?.speech?.(voiceOn);try{localStorage.setItem('agro_local_dialogue',voiceOn?'1':'0');}catch(_){}};
 window.syncNightVoice=value=>{voiceOn=value;voiceLabel();};
 voiceLabel();setMode('table');
 document.addEventListener('pointerdown',()=>{unlocked=true;},{once:true,passive:true});
 document.addEventListener('keydown',e=>{
  if(document.querySelector('dialog[open]')||e.repeat||e.ctrlKey||e.altKey||e.metaKey||/INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target?.tagName||'')||e.target?.isContentEditable||!document.body.classList.contains('agro-game-active')||gameState?.phase!=='playing'||[...document.querySelectorAll('.overlay')].some(o=>getComputedStyle(o).display!=='none'&&getComputedStyle(o).visibility!=='hidden'))return;
  if(e.code==='KeyH'||e.code==='KeyC'){changeMode(e.code==='KeyH'?'inspect':'lower');e.preventDefault();}
 });
 window.AGRO_HAND={mode:()=>mode,reset:()=>setMode('table')};
 function speak(character,index,key){
  if(window.Night)return;
  if(key===lastVoice)return;lastVoice=key;
  if(!voiceOn||!unlocked||document.hidden||!window.speechSynthesis||typeof SpeechSynthesisUtterance!=='function')return;
  const engine=window.speechSynthesis;if(engine.speaking||engine.pending)return;
  const local=engine.getVoices().find(v=>v.localService&&/^ru(?:-|_)/i.test(v.lang));
  if(!local)return; // No remote speech service and no imitation of real actors.
  const u=new SpeechSynthesisUtterance((M.LINES[character]||M.LINES.gus)[index]);
  Object.assign(u,M.VOICES[character]||M.VOICES.gus,{voice:local,lang:'ru-RU',volume:.53});
  try{engine.speak(u);}catch(_){}
 }
 function updateFallback(state){
  crop.textContent=(state.table?.icon||'🃏')+' '+(state.table?.name||'АГРОБАР')+(state.table2?' / '+state.table2.name:'');
  const key=M.playerKey(state,typeof selfId==='undefined'?null:selfId);if(key===fallbackKey)return;fallbackKey=key;
  seats.replaceChildren();
  for(const p of state.players||[]){
   const el=document.createElement('div');el.className='agro-fallback-seat'+(p.id===state.currentId?' active':'');
   el.textContent=p.name+' · '+(p.alive===false?'выбыл':p.handCount+' карт');seats.append(el);
  }
 }
 socket.on('gameState',state=>{
  if(!state)return;
  const active=['playing','rodeo'].includes(state.phase);controls.hidden=!active;
  if(state.gameId!==game){
   game=state.gameId;priorKey=oldPlay='';setMode('table');
   clearTimeout(deckTimer);deck.hidden=true;
   if(state.phase==='playing'&&state.round===1&&!state.lastPlay){
    deck.textContent='Колода: 🌾 🌽 🥕 · 🐂 и особые карты по правилам режима';
    deck.hidden=false;deckTimer=setTimeout(()=>{deck.hidden=true;},4000);
   }
  }
  if(state.phase!=='playing')setMode('table');
  inspect.disabled=lower.disabled=state.phase!=='playing';
  const v=M.verdict(state);document.body.classList.toggle('agro-rodeo',!!v);
  verdict.hidden=!v;
  if(v){
   deck.hidden=true;status.hidden=true;
   if(v.key!==priorKey){
    priorKey=v.key;title.textContent=v.title;rider.textContent=(state.rodeo.saved?'':'🐂 ')+v.line+(state.rodeo.saved?'':' · '+v.level);reason.textContent=v.why;
    cards.replaceChildren();
    for(const c of v.cards){const span=document.createElement('span');span.textContent=c.icon+(c.matches===true?' ✓':c.matches===false?' ✕':'');span.title=c.name;span.className=c.matches===false?'bad':'';cards.append(span);}
    speak(state.players?.find(p=>p.id===state.rodeo.playerId)?.character,1,'ride|'+v.key);
   }
  }else{
   status.hidden=false;priorKey='';
   const last=state.lastPlay,key=[state.gameId,state.round,state.pileCount,last?.playerId].join('|');
   if(active&&last&&key!==oldPlay){oldPlay=key;speak(state.players?.find(p=>p.id===last.playerId)?.character,0,'play|'+key);}
  }
  if(active)updateFallback(state);
 });
})();
