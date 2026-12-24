'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const T=require('../public/three.min.js');
const G=require('../public/agro-graphics');
const code=name=>fs.readFileSync(require('node:path').join(__dirname,'../public',name),'utf8');
const html=code('index.html');
const resize=html.slice(html.indexOf('function resize3d(){'),html.indexOf('function show3dInitError'));
function fixture(weak,saved,search=''){
  const nodes=new Map(),events=new Map(),timers=[];
  const make=()=>({
    style:{setProperty(){}},classList:{toggle(){},add(){},remove(){}},children:[],
    listeners:{},appendChild(node){this.children.push(node);node.parentNode=this;},
    append(node){this.appendChild(node);},prepend(node){this.appendChild(node);},
    querySelector(id){if(!nodes.has(id))nodes.set(id,make());return nodes.get(id);},
    querySelectorAll(){return [];},addEventListener(event,cb){this.listeners[event]=cb;},setAttribute(){}
  });
  const document={head:make(),body:make(),documentElement:make(),createElement:make,
    getElementById(){return null;},querySelector(){return null;},querySelectorAll(){return [];},addEventListener(event,cb){this.listeners[event]=cb;},listeners:{}};
  const storage=new Map([['agro_settings_v1',JSON.stringify(saved)]]);
  let now=1,changes=0;
  const renderer={
    shadowMap:{enabled:!weak},info:{render:{frame:0}},setPixelRatio(n){this.ratio=n;changes++;},
    setSize(w,h){this.size=[w,h];},
    setDrawingBufferSize(w,h,dpr){this.size=[w,h];this.ratio=dpr;this.buffer=[Math.floor(w*dpr),Math.floor(h*dpr)];changes++;},
    render(){this.info.render.frame++;this.drawVersion=changes;}
  };
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(72,1,.1,100),dust={visible:true};
  const light=new T.DirectionalLight();light.castShadow=!weak;light.shadow.mapSize.set(1536,1536);scene.add(light);
  const wall=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial());
  const reference=wall.material;scene.add(wall);
  for(let i=0;i<8;i++)scene.add(new T.PointLight());
  const c=vm.createContext({console,THREE:T,document,renderer,scene,camera,dust,navigator:{},
    socket:{on(){}},performance:{now:()=>now},location:{search},innerWidth:weak?390:1280,innerHeight:weak?844:800,devicePixelRatio:2,
    __agroRenderer:renderer,__agroLowPowerDevice:weak,lowPowerMode:weak,AgroGraphics:G,
    localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
    addEventListener:(event,cb)=>{const a=events.get(event)||[];a.push(cb);events.set(event,a);},
    setTimeout:cb=>{timers.push(cb);},clearTimeout(){},
    matchMedia:()=>({matches:weak})
  });
  c.window=c;
  vm.runInContext(code('agro-extra.js'),c);
  vm.runInContext(code('agro-mobile.js'),c);
  vm.runInContext(code('agro-perf.js'),c);
  vm.runInContext(resize,c);
  const fire=event=>{for(const cb of events.get(event)||[])cb();while(timers.length)timers.shift()();};
  const change=(id,val)=>{
    const node=nodes.get('#'+id);if(typeof val==='boolean')node.checked=val;else node.value=String(val);
    const overlay=document.body.children.find(x=>x.id==='setO');
    overlay.listeners.input({target:{id}});
  };
  return {c,document,renderer,camera,scene,light,dust,storage,change,fire,wall,reference,changes:()=>changes,frame:ms=>{now+=ms;renderer.render(scene,camera);
      assert.equal(renderer.drawVersion,changes,'DPR allocation after draw would present a black frame');}};
}
for(const weak of [false,true]){
  const f=fixture(weak,{q:'low',fps:60,fov:90,battery:true});
  const {c,renderer,camera}=f;
  assert(f.wall.material.isMeshLambertMaterial);
  assert.equal(c.AgroPerf.getStats().pointLights,2);
  assert.equal(camera.fov,90);assert.equal(renderer.shadowMap.enabled,false);
  assert(renderer.ratio<=.82);assert.equal(c.AgroPerf.getStats().fpsLimit,30);
  c.innerWidth=weak?844:1600;c.innerHeight=weak?390:900;
  const oldBuffer=renderer.buffer.slice(),beforeRotation=f.changes();
  c.resize3d();f.fire('resize');f.fire('orientationchange');
  assert.deepEqual(renderer.buffer,oldBuffer,'resize events must not clear the current canvas between frames');
  assert.equal(f.changes(),beforeRotation);
  f.frame(34);
  assert.equal(f.changes(),beforeRotation+1,'a resize burst is coalesced into the next draw');
  assert.deepEqual(renderer.buffer,[Math.floor(c.innerWidth*renderer.ratio),Math.floor(c.innerHeight*renderer.ratio)]);
  assert.equal(camera.fov,90);assert.equal(renderer.shadowMap.enabled,false);
  assert.equal(camera.aspect,c.innerWidth/c.innerHeight);assert(renderer.ratio<=.82);
  const writes=f.changes();c.resize3d();f.frame(34);assert.equal(f.changes(),writes,'no duplicate DPR allocation');
  c.devicePixelRatio=.7;c.resize3d();assert(renderer.ratio>.7);f.frame(34);assert(renderer.ratio<=.7);
  c.devicePixelRatio=2;c.resize3d();f.frame(34);assert(renderer.ratio<=.82);
  f.change('sB',false);assert.equal(c.AgroSettings.getPreferences().quality,'low');assert.equal(c.AgroPerf.getStats().fpsLimit,60);
  f.change('sQ','ultra');const prev=f.changes();f.frame(34);
  assert.equal(f.changes(),prev+1);assert.equal(f.wall.material,f.reference);assert(c.AgroPerf.getStats().pointLights>=8);assert.equal(renderer.shadowMap.enabled,!weak);assert(renderer.ratio<=(weak?1.08:2));
  if(!weak)assert.equal(f.light.shadow.mapSize.x,2048);
  c.AgroSettings.setFov(81);c.resize3d();f.fire('orientationchange');assert.equal(camera.fov,81);
  assert.equal(JSON.parse(f.storage.get('agro_settings_v1')).fov,81);
  f.change('sB',true);assert.equal(renderer.shadowMap.enabled,false);f.frame(34);assert(renderer.ratio<=.82);
  const ratio=renderer.ratio;
  for(let i=0;i<200;i++)f.frame(60);
  assert(renderer.ratio<ratio);assert(renderer.ratio<=.82);assert.equal(camera.fov,81);
  assert.equal(renderer.shadowMap.enabled,false);
  assert.equal(c.AgroPerf.getStats().tier,1);
  const stalled=fixture(weak,{q:"high",fps:60,fov:90,battery:false});const starting=stalled.renderer.ratio;
  for(let i=0;i<16;i++)stalled.frame(330);
  assert(stalled.renderer.ratio<starting,"severe repeated stalls must reduce DPR");
}
const gate=G.createFrameGate();
for(let f=0,count=0;f<120;f++){
  if(gate(f*1000/60,30))count++;
  if(f===119)assert.equal(count,60);
}
for(const q of Object.keys(G.CAPS))for(const weak of [false,true])for(const battery of [false,true])for(const dpr of [.7,1,2,3]){
  const settings={quality:q,battery,fps:60};
  const val=G.pixelRatio(settings,weak,dpr,.99);
  assert(val<=Math.min(G.policy(settings,weak).cap,dpr));
}
// Budget/resize: both native 4K and CSS 1080p at DPR 2 can reach UHD.
const ultra={quality:'ultra',fps:60,battery:false};
assert.equal(G.pixelRatio(ultra,false,1,1,3840,2160),1);
assert.equal(G.pixelRatio(ultra,false,2,1,1920,1080),2);
assert(G.pixelRatio(ultra,false,2,1,3840,2160)<=1);
for (const quality of Object.keys(G.CAPS))for(const weak of [true,false])for(const battery of [true,false]){
  const r=G.pixelRatio({quality,battery,fps:60},weak,3,1,3840,2160);
  const budget=Math.min(G.PIXELS[quality],weak?1600000:Infinity,battery?1200000:Infinity);
  assert(Math.floor(3840*r)*Math.floor(2160*r)<=budget);
}
const uhd=fixture(false,{q:'ultra',fps:60,battery:false});
uhd.c.innerWidth=1920;uhd.c.innerHeight=1080;uhd.c.devicePixelRatio=2;
const allocations=uhd.changes();uhd.c.resize3d();
assert.equal(uhd.changes(),allocations);
uhd.frame(34);assert.deepEqual(uhd.renderer.buffer,[3840,2160]);assert.equal(uhd.changes(),allocations+1);
uhd.c.resize3d();uhd.frame(34);assert.equal(uhd.changes(),allocations+1);
uhd.c.AgroPerf.recoverContext();assert.equal(uhd.changes(),allocations+1,'restored context must wait for a draw');
uhd.c.AgroPerf.prepareDraw(); // raw WebGL fallback also flushes the staged viewport.
assert.equal(uhd.changes(),allocations+2);
uhd.frame(34);assert.equal(uhd.changes(),allocations+2);
uhd.c.AgroPerf.resetAdaptiveQuality();uhd.frame(34);
for(let i=0;i<200;i++)uhd.frame(42);
assert(uhd.renderer.buffer[0]<3840,'adaptive downscaling under simulated frame delays');
const gate60=G.createFrameGate();let frames60=0;
for(let i=0;i<1440;i++)if(gate60(i*1000/144,60))frames60++;
assert(frames60>=598&&frames60<=601);
console.log('4K policy: native 3840x2160 at DPR1 and 1920x1080 at DPR2; pixel budgets, single allocation, adaptive recovery and 60 FPS scheduler on simulated 144 Hz.');
console.log('GRAPHICS REGRESSION OK: actual settings/perf/mobile/resize scripts in VM, desktop/mobile resize, orientation, FOV, shadows, battery DPR, adaptive scale, no double allocation, frame scheduler.');

const hudFixture=fixture(false,{q:'high',fps:60,battery:false},'?perf=1');
hudFixture.renderer.getContext=()=>({drawingBufferWidth:704,drawingBufferHeight:516});
hudFixture.frame(16);
for(let i=0;i<125;i++)hudFixture.frame(i%20===0?64:16);
const hudStats=hudFixture.c.AgroPerf.getStats();
assert.deepEqual(Array.from(hudStats.drawingBuffer),[704,516]);
assert.equal(hudStats.frameTiming.samples,120);
assert.equal(hudStats.frameTiming.p95Ms,16);
assert.equal(hudStats.frameTiming.longFrames,6);
assert(hudFixture.document.body.children.find(el=>el.id==='agroPerfHud').textContent.includes('704×516'));
hudFixture.document.listeners.visibilitychange();
assert.equal(hudFixture.c.AgroPerf.getStats().frameTiming.samples,0);
const noHud=fixture(false,{q:'high',fps:60,battery:false});
for(let i=0;i<130;i++)noHud.frame(16);
assert.equal(noHud.c.AgroPerf.getStats().frameTiming.samples,0);
console.log('PERFORMANCE HUD OK: actual WebGL buffer, rolling P95, long-frame count and reset on foreground.');
