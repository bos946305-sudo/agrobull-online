/* Opt-in graphics snapshot. Local only; no raw errors, identifiers or network calls.
 * Native WebGL completion means a submission returned, not that pixels presented. */
(()=>{
 'use strict';
 const states={match:{state:'not-started',drawAt:null},preview:{state:'not-started',drawAt:null}};
 const history=[];
 const label={
  'not-started':'не запущен','creating':'создаётся','ready':'создан, ждёт кадр',
  'active':'кадр отправлен','creation-failed':'не удалось создать',
  'unavailable':'нет WebGL для предпросмотра','lost':'контекст потерян',
  'restoring':'восстановление, ждёт кадр','render-failed':'ошибка отрисовки',
  'released':'штатно освобождён'
 };
 const viewLabels={homeView:'меню',garageView:'гардероб',roomView:'лобби',resultView:'результат'};
 const clock=()=>performance.now();
 function state(which,next){
  const rec=states[which];
  if(!rec||!Object.hasOwn(label,next)||rec.state===next)return;
  rec.state=next;
  if(next==='creating'||next==='released')rec.drawAt=null;
  history.push({which,state:next,at:clock()});
  if(history.length>8)history.shift();
 }
 function draw(which){
  const rec=states[which];if(!rec)return;
  rec.drawAt=clock();
  if(rec.state!=='active')state(which,'active');
 }
 function describe(which,node,now){
  const rec=states[which],name=which==='match'?'Сцена':'Предпросмотр';
  const age=rec.drawAt===null?'не было':Math.max(0,Math.round(now-rec.drawAt))+' мс назад';
  let visible='нет холста';
  if(node){
   const rect=node.getBoundingClientRect(), style=getComputedStyle(node);
   visible=(node.isConnected&&rect.width>0&&rect.height>0&&style.display!=='none'&&style.visibility!=='hidden')?'CSS без скрытия':'CSS скрыт/нулевой размер';
   visible+=' · буфер '+node.width+'×'+node.height;
  }
  return name+': '+label[rec.state]+'\nПоследний возврат render: '+age+' · '+visible;
 }
 function snapshot(){
  const now=clock(),main=document.getElementById('mainOverlay');
  const match=main?.style.display==='none'&&document.body.classList.contains('agro-game-active');
  const view=match?'партия':viewLabels[document.body.dataset.view]||'прочее';
  const scene=document.getElementById('scene');
  const preview=document.querySelector('#heroPreview canvas.agro-preview-surface,#garagePreview canvas.agro-preview-surface');
  const events=history.map(e=>(e.which==='match'?'Сцена':'Превью')+': '+label[e.state]+' ('+Math.max(0,Math.round((now-e.at)/100)/10)+' с назад)');
  return [
   'AGROBULL · Startup Graphics QA 01',
   'Экран: '+view+' · '+(document.hidden?'вкладка скрыта':'вкладка открыта'),
   'Окно: '+innerWidth+'×'+innerHeight,
   describe('match',scene,now),describe('preview',preview,now),
   'Режим стола: '+(document.documentElement.classList.contains('agro-3d-unavailable')?'да':'нет'),
   'События (последние 8):',...events,
   'Возврат render и CSS не подтверждают видимость пикселей или перекрытие холста.'
  ].join('\n');
 }
 window.AgroGraphicsDiag={state,draw,snapshot};
})();
