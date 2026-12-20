/* One graphics policy for initial settings, adaptive quality and the main loop. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AgroGraphics = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const CAPS = Object.freeze({low:.82, medium:1.08, high:1.38, ultra:2});
  const BATTERY_CAP = .82;
  // Pixel budgets refer to the actual drawing buffer, not CSS dimensions.
  // Ultra permits native 3840×2160, including a 1920×1080 CSS viewport at DPR 2.
  const PIXELS=Object.freeze({low:1800000,medium:3200000,high:5500000,ultra:3840*2160});
  const scaleFloor=weak=>weak?.72:.55;
  const clamp = (n,lo,hi) => Math.min(hi,Math.max(lo,n));
  function isLowPower(win, nav) {
    return !!(win.matchMedia && win.matchMedia('(pointer: coarse)').matches) ||
      Math.min(win.innerWidth || 0, win.innerHeight || 0) < 720 ||
      ((Number(nav.hardwareConcurrency)||8)<=4 && (Number(nav.deviceMemory)||8)<=4);
  }
  function policy(settings, weak) {
    const quality = Object.hasOwn(CAPS,settings.quality) ? settings.quality : (weak?'medium':'high');
    const battery = !!settings.battery;
    const limit = [0,30,60].includes(Number(settings.fps)) ? Number(settings.fps) : (weak?30:60);
    return {quality,battery,fps:battery?30:limit,
      cap:Math.min(CAPS[quality],battery?BATTERY_CAP:Infinity,weak?1.08:Infinity),
      shadows:!weak&&!battery&&quality!=='low',
      dust:!weak&&!battery&&(quality==='high'||quality==='ultra')};
  }
  function pixelRatio(settings, weak, deviceDpr, scale=1, width=0, height=0, maxSize=Infinity) {
    const p=policy(settings,weak);
    const pixels=Math.min(PIXELS[p.quality],weak?1600000:Infinity,p.battery?1200000:Infinity);
    const sizeCap=width>0&&height>0?Math.min(Math.sqrt(pixels/(width*height)),maxSize/Math.max(width,height)):Infinity;
    const cap = Math.min(p.cap, Math.max(.1,Number(deviceDpr)||1),sizeCap);
    // Quantize down so rounding can never exceed the selected cap or native DPR.
    const desired = cap * clamp(Number(scale)||1,scaleFloor(weak),1);
    return Math.min(cap,Math.max(Math.min(.36,cap),Math.floor((desired+1e-8)*100)/100));
  }
  function fov(value, fallback=72) {
    const n=Number(value);
    return clamp(Number.isFinite(n)&&n>0?n:fallback,58,90);
  }
  // Timestamp scheduler with remainder carry, avoiding 30 → 20 FPS on a 60 Hz display.
  function createFrameGate(){
    let due=null, previousLimit=null;
    return (now,fps)=>{
      if (!fps){due=null;previousLimit=fps;return true;}
      const step=1000/fps;
      if(due===null||fps!==previousLimit||now-due>step*3){due=now+step;previousLimit=fps;return true;}
      if(now+1<due)return false;
      due+=step;
      if(due<now)due=now+step;
      return true;
    };
  }
  return Object.freeze({CAPS,BATTERY_CAP,PIXELS,scaleFloor,isLowPower,policy,pixelRatio,fov,createFrameGate});
});
