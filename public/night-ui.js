/* AGROBULL · Ночная смена. Preserve the original Socket.IO handlers by moving existing controls. */
(() => {
  'use strict';
  const el=id=>document.getElementById(id);
  const core=window.NightCore;
  const load=(key,fallback)=>{try{return JSON.parse(localStorage.getItem('agro.night.'+key))??fallback;}catch(_){return fallback;}};
  const store=(key,value)=>{try{localStorage.setItem('agro.night.'+key,JSON.stringify(value));}catch(_){}};
  const defaults={speech:false,speechVolume:65,fx:42,captions:true,reduce:matchMedia('(prefers-reduced-motion: reduce)').matches,
    large:false,contrast:false,felt:'forest'};
  const settings={...defaults,...load('options',{})};
  try{settings.speech=localStorage.getItem('agro_local_dialogue')==='1';}catch(_){}
  const frames=new core.Frames(),history=new core.Journal();
  const home=el('homeView'),bar=document.querySelector('.topright');
  const keep=['quickBtn','quickDiceButton','nsRank','agroTournamentButton','botBtn','createBtn','joinBtn','roomCodeInput','playerName','connectionStatus','garageBtn','charGrid','heroPreview','heroPreviewName'];
  const nodes=new Map(keep.map(id=>[id,el(id)]));
  const move=(id,to,label)=>{
    const n=nodes.get(id);
    if(!n)return;
    if(label)n.textContent=label;
    el(to).append(n);
  };
  const icon=(path)=>'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+path+'</svg>';
  const cog=icon('<path d="M4 7h8m4 0h4M4 17h3m4 0h9"/><circle cx="14" cy="7" r="2.4"/><circle cx="9" cy="17" r="2.4"/>');
  const arrow=icon('<path d="m9 5 7 7-7 7"/>');
  const suit=icon('<path d="m8 3-6 4 3 5 2-1v10h10V11l2 1 3-5-6-4c-1 4-7 4-8 0Z"/>');
  const cards=icon('<rect x="9" y="3" width="12" height="17" rx="2" transform="rotate(9 15 11)"/><path d="m5 6-2 1 1 13 3 1M15 8l2 3-2 3-2-3Z"/>');
  const dice=icon('<rect x="3" y="3" width="18" height="18" rx="4"/><path stroke-width="3" d="M8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01"/>');
  const book=icon('<path d="M4 5q4-2 8 0 4-2 8 0v14q-4-2-8 0-4-2-8 0ZM12 5v14"/>');
  home.innerHTML=`
   <div class="nsLayout">
    <section id="nsLobby">
     <div class="nsCap"><i></i> Ночная смена <i></i></div>
     <h1>AGRO<span>BULL</span></h1>
     <div id="nsName"><label for="playerName">Ник</label></div>
     <nav id="nsTabs" aria-label="Выбор режима">
      <button data-page="online">Онлайн</button><button data-page="private">С друзьями</button><button data-page="practice">С ботами</button>
     </nav>
     <div id="nsActions">
      <section id="online"><div id="nsQuick"></div><div id="nsExtra"></div></section>
      <section id="private" hidden><div id="nsCreate"></div><div id="nsJoin"></div></section>
      <section id="practice" hidden>
       <div class="nsRow"><select aria-label="Соперники" id="nsSeats"><option value="1">Дуэль</option><option value="2">Втроём</option><option value="3" selected>Вчетвером</option></select>
       <select aria-label="Сложность" id="nsDiff"><option value="easy">Легко</option><option value="normal" selected>Обычно</option><option value="hard">Сложно</option></select></div>
       <select aria-label="Правила" id="nsMode"><option value="classic">Классика · 5 карт</option><option value="sprint">Спринт · 3 карты, 1 выезд</option><option value="chaos">Хаос · с событиями</option><option value="double">Двойной бык</option></select>
      </section>
     </div>
     <div class="nsFoot"><button id="nsTrain">Школа блефа</button><b></b><button id="nsOpenLog">История</button><b></b><button id="nsOptions">Настройки</button></div>
     <div id="nsNet"></div>
    </section>
    <section id="nsCast" aria-label="Выбор героя">
      <div id="nsModel"></div>
      <div id="nsCaption">
       <div id="nsTitle"><button aria-label="Предыдущий герой" id="nsPrev">${arrow}</button><div><strong id="nsHero"></strong><span id="nsSkill"></span></div><button aria-label="Следующий герой" id="nsNext">${arrow}</button></div>
       <div id="nsRoster"></div>
       <div id="nsSuit"></div>
      </div>
    </section>
   </div>`;
  move('playerName','nsName');move('connectionStatus','nsNet');
  move('heroPreview','nsModel');move('heroPreviewName','nsModel');
  move('quickBtn','nsQuick','Быстрая игра');move('quickDiceButton','nsExtra','Кости');
  move('nsRank','nsExtra','Рейтинг');move('agroTournamentButton','nsExtra','Турниры');
  move('createBtn','nsCreate','Создать комнату');move('roomCodeInput','nsJoin');move('joinBtn','nsJoin','Войти');
  move('botBtn','practice');move('garageBtn','nsSuit','Гардероб');move('charGrid','nsRoster');
  el('roomCodeInput').setAttribute('aria-label','Код комнаты');
  el('quickBtn').insertAdjacentHTML('afterbegin',cards);
  el('quickBtn').insertAdjacentHTML('beforeend',arrow);
  el('quickDiceButton')?.insertAdjacentHTML('afterbegin',dice);
  el('garageBtn').insertAdjacentHTML('afterbegin',suit);
  el('nsTrain').insertAdjacentHTML('afterbegin',book);
  function tab(page){
    for(const b of el('nsTabs').children){
      const selected=b.dataset.page===page;
      el(b.dataset.page).hidden=!selected;b.setAttribute('aria-pressed',String(selected));
    }
  }
  for(const b of el('nsTabs').children)b.onclick=()=>tab(b.dataset.page);
  const code=core.cleanCode(new URL(location.href).searchParams.get('room'));
  tab(code.length===4?'private':'online');
  if(code.length===4)el('roomCodeInput').value=code;
  el('roomCodeInput').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();el('joinBtn').click();}};
  function hero(){
    const c=currentCharacter(),parts=c.sub.split(': ');
    el('nsHero').textContent=c.name;el('nsSkill').textContent=parts.join(' · ');
    el('heroPreview').style.setProperty('--ns-photo','url("/models/portraits/'+c.id+'.jpg")');
    window.AGRO_PREVIEW?.refresh();
  }
  const step=d=>{
    const i=characters.findIndex(c=>c.id===profile.character);
    el('charGrid').children[(i+d+characters.length)%characters.length]?.click();
  };
  el('nsPrev').onclick=()=>step(-1);el('nsNext').onclick=()=>step(1);
  document.body.insertAdjacentHTML('beforeend',`
    <dialog id="nsDialog" aria-labelledby="nsHeading"><header><h2 id="nsHeading"></h2><button id="nsClose" aria-label="Закрыть">×</button></header>
    <div id="nsContent"></div></dialog><div id="nsSubtitle" hidden aria-live="polite"></div>`);
  const dialog=el('nsDialog'),content=el('nsContent');
  let metricTimer=0;
  const show=(title,html)=>{
    clearInterval(metricTimer);el('nsHeading').textContent=title;content.innerHTML=html;
    if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
  };
  el('nsClose').onclick=()=>dialog.close();
  dialog.onclose=()=>clearInterval(metricTimer);
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey||dialog.open||e.target?.isContentEditable||
      /INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;
    if([...document.querySelectorAll('.overlay:not(#mainOverlay)')].some(n=>n.getClientRects().length))return;
    if(e.key==='Escape'&&document.body.dataset.view==='garageView'){el('garageBack').click();return;}
    if(document.body.dataset.view!=='homeView'||!home.getClientRects().length)return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(e.key==='ArrowLeft'?-1:1);}
    if(e.key==='Escape')tab('online');
  });
  const copy=async text=>{
    try{await navigator.clipboard.writeText(text);notify('Скопировано');}
    catch(_){window.prompt('Скопировать',text);}
  };
  el('roomPlayers').insertAdjacentHTML('beforebegin','<div class="nsRow nsInvite"><button id="nsCopy">Ссылка</button><button id="nsShare">Поделиться</button></div><p id="nsSeatsTaken"></p>');
  const url=()=>location.origin+location.pathname+'?room='+encodeURIComponent(room);
  el('nsCopy').onclick=()=>copy(url());
  el('nsShare').onclick=async()=>{
    if(!navigator.share)return copy(url());
    try{await navigator.share({title:'AGROBULL',text:'Садись за мой стол · '+room,url:url()});}
    catch(err){if(err.name!=='AbortError')copy(url());}
  };
  socket?.on('joined',()=>{if(dialog.open)dialog.close();});
  socket?.on('lobby',s=>{
    el('nsSeatsTaken').textContent='Места '+s.players.length+' / '+(s.maxPlayers||4)+'  ·  Готовы '+s.players.filter(x=>x.ready).length;
  });
  el('garageCharacter').insertAdjacentHTML('afterend',`
    <div id="nsFilters"><input aria-label="Поиск образа" id="nsQuery" type="search" placeholder="Название скина">
    <select aria-label="Фильтр скинов" id="nsGroup"><option value="all">Все образы</option><option value="owned">Коллекция</option><option value="afford">По карману</option><option value="crystals">Кристаллы</option></select>
    <button id="nsClear">Сбросить</button><button id="nsReset">Вид спереди</button></div><div id="nsFound" aria-live="polite"></div>`);
  function filter(){
    let count=0;
    const w=walletView();
    for(const card of document.querySelectorAll('#skinGrid [data-skin]')){
      const item=AgroCatalog.get(card.dataset.skin);
      card.hidden=!core.filters(item,w,el('nsQuery').value,el('nsGroup').value);
      if(!card.hidden)count++;
    }
    el('nsFound').textContent=count?'Найдено '+count+' из '+skins.length:'Нет подходящих скинов. Измени запрос или сбрось фильтры.';
  }
  el('nsQuery').oninput=el('nsGroup').onchange=filter;
  el('nsClear').onclick=()=>{el('nsQuery').value='';el('nsGroup').value='all';filter();};
  el('nsReset').onclick=()=>window.AGRO_PREVIEW?.reset?.();
  function log(){
    const source=history.lines.length?history.lines:load('log',[]);
    const lines=Array.isArray(source)?source.slice(-60):[];
    show('История партии','<ol id="nsHistory"></ol><button class="nsGo" id="nsCopyLog">Скопировать историю</button>');
    for(const text of lines){const li=document.createElement('li');li.textContent=text;el('nsHistory').append(li);}
    if(!lines.length){content.textContent='Здесь появятся публичные ходы твоей последней карточной партии.';return;}
    el('nsCopyLog').onclick=()=>copy(lines.join('\n'));
  }
  el('nsOpenLog').onclick=log;
  el('resultBack').insertAdjacentHTML('beforebegin','<button class="secondary" id="nsResultLog">Ходы партии</button>');
  el('nsResultLog').onclick=log;
  el('helpBtn').onclick=()=>show('Правила и клавиши',`
    <p>На столе одна культура. Выложи от одной до трёх карт рубашкой вверх. Можно блефовать. В классике бык заменяет любую культуру.</p>
    <p>Следующий игрок решает, проверить ли карты. Если найдётся чужая культура, на быка сядет автор хода. Если все карты подходят, едет проверяющий.</p>
    <p>В спринте у каждого три карты. Первый выезд решающий, пока тебя не спасёт умение. Побеждает последний за столом.</p>
    <p>В гардеробе потяни модель для поворота. В игре веди пальцем по сцене, чтобы осмотреться.</p>
    <p>Цифры выбирают карты, Enter выкладывает, B проверяет, Esc снимает выбор. H показывает руку, C опускает, R возвращает камеру.</p>
    <button id="nsLesson" class="nsGo">Попробовать на примере</button>`);
  function train(){
    const series=core.quiz();let pos=0,score=0;
    const draw=()=>{
      const q=series[pos];
      show('Школа блефа',`
        <div class="nsMeta">Задача ${pos+1} / 5 &nbsp; · &nbsp; Верно ${score} &nbsp; · &nbsp; Рекорд ${Number(load('record',0))}</div>
        <p>На столе ${q.table}. Соперник кладёт ${q.count} карт. Может ли такая выкладка быть честной?</p>
        <p>Из шести ${q.table} уже вышло ${q.seen}, из двух 🐂 вышло ${q.seenBulls}. Бык заменяет любую карту.</p>
        <div id="nsCards"></div>
        <div id="nsAnswer" class="nsRow"><button id="nsTrust">Может</button><button class="nsGo" id="nsCall">Это блеф</button></div>
        <p id="nsExplain">Тренировка на подсчёт карт. Ставок и наград нет.</p>`);
      el('nsCards').innerHTML='<b>AG</b>'.repeat(q.count);
      function answer(call){
        const a=core.grade(q,call);if(a.correct)score++;
        el('nsCards').innerHTML=q.cards.map(c=>'<b>'+c+'</b>').join('');
        el('nsExplain').textContent=(a.correct?'Верно. ':'Ошибка. ')+a.text;
        el('nsAnswer').innerHTML='<button id="nsContinue" class="nsGo">Дальше</button>';
        el('nsContinue').onclick=()=>{if(++pos<5)draw();else finish();};el('nsContinue').focus();
      }
      el('nsTrust').onclick=()=>answer(false);el('nsCall').onclick=()=>answer(true);
    };
    function finish(){
      const best=Math.max(score,Number(load('record',0))||0);store('record',best);
      show('Результат','<p>Правильных ответов '+score+' из 5. Рекорд '+best+'.</p><button class="nsGo" id="nsAgain">Ещё пять задач</button>');
      el('nsAgain').onclick=train;
    }
    draw();
  }
  el('nsTrain').onclick=train;
  content.addEventListener('click',e=>{if(e.target.id==='nsLesson')train();});
  const options=document.createElement('button');
  options.className='iconbtn';options.title='Стол, звук и замеры';options.id='nsTools';options.setAttribute('aria-label',options.title);options.innerHTML=cog;
  bar.insertBefore(options,el('helpBtn')?.parentNode===bar?el('helpBtn'):null);window.dispatchEvent(new Event('resize'));
  function apply(){
    for(const k of ['large','contrast','reduce'])document.body.classList.toggle('ns-'+k,!!settings[k]);
    const colors={forest:0x063b31,wine:0x551124,ocean:0x0a234f};
    window.__nightFelt?.color.setHex(colors[settings.felt]||colors.forest);
    store('options',settings);
    try{localStorage.setItem('agro_local_dialogue',settings.speech?'1':'0');}catch(_){}
    window.syncNightVoice?.(settings.speech);
    if(!settings.speech)window.speechSynthesis?.cancel();
    if(!settings.captions)el('nsSubtitle').hidden=true;
    window.AGRO_PREVIEW?.refresh();
  }
  const metrics=()=>{
    const r=frames.read(),scene=el('scene');
    return (r?r.n+' интервалов · '+r.fps.toFixed(1)+' FPS · в среднем '+r.mean.toFixed(1)+' мс\np95 '+r.p95.toFixed(1)+' мс · p99 '+r.p99.toFixed(1)+' мс · дольше 50 мс ‒ '+r.slow:
      'Замеры появятся в карточной партии.')+'\nБуфер сцены '+scene.width+' × '+scene.height+'. Интервалы отрисовки, без измерения GPU.';
  };
  function config(){
    show('Настройки салуна',`
     <label>Сукно<select data-option="felt"><option value="forest">Изумруд</option><option value="wine">Бордо</option><option value="ocean">Океан</option></select></label>
     ${[['speech','Реплики героев'],['captions','Субтитры'],['speechVolume','Громкость речи'],['fx','Громкость эффектов'],['reduce','Меньше движения'],['large','Крупный текст'],['contrast','Контраст карт']].map(([k,l])=>'<label>'+l+'<input data-option="'+k+'" type="'+(typeof defaults[k]==='number'?'range':'checkbox')+'"></label>').join('')}
     <small>Для озвучки нужен локальный русский голос на устройстве.</small>
     <p id="nsNumbers"></p><button id="nsGraphicsDiag">Диагностика графики</button><div class="nsRow"><button id="nsReport">Копировать замеры</button><button id="nsWipe">Сбросить настройки</button></div>
     <div class="nsRow"><button id="nsLast">Ходы партии</button><button id="nsAudition">Проба голоса</button></div>`);
    for(const n of content.querySelectorAll('[data-option]')){
      const k=n.dataset.option;if(n.type==='checkbox')n.checked=settings[k];else n.value=settings[k];
      n.oninput=()=>{settings[k]=n.type==='checkbox'?n.checked:n.type==='range'?Number(n.value):n.value;apply();};
    }
    el('nsGraphicsDiag').onclick=graphicsSnapshot;
    el('nsReport').onclick=()=>copy(metrics());el('nsNumbers').textContent=metrics();
    metricTimer=setInterval(()=>{if(el('nsNumbers'))el('nsNumbers').textContent=metrics();},750);
    el('nsWipe').onclick=()=>{Object.assign(settings,defaults);apply();config();};
    el('nsLast').onclick=log;
    el('nsAudition').onclick=()=>{
      const c=currentCharacter(),ok=dialogue({name:c.name,character:c.id},'play',true);
      el('nsAudition').textContent=ok?'Повторить':'Нет голоса ru';
      content.querySelector('small').textContent=c.name+' — '+core.lineFor(c.id,'play');
    };
  }
  function graphicsSnapshot(){
    const report=window.AgroGraphicsDiag?.snapshot()||'Диагностика недоступна.';
    show('Диагностика графики',`<p>Снимок состояния, только на устройстве. Отправлять его необязательно.</p>
      <textarea id="nsGraphicsSnapshot" readonly aria-label="Снимок состояния графики" rows="12" style="width:100%;resize:vertical;font:12px/1.5 monospace;background:#13202a;color:#fff4de;padding:8px;border:1px solid #ffd6a540;border-radius:8px"></textarea>
      <div class="nsRow"><button id="nsGraphicsCopy">Копировать</button><button id="nsGraphicsRefresh">Обновить</button></div>
      <small id="nsGraphicsNotice" role="status"></small>`);
    const text=el('nsGraphicsSnapshot');text.value=report;
    el('nsGraphicsRefresh').onclick=graphicsSnapshot;
    el('nsGraphicsCopy').onclick=async()=>{
      try{await navigator.clipboard.writeText(text.value);el('nsGraphicsNotice').textContent='Скопировано';}
      catch(_){text.focus();text.select();text.setSelectionRange(0,text.value.length);el('nsGraphicsNotice').textContent='Текст выделен. Скопируй вручную.';}
    };
  }
  const garageDiag=document.createElement('button');
  garageDiag.id='garageGraphicsDiag';garageDiag.className='secondary';garageDiag.type='button';
  garageDiag.textContent='Диагностика графики';garageDiag.style.cssText='width:100%;margin-top:8px';
  garageDiag.onclick=graphicsSnapshot;el('garageBack')?.insertAdjacentElement('afterend',garageDiag);
  el('nsOptions').onclick=options.onclick=config;
  let currentSpeaker='',speechUntil=0,captionTimer=0,ac;
  function unlock(){
    if(settings.fx>0&&window.AudioContext){
      try{ac??=new AudioContext();if(ac.state==='suspended')ac.resume().catch(()=>{});}catch(_){}
    }
  }
  for(const event of ['pointerdown','keydown'])document.addEventListener(event,unlock,{passive:true});
  const notes={play:[330,110,.11],tap:[152,44,.15],turn:[520,760,.16],ride:[98,42,.33],caught:[420,900,.19],wrong:[280,120,.29],win:[520,1040,.42]};
  function effect(kind){
    if(!ac||!settings.fx||document.hidden||!notes[kind])return;
    const [from,to,seconds]=notes[kind];
    const t=ac.currentTime,gain=ac.createGain();gain.connect(ac.destination);
    gain.gain.setValueAtTime(.0001,t);
    gain.gain.exponentialRampToValueAtTime(.12*settings.fx/100,t+.01);
    gain.gain.exponentialRampToValueAtTime(.0001,t+seconds);
    let src;
    if(kind==='play'){
      const buf=ac.createBuffer(1,Math.ceil(ac.sampleRate*seconds),ac.sampleRate),a=buf.getChannelData(0);
      for(let i=0;i<a.length;i++)a[i]=(Math.random()-.5)*Math.sin(i*.002);
      src=ac.createBufferSource();src.buffer=buf;
    }else{
      src=ac.createOscillator();src.type=kind==='ride'?'triangle':'sine';
      src.frequency.setValueAtTime(from,t);src.frequency.exponentialRampToValueAtTime(to,t+seconds);
    }
    src.connect(gain);src.start();src.stop(t+seconds);src.onended=()=>{src.disconnect();gain.disconnect();};
  }
  const tones={walter:[.91,.83],jesse:[1.18,1.16],gus:[.87,.74],saul:[1.08,1.08],red:[1.12,1.21],vega:[.92,1.05]};
  function dialogue(p,kind,sample=false){
    const text=core.lineFor(p?.character,kind);
    if(!text||document.hidden)return false;
    if(!sample&&settings.captions){
      const node=el('nsSubtitle');node.hidden=false;node.textContent=p.name+'  ·  '+text;
      clearTimeout(captionTimer);captionTimer=setTimeout(()=>{node.hidden=true;},2300);
    }
    if(!sample&&!settings.speech)return false;
    const synth=window.speechSynthesis;
    const voices=synth?.getVoices().filter(v=>v.localService&&/^ru(-|_|$)/i.test(v.lang))||[];
    if(!voices.length||typeof SpeechSynthesisUtterance!=='function')return false;
    const u=new SpeechSynthesisUtterance(text),[rate,pitch]=tones[p.character]||[1,1];
    u.voice=voices[characters.findIndex(c=>c.id===p.character)%voices.length];u.lang='ru-RU';u.rate=rate;u.pitch=pitch;u.volume=settings.speechVolume/100;
    synth.cancel();
    u.onstart=()=>{currentSpeaker=p.id;speechUntil=performance.now()+4800;};
    u.onend=u.onerror=()=>{if(currentSpeaker===p.id)speechUntil=0;};
    synth.speak(u);return true;
  }
  socket?.on('gameState',s=>{
    if(!s||!s.players)return;
    if(s.gameId!==history.game)frames.reset();
    const events=history.record(s);
    if(!events.length)return;
    // Only persist public actions. Avoid a synchronous write on a turn timer update.
    if(events.some(e=>e.kind!=='turn'))store('log',history.lines);
    const player=id=>s.players.find(p=>p.id===id);
    const event=kind=>events.find(e=>e.kind===kind);
    if(event('turn')?.id===selfId)effect('turn');
    if(event('play'))effect('play');
    if(event('ride'))effect('ride');
    if(event('caught'))effect('caught');
    if(event('wrong'))effect('wrong');
    if(event('win'))effect('win');
    const e=event('win')||event('saved')||event('plead')||event('ride')||event('play');
    if(e){
      const speaker=e.kind==='ride'&&event('wrong')?s.reveal.playedById:e.id;
      const kind=e.kind==='ride'&&!s.rodeo?.revenged&&s.rodeo?.level%2===1?(s.reveal?.isLie?'caught':'wrong'):e.kind;
      dialogue(player(kind==='wrong'?speaker:e.id),kind);
    }
  });
  document.addEventListener('visibilitychange',()=>{
    frames.reset();
    if(document.hidden){window.speechSynthesis?.cancel();ac?.suspend().catch(()=>{});el('nsSubtitle').hidden=true;}
    else if(ac&&settings.fx>0)ac.resume().catch(()=>{});
  });
  window.Night={hero,filter,settings,effect,frames,metrics,history,frame:now=>{
    if(!document.hidden&&['playing','rodeo'].includes(gameState?.phase))frames.add(now);
  },talking:id=>id===currentSpeaker&&performance.now()<speechUntil,speech:value=>{settings.speech=value;apply();}};
  apply();hero();filter();
  window.addEventListener('load',apply,{once:true});
})();
