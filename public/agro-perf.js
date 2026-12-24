/* AGROBULL PERF — adaptive GPU load controller.
 * Works with the existing quality/battery/FPS settings from agro-extra.js.
 * Loaded last so it wraps the final renderer chain instead of replacing it.
 */
(() => {
  'use strict';

  const renderer = window.__agroRenderer;
  if (!renderer || typeof renderer.render !== 'function' ||
      typeof renderer.setPixelRatio !== 'function' || typeof THREE === 'undefined') return;

  const G = window.AgroGraphics;
  const PIXEL_CAP = G.CAPS;
  const STORAGE_KEY = 'agro_settings_v1';
  const readSettings = () => {
    try {
      const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return value && typeof value === 'object' ? value : {};
    } catch (_) {
      return {};
    }
  };

  const saved = readSettings();
  if (document.head) {
    const perfStyle = document.createElement('style');
    perfStyle.textContent =
      'html.agro-perf-lite #grade,html.agro-perf-lite #filmgrain,html.agro-perf-lite #vignette{display:none!important}' +
      'html.agro-perf-lite .overlay{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}' +
      'html.agro-perf-lite .glow{filter:none!important;box-shadow:none!important}' +
      'body:not(.agro-game-active) #agroPerfHud,html.agro-3d-unavailable #agroPerfHud{display:none}';
    document.head.appendChild(perfStyle);
  }
  const weakDevice = !!window.__agroLowPowerDevice;
  let preferences = window.AgroSettings?.getPreferences() || {
    quality: Object.hasOwn(PIXEL_CAP,saved.q)?saved.q:(weakDevice?'medium':'high'),
    battery:!!saved.battery,
    fps:[0,30,60].includes(Number(saved.fps))?Number(saved.fps):60
  };
  let scale = weakDevice ? 0.98 : 1;
  let tier = 0;
  let lastPixelRatio = 0;
  let lastWidth=0,lastHeight=0;
  let lastFrameAt = 0;
  let frameAverage = 16.67;
  let cpuAverage = 0;
  let samples = 0;
  let lastEvaluation = 0;
  let lastQualityChange = 0;
  let shadowCounter = 0;
  let hudFrames = 0;
  let lastHudAt = performance.now();
  const hudIntervals = [];
  let lastHudMatch = null;
  let collected = false;
  const additiveObjects = [];
  const scenery = [], lanterns = [], matte = new WeakMap();
  let pendingScale = false;
  let pendingViewport = false;
  let forceViewport = false;
  function matteMaterial(m){
    if(!matte.has(m)){
      const l=new THREE.MeshLambertMaterial({
        color:m.color,map:m.map,emissive:m.emissive,emissiveMap:m.emissiveMap,
        emissiveIntensity:m.emissiveIntensity,side:m.side,vertexColors:m.vertexColors,
        fog:m.fog,transparent:m.transparent,opacity:m.opacity,depthWrite:m.depthWrite,
        alphaTest:m.alphaTest
      });
      l.name=m.name;matte.set(m,l);
    }
    return matte.get(m);
  }
  // Collect only the fixed saloon. Player, suit, preview, felt and rider materials stay intact.
  function sceneryQuality(){
    const eco=preferences.battery||preferences.quality==='low';
    for(const {node,original} of scenery)node.material=eco?matteMaterial(original):original;
    // Keep the warm/cool fill pair. The main key, hemisphere and ambient are always present.
    lanterns.forEach(({node,visible},index)=>{node.visible=visible&&(!eco||index<2);});
  }

  const nativeSetPixelRatio = renderer.setPixelRatio.bind(renderer);
  const nativeSetSize=renderer.setSize.bind(renderer);
  const nativeSetDrawingBufferSize=renderer.setDrawingBufferSize?.bind(renderer);
  const previousRender = renderer.render.bind(renderer);

  function targetFrameMs() {
    const fps=G.policy(preferences,weakDevice).fps;
    return fps>0?1000/fps:1000/60;
  }

  function effectivePixelRatio() {
    return G.pixelRatio(preferences,weakDevice,window.devicePixelRatio,scale,window.innerWidth,window.innerHeight,renderer.capabilities?.maxTextureSize||Infinity);
  }

  function applyPixelRatio(force = false) {
    const next = effectivePixelRatio();
    const width=Math.max(1,window.innerWidth),height=Math.max(1,window.innerHeight);
    const changedRatio=Math.abs(next-lastPixelRatio)>.00001;
    const changedSize=width!==lastWidth||height!==lastHeight;
    if (!force && !changedRatio && !changedSize) return;
    // Set dimensions and DPR in one allocation. CSS sizes are owned by #scene.
    if(nativeSetDrawingBufferSize)nativeSetDrawingBufferSize(width,height,next);
    else{
      if(changedRatio||force)nativeSetPixelRatio(next);
      if(changedSize)nativeSetSize(width,height,false);
    }
    lastPixelRatio = next;lastWidth=width;lastHeight=height;
  }

  function queueViewport(force = false) {
    pendingViewport = true;
    forceViewport ||= force;
  }

  function prepareDraw() {
    if (!pendingViewport && !pendingScale) return;
    const updateTier = pendingScale;
    const force = forceViewport;
    // Clear only after a successful resize, so a renderer/context error can retry.
    applyPixelRatio(force);
    pendingViewport = false;
    forceViewport = false;
    pendingScale = false;
    if (updateTier) applyTier();
  }

  // Requests never clear the existing canvas while a frame is throttled or hidden.
  renderer.setPixelRatio = function setAdaptivePixelRatio() {
    queueViewport();
    return renderer;
  };

  function collectSceneEffects() {
    if (collected || typeof scene === 'undefined' || !scene || typeof scene.traverse !== 'function') return;
    collected = true;
    scene.traverse(object => {
      if (object?.isPointLight)lanterns.push({node:object,visible:object.visible});
      if (!object || !object.material) return;
      const m=object.material;
      if(object.isMesh && object.parent===scene && !object.isSkinnedMesh &&
          m.isMeshStandardMaterial && !m.transparent && !m.emissiveMap &&
          m!==window.__nightFelt && m.emissive.getHex()===0)scenery.push({node:object,original:m});
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      const additive = materials.some(material => material && material.blending === THREE.AdditiveBlending);
      if (additive) {
        object.userData = object.userData || {};
        object.userData.agroPerfVisible = object.visible;
        additiveObjects.push(object);
      }
    });
  }

  function tierFor(value) {
    if (value >= 0.9) return 3;
    if (value > 0.78) return 2;
    return 1;
  }

  function applyTier(force = false) {
    const nextTier = tierFor(scale);
    if (!force && nextTier === tier) return;
    tier = nextTier;
    // Shadows still follow the player's own graphics setting; only refresh frequency changes.
    if (renderer.shadowMap) renderer.shadowMap.autoUpdate = false;
    const lite = tier === 1;
    additiveObjects.forEach(object => {
      object.visible = object.userData.agroPerfVisible !== false && !lite;
    });
    document.documentElement.classList.toggle('agro-perf-lite', lite);
  }

  function evaluate(now) {
    const target = targetFrameMs();
    const severe=frameAverage>target*2.2;
    if (samples < (severe?10:35) || now - lastEvaluation < (severe?400:900)) return;
    lastEvaluation = now;

    const slow = frameAverage > target * 1.16;
    const verySlow = frameAverage > target * 1.48;
    const fast = frameAverage < target * 1.035 && cpuAverage < target * 0.72;

    if (slow && scale > G.scaleFloor(weakDevice)) {
      scale = Math.max(G.scaleFloor(weakDevice), scale - (verySlow ? 0.09 : 0.055));
      lastQualityChange = now;
      samples = 0;
      frameAverage = target;
      pendingScale = true;
      return;
    }

    if (fast && scale < 1 && now - lastQualityChange > 7000) {
      scale = Math.min(1, scale + 0.035);
      lastQualityChange = now;
      samples = 0;
      frameAverage = target;
      pendingScale = true;
    }
  }

  function getBufferDimensions() {
    const gl=renderer.getContext?.();
    const w=gl?.drawingBufferWidth??renderer.domElement?.width;
    const h=gl?.drawingBufferHeight??renderer.domElement?.height;
    return [w??Math.floor(lastWidth*lastPixelRatio),h??Math.floor(lastHeight*lastPixelRatio)];
  }

  function motionReport(){
    if(!hudIntervals.length)return {samples:0,p95Ms:null,longFrames:0};
    const sorted=hudIntervals.slice().sort((a,b)=>a-b);
    return {samples:sorted.length,p95Ms:Number(sorted[Math.ceil(sorted.length*.95)-1].toFixed(1)),
      longFrames:sorted.filter(ms=>ms>50).length};
  }

  function clearHud(now) {
    hudIntervals.length=0;
    hudFrames=0;
    lastHudAt=now;
    if(hud)hud.textContent='Измерение кадров…';
  }

  function recordRenderedFrame(startedAt, cpuMs) {
    const now = startedAt;
    const matchId=typeof gameState==='undefined'?null:(gameState?.gameId??null);
    if(hud&&matchId!==lastHudMatch){
      lastHudMatch=matchId;
      clearHud(now);
      lastFrameAt=0;
    }
    window.Night?.frame?.(startedAt);
    if (!lastFrameAt) {
      lastFrameAt = now;
      frameAverage = targetFrameMs();
      cpuAverage = cpuMs;
      samples = 0;
      return;
    }

    const rawDelta = now - lastFrameAt;
    const delta = Math.min(1000,rawDelta);
    lastFrameAt = now;
    frameAverage += (delta - frameAverage) * 0.08;
    cpuAverage += (cpuMs - cpuAverage) * 0.08;
    samples++;
    evaluate(now);

    if(hud){
      hudFrames++;
      if(hudIntervals.length>=120)hudIntervals.shift();
      hudIntervals.push(rawDelta);
    }
    if (hud && now - lastHudAt >= 1000) {
      const info = renderer.info && renderer.info.render ? renderer.info.render : {};
      const fps = Math.round(hudFrames * 1000 / Math.max(1, now - lastHudAt));
      const [width,height]=getBufferDimensions();
      const report=motionReport();
      hud.textContent = fps + ' FPS · качество ' + scale.toFixed(2) +
        ' · DPR ×' + lastPixelRatio.toFixed(2) + ' · '+width+'×'+height +
        '\nвызовов ' + (info.calls || 0) + ' · треугольников ' +
        (Math.round((info.triangles || 0) / 1000)) + 'k' +
        '\np95 ' + report.p95Ms + ' мс · >50 мс ' + report.longFrames + '/' + report.samples;
      hudFrames = 0;
      lastHudAt = now;
    }
  }

  // The main app and agro-extra.js have already wrapped render. We measure only real draws,
  // not calls skipped by the user's 30/60 FPS limiter.
  renderer.render = function adaptiveRender(sceneArg, cameraArg) {
    // Changing canvas.width/height clears the back buffer. Reallocate before the
    // next draw, never after a completed frame or on a frame rejected by the gate.
    prepareDraw();
    const shadowMap = renderer.shadowMap;
    if (shadowMap && shadowMap.enabled && shadowMap.autoUpdate === false) {
      const interval = tier === 3 ? 2 : tier === 2 ? 4 : 8;
      if (++shadowCounter >= interval) {
        shadowCounter = 0;
        shadowMap.needsUpdate = true;
      }
    }

    const before = renderer.info && renderer.info.render ? renderer.info.render.frame : null;
    const startedAt = performance.now();
    const result = previousRender(sceneArg, cameraArg);
    const cpuMs = performance.now() - startedAt;
    const after = renderer.info && renderer.info.render ? renderer.info.render.frame : null;

    if(typeof gameState!=='undefined'&&!gameState){lastFrameAt=0;samples=0;}else if (before == null || after !== before) recordRenderedFrame(startedAt, cpuMs);
    return result;
  };

  const hud = /[?&]perf=1(?:&|$)/.test(window.location.search)
    ? document.createElement('div') : null;
  if (hud) {
    hud.id = 'agroPerfHud';
    hud.textContent='Измерение кадров…';
    hud.style.cssText = 'position:fixed;right:8px;bottom:28px;z-index:120;padding:5px 8px;border:1px solid #5f9d78;border-radius:8px;background:#06130ddd;color:#baf3ca;font:700 10px/1.4 monospace;white-space:pre;pointer-events:none';
    document.body.appendChild(hud);
  }

  function setPreferences(next = {}) {
    const previous=JSON.stringify(preferences);
    if (Object.prototype.hasOwnProperty.call(next, 'quality') &&
        Object.prototype.hasOwnProperty.call(PIXEL_CAP, next.quality)) {
      preferences.quality = next.quality;
    }
    if (Object.prototype.hasOwnProperty.call(next, 'battery')) preferences.battery = !!next.battery;
    if (Object.prototype.hasOwnProperty.call(next, 'fps') && [0, 30, 60].includes(Number(next.fps))) {
      preferences.fps = Number(next.fps);
    }
    if(previous!==JSON.stringify(preferences)){
      sceneryQuality();
      scale=weakDevice?.98:1;
      lastFrameAt=0;samples=0;frameAverage=targetFrameMs();lastQualityChange=performance.now();
      applyTier(true);
    }
    queueViewport();
  }

  function setQuality(name) {
    setPreferences({ quality: name });
  }

  function resetAdaptiveQuality() {
    scale = weakDevice ? 0.94 : 1;
    samples = 0;
    frameAverage = targetFrameMs();
    lastQualityChange = performance.now();
    queueViewport();
    applyTier(true);
  }

  function recoverContext(){
    scale=Math.max(G.scaleFloor(weakDevice),Math.min(scale,.70));
    samples=0;lastFrameAt=0;frameAverage=targetFrameMs();lastQualityChange=performance.now();
    queueViewport(true);applyTier(true);
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      clearHud(performance.now());
      lastFrameAt = 0;
      samples = 0;
      frameAverage = targetFrameMs();
    }
  });

  collectSceneEffects();
  sceneryQuality();
  applyPixelRatio(true);
  applyTier(true);

  window.AgroPerf = {
    setPreferences,
    resize:()=>queueViewport(),
    prepareDraw,
    setQuality,
    resetAdaptiveQuality,
    recoverContext,
    getStats: () => ({
      quality: preferences.quality,
      battery: preferences.battery,
      fpsLimit: G.policy(preferences,weakDevice).fps,
      adaptiveScale: Number(scale.toFixed(3)),
      pixelRatio: lastPixelRatio,
      drawingBuffer:getBufferDimensions(),
      frameTiming:motionReport(),
      roomMaterials:scenery.length, pointLights:lanterns.filter(l=>l.node.visible).length,
      tier
    })
  };
})();
