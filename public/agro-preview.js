/* AGROBULL fitting room: render straight into a single, lazily created WebGL
 * canvas shared between the home and garage slots. No GPU->CPU pixel transfer,
 * no per-angle image cache, no interference with the game renderer.
 * A bounded LRU retains actual actors and their suit variants. */
(()=>{
 'use strict';
 const T=window.THREE;
 if(!T||!window.__agroRenderer||typeof createCharacter!=='function'){
  window.AgroGraphicsDiag?.state('preview','unavailable');
  const update=()=>{
   for(const id of ['heroPreview','garagePreview']){
    const slot=document.getElementById(id);if(!slot)continue;
    const character=id==='garagePreview'?(garageCharacter||profile.character):profile.character;
    const skin=id==='garagePreview'?(garageCandidate||walletView().skin):walletView().skin;
    slot.dataset.previewStatus='unavailable';
    slot.dataset.previewCharacter=character;
    slot.dataset.fallbackLabel=(characters.find(c=>c.id===character)?.name||character)+' · '+(AgroCatalog.get(skin)?.name||skin)+' · базовый портрет';
   }
  };
  window.AGRO_PREVIEW={refresh:update,rotate(){},isActive:()=>false};
  update();const o=new MutationObserver(update);for(const id of ['charGrid','skinGrid','homeView','garageView']){const el=document.getElementById(id);if(el)o.observe(el,{childList:true,attributes:true,attributeFilter:['style']});}return;
 }
 const weak=!!window.__agroLowPowerDevice;
 const CACHE_LIMIT=weak?4:8, TAU=Math.PI*2, STEP=.52, ASPECT=384/450;
 const cache=new Map(), stage=new T.Scene(), pivot=new T.Group();
 const cam=new T.PerspectiveCamera(36,ASPECT,.1,20);
 stage.add(pivot);
 // Neutral studio fill preserves the actual texture/skin colors; a warm key
 // and cool rim reveal the silhouette without costly shadow-map passes.
 stage.add(new T.HemisphereLight(0xe4efff,0x514038,.92));
 const key=new T.DirectionalLight(0xffe9d6,1.35);key.position.set(2,3.8,4.2);stage.add(key);
 const fill=new T.DirectionalLight(0xd4e7fa,.42);fill.position.set(-3,1.4,3);stage.add(fill);
 const edge=new T.DirectionalLight(0x83c8dc,.85);edge.position.set(-3,2,-3);stage.add(edge);
 let idleTimer=null;
 let renderer=null, surface=null, current=null, activeSlot=null, lastKey='';
 let frameTimer=null, releaseTimer=null, lastDraw=-Infinity, failed=false, lost=false;
 let failedSlot=null;
 let angle=.12, desired=.12, pointer=null, pixelWidth=0,pixelHeight=0;
 const stats={renders:0,created:0,hits:0,evictions:0,contexts:0,contextFailures:0};
 const slots=['heroPreview','garagePreview'].map(id=>document.getElementById(id)).filter(Boolean);
 const normalize=a=>Math.atan2(Math.sin(a),Math.cos(a));

 function selection(){
  if(document.hidden||document.getElementById('mainOverlay')?.style.display==='none')return null;
  const garage=document.getElementById('garageView')?.style.display==='block';
  const home=document.getElementById('homeView')?.style.display!=='none';
  const slot=document.getElementById(garage?'garagePreview':home?'heroPreview':'');
  if(!slot||!slot.getClientRects().length)return null;
  const w=walletView(),character=garage?(garageCharacter||profile.character):profile.character;
  const skin=garage?(garageCandidate||w.skin):w.skin;
  return {slot,garage,character,skin,ready:characterModelReady(character)};
 }
 function nameFor(s){
  return (characters.find(c=>c.id===s.character)?.name||s.character)+' · '+(AgroCatalog.get(s.skin)?.name||'Бармен');
 }
 function dispose(entry){
  if(entry.actor.parent)pivot.remove(entry.actor);
  // AGRO_ASSETS owns reference-counted suit maps and shared GLB resources.
  window.AGRO_ASSETS?.disposeActor(entry.actor);
 }
 function evict(k){
  const entry=cache.get(k);if(!entry)return;
  if(current===entry)current=null;
  cache.delete(k);dispose(entry);stats.evictions++;
 }
 function getActor(s){
  const k=s.character+'|'+s.skin+'|'+Number(s.ready);
  // When an async GLB becomes available, never reuse its outdated fallback.
  if(s.ready)for(const [id,item] of cache)if(item.character===s.character&&!item.ready)evict(id);
  let entry=cache.get(k);
  if(entry){cache.delete(k);cache.set(k,entry);stats.hits++;return entry;}
  const actor=createCharacter({character:s.character,skin:s.skin},0);
  if(!actor)return null;
  if(s.character==='gus'&&actor.userData.glb)actor.rotation.y=Math.PI;
  // Cards obscure the costume, and aren't part of the purchased skin.
  const cards=actor.userData.gusCards;if(cards)cards.visible=false;
  entry={actor,character:s.character,ready:s.ready,key:k};
  cache.set(k,entry);stats.created++;
  while(cache.size>CACHE_LIMIT)evict(cache.keys().next().value);
  return entry;
 }
 function showStatus(s,message){
  const cap=document.getElementById(s.slot.id+'Name');
  if(cap)cap.textContent=nameFor(s)+(message?' · '+message:'');
  s.slot.dataset.previewStatus=message?'unavailable':'ready';s.slot.dataset.previewCharacter=s.character;s.slot.dataset.fallbackLabel=nameFor(s)+' · базовый портрет';
 }
 function modelCaption(s){
   if(!s.ready){
    const model=s.character==='gus'?window.AGRO_GUS_CHARACTER:s.character==='saul'?window.AGRO_SAUL_CHARACTER:window.AGRO_HUMAN_MODELS?.[s.character];
    const caption=document.getElementById(s.slot.id+'Name');
    if(caption&&model?.load)caption.textContent=nameFor(s)+(model.error?' · базовая модель':' · загрузка модели…');
   }
 }
 function createRenderer(s){
  if(renderer)return true;
  if(failed&&failedSlot===s.slot)return false;
  failed=false;
  window.AgroGraphicsDiag?.state('preview','creating');
  try{
   surface=document.createElement('canvas');
   surface.className='agro-preview-surface';
   surface.setAttribute('aria-hidden','true');
   // The small, mostly static canvas must keep its last completed frame through scroll/compositing.
   // No readback and no retained buffer on the main game renderer.
   renderer=new T.WebGLRenderer({canvas:surface,alpha:true,antialias:!weak,
    powerPreference:'high-performance',stencil:false,preserveDrawingBuffer:true});
   renderer.setPixelRatio(1);
   renderer.setClearColor(0x000000,0);
   renderer.toneMapping=T.ACESFilmicToneMapping;
   renderer.toneMappingExposure=.87;
   renderer.outputEncoding=T.sRGBEncoding;
   renderer.shadowMap.enabled=false;
   const ownSurface=surface;
   surface.addEventListener('webglcontextlost',e=>{
    if(surface!==ownSurface)return;
    e.preventDefault();lost=true;lastKey='';window.AgroGraphicsDiag?.state('preview','lost');
    const sel=selection();if(sel)showStatus(sel,'3D временно недоступно');
   });
   surface.addEventListener('webglcontextrestored',()=>{
    if(surface!==ownSurface)return;
    lost=false;lastKey='';pixelWidth=pixelHeight=0;window.AgroGraphicsDiag?.state('preview','restoring');refresh();
   });
   stats.contexts++;window.AgroGraphicsDiag?.state('preview','ready');return true;
  }catch(error){
   failed=true;failedSlot=s.slot;stats.contextFailures++;window.AgroGraphicsDiag?.state('preview','creation-failed');
   renderer?.dispose();renderer=null;surface?.remove();surface=null;
   console.warn('AGROBULL fitting-room WebGL unavailable:',error.message);
   showStatus(s,'3D недоступно');return false;
  }
 }
 function release(){
  clearTimeout(idleTimer);
  if(frameTimer!==null){clearTimeout(frameTimer);frameTimer=null;}
  if(releaseTimer!==null){clearTimeout(releaseTimer);releaseTimer=null;}
  pointer=null;
  current=null;activeSlot=null;lastKey='';pixelWidth=pixelHeight=0;
  for(const entry of cache.values())dispose(entry);
  cache.clear();
  const old=renderer;
  const node=surface;
  renderer=null;surface=null;lost=false;failed=false;failedSlot=null;
  // Dispose the preview context only, never the renderer used by the game.
  if(old){window.AgroGraphicsDiag?.state('preview','released');old.dispose();old.forceContextLoss?.();}
  node?.remove();
 }
 function scheduleRelease(){
  if(renderer&&releaseTimer===null)releaseTimer=setTimeout(()=>{
   releaseTimer=null;if(!selection())release();
  },2500);
 }
 function dimensions(s){
  // Retain at least the original 384×450, even on small displays. Desktop
  // high-DPI portrait output can grow to 768×900; never render a 4K thumbnail.
  const rect=s.slot.getBoundingClientRect();
  const cssWidth=Math.min(rect.width,rect.height*ASPECT)||384;
  const cap=weak?512:768;
  const width=Math.max(384,Math.min(cap,Math.ceil(cssWidth*Math.min(window.devicePixelRatio||1,3)/32)*32));
  return [width,Math.round(width/ASPECT)];
 }
 function draw(){
  frameTimer=null;clearTimeout(idleTimer);
  const s=selection();
  if(!s){pointer=null;scheduleRelease();return;}
  if(releaseTimer!==null){clearTimeout(releaseTimer);releaseTimer=null;}
  if(!createRenderer(s)||lost){showStatus(s,'3D недоступно');return;}
  try{
   const actorKey=s.character+'|'+s.skin+'|'+Number(s.ready),switched=activeSlot!==s.slot;
   if(switched){
    pointer=null;activeSlot=s.slot;s.slot.replaceChildren(surface);showStatus(s,'Загрузка 3D');
   }
   if(!current||current.key!==actorKey){
    const entry=getActor(s);
    if(!entry)return;
    if(current?.actor.parent)pivot.remove(current.actor);
    pivot.add(entry.actor);current=entry;
   }
   if(s.garage){
    // Pointer movement is reflected directly. Arrow clicks use short easing.
    const delta=normalize(desired-angle);
    angle=normalize(pointer||Math.abs(delta)<.008?desired:angle+delta*.38);
   }
   // Only the two original mascots animate on the home screen. Their card-table
   // bones are reused in a standing rest pose. Fitting-room canvases remain static.
   const time=performance.now();
   const live=!s.garage&&s.ready&&['red','vega'].includes(s.character)&&!!window.Night&&
     !window.Night.settings.reduce&&!window.AgroSettings?.getPreferences().battery;
   if(live&&!current.idle)current.idle=window.AGRO_NATIVE_RIG?.attach(current.actor,s.character);
   if(current.idle){
     const rig=current.idle;
     window.AGRO_NATIVE_RIG.pose(rig,live?time:0,'idle',1,live?.48*Math.sin(time*.0008):0);
     for(const leg of rig.hips){leg.hip.rotation.set(0,0,0);leg.knee.rotation.set(0,0,0);}
     for(const arm of rig.arms){arm.shoulder.rotation.set(0,0,0);arm.elbow.rotation.set(0,0,0);}
     if(!live){rig.eyes.scale.y=rig.pupils.scale.y=1;rig.head.rotation.set(0,0,0);}
   }
   const turn=s.garage?angle:.12;
   const [width,height]=dimensions(s);
   const drawKey=s.slot.id+'|'+actorKey+'|'+turn.toFixed(5)+'|'+width+'x'+height;
   if(!live&&!switched&&drawKey===lastKey&&!current.wasLive){modelCaption(s);return;}
   current.wasLive=live;
   if(width!==pixelWidth||height!==pixelHeight){
    renderer.setSize(width,height,false);pixelWidth=width;pixelHeight=height;
    cam.aspect=width/height;cam.updateProjectionMatrix();
   }
   if(s.garage){cam.position.set(0,1.50,4.65);cam.lookAt(0,1.17,0);}
   else{cam.position.set(0,1.73,2.92);cam.lookAt(0,1.54,0);}
   pivot.rotation.y=turn;
   renderer.render(stage,cam);
   lastDraw=performance.now();lastKey=drawKey;stats.renders++;window.AgroGraphicsDiag?.draw('preview');
   s.slot.dataset.previewKey=actorKey;
   showStatus(s,'');
   modelCaption(s);
   if(s.garage&&Math.abs(normalize(desired-angle))>=.008)refresh();
   else if(live)idleTimer=setTimeout(refresh,weak?100:65);
  }catch(error){
   lastKey='';window.AgroGraphicsDiag?.state('preview','render-failed');showStatus(s,'3D временно недоступно');
   console.warn('AGROBULL portrait render skipped:',error.message);
  }
 }
 function refresh(){
  const s=selection();
  if(!s){
   if(!renderer)failed=false;
   if(frameTimer!==null){clearTimeout(frameTimer);frameTimer=null;}
   pointer=null;
   if(typeof gameState!=='undefined'&&['playing','rodeo'].includes(gameState?.phase))release();
   else scheduleRelease();
   return;
  }
  if(releaseTimer!==null){clearTimeout(releaseTimer);releaseTimer=null;}
  if(frameTimer!==null)return;
  const fps=weak||window.AgroSettings?.getPreferences().battery?30:60;
  frameTimer=setTimeout(draw,Math.max(0,1000/fps-(performance.now()-lastDraw)));
 }
 function rotate(delta){
  if(!Number.isFinite(delta)||!selection()?.garage)return;
  desired=normalize(desired+delta);refresh();
 }
 window.AGRO_PREVIEW={refresh,rotate,reset(){angle=desired=.12;refresh();},isActive:()=>!!activeSlot&&!!renderer&&document.getElementById('mainOverlay')?.style.display!=='none'&&document.getElementById(activeSlot.id==='garagePreview'?'garageView':'homeView')?.style.display!=='none',getStats:()=>({...stats,cacheSize:cache.size,cacheLimit:CACHE_LIMIT,
  angle,desired,active:!!selection(),context:!!renderer,renderWidth:pixelWidth,renderHeight:pixelHeight})};
 document.getElementById('skinPrevious')?.addEventListener('click',()=>rotate(-STEP));
 document.getElementById('skinNext')?.addEventListener('click',()=>rotate(STEP));
 const fitting=document.getElementById('garagePreview');
 fitting?.addEventListener('pointerdown',e=>{
  if(pointer!==null||e.button!==0)return;
  pointer={id:e.pointerId,x:e.clientX};
  desired=angle;
  fitting.setPointerCapture?.(e.pointerId);
 });
 fitting?.addEventListener('pointermove',e=>{
  if(pointer?.id!==e.pointerId)return;
  const dx=e.clientX-pointer.x;pointer.x=e.clientX;
  rotate(dx*.012);
 });
 const end=e=>{if(pointer?.id===e.pointerId){pointer=null;refresh();}};
 for(const event of ['pointerup','pointercancel','lostpointercapture'])fitting?.addEventListener(event,end);
 window.addEventListener('blur',()=>{pointer=null;});
 window.addEventListener('resize',refresh);
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden)release();else refresh();
 });
 window.addEventListener('pagehide',release);
 window.addEventListener('pageshow',refresh);
 const observer=new MutationObserver(refresh);
 for(const id of ['charGrid','skinGrid','homeView','garageView','mainOverlay']){
  const node=document.getElementById(id);if(node)observer.observe(node,{childList:true,attributes:true,attributeFilter:['style']});
 }
 if(typeof ResizeObserver!=='undefined'){
  const ro=new ResizeObserver(refresh);for(const slot of slots)ro.observe(slot);
 }
 const originalRefresh=window.__agroRefreshActors;
 window.__agroRefreshActors=()=>{originalRefresh?.();refresh();};
 refresh();
})();
