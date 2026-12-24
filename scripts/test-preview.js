'use strict';
// Deterministic Node VM integration test. Actual Three.js scene/GLB loader,
// mocked DOM and WebGL rendering. Optional native Canvas decodes real images;
// this is not a browser, GPU benchmark, or physical-phone test.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const {resolveObjectURL}=require('node:buffer');
const T0=require('../public/three.min.js');
const C=require('../public/agro-catalog');
const Canvas=process.env.AGRO_CANVAS_MODULE?require(process.env.AGRO_CANVAS_MODULE):null;
const maxAtlas=Number(process.env.AGRO_TEST_ATLAS_SIZE)||Infinity;
const chars=['red','vega','walter','jesse','gus','saul'];
const root=path.resolve(__dirname,'..');
const baselineArg=process.argv.indexOf('--baseline');
const baselineRoot=baselineArg>=0?path.resolve(process.argv[baselineArg+1]):null;
function fixture(project,weak,legacy=false){
 let now=0,nextId=0,lastActor=null,creates=0,disposals=0,draws=0,reads=0,bytes=0,contexts=0,losses=0,mainDraws=0;
 const timers=new Map(),nodes=new Map(),warnings=[];
 class Node {
  constructor(id=''){this.id=id;this.style={};this.dataset={};this.listeners={};this.children=[];this._width=256;this._height=300;this.textContent='';}
  get width(){return this._width;} set width(v){this._width=v;if(this.native)this.native.width=v;}
  get height(){return this._height;} set height(v){this._height=v;if(this.native)this.native.height=v;}
  setAttribute(){}
  addEventListener(k,fn){(this.listeners[k]||=[]).push(fn);}
  fire(k,e={}){for(const fn of this.listeners[k]||[])fn(e);}
  setPointerCapture(){}
  getClientRects(){return this.style.display==='none'?[]:[{}];}
  getBoundingClientRect(){return {width:weak?140:200,height:weak?164:235};}
  replaceChildren(...children){for(const n of this.children)n.parent=null;for(const child of children){child.remove();child.parent=this;}this.children=children;}
  remove(){if(this.parent){this.parent.children=this.parent.children.filter(n=>n!==this);this.parent=null;}}
  getContext(){
   if(Canvas){this.native||=Canvas.createCanvas(this.width,this.height);return this.native.getContext('2d');}
   const mk=(w,h)=>({data:new Uint8ClampedArray(w*h*4),width:w,height:h});
   return {drawImage(){},createImageData:mk,getImageData(x,y,w,h){
    if(this.owner._pixels)return {data:this.owner._pixels};
    const img=mk(w,h);for(let i=0;i<img.data.length;i+=4){img.data[i]=72;img.data[i+1]=58;img.data[i+2]=72;img.data[i+3]=255;}return img;
   },putImageData(img){this.owner._pixels=new Uint8ClampedArray(img.data)},owner:this};
  }
 }
 for(const name of ['heroPreview','garagePreview','heroPreviewName','garagePreviewName','mainOverlay','homeView','garageView','skinPrevious','skinNext','skinGrid','charGrid'])nodes.set(name,new Node(name));
 nodes.get('homeView').style.display='block';nodes.get('garageView').style.display='none';
 const document=new Node();document.readyState='complete';document.hidden=false;
 document.getElementById=id=>nodes.get(id)||null;document.createElement=()=>new Node();
 function capture(stage){
  draws++;lastActor=null;
  stage.traverse(o=>{if(!lastActor&&o.userData.glb)lastActor=o;});
 }
 class PreviewRenderer{
  constructor({canvas}){contexts++;this.domElement=canvas;this.shadowMap={enabled:false};}
  setPixelRatio(){}setClearColor(){}setSize(w,h){this.domElement.width=w;this.domElement.height=h;}
  render(stage){capture(stage);}
  dispose(){}forceContextLoss(){losses++;}
 }
 const main={
  shadowMap:{enabled:true,needsUpdate:false},capabilities:{getMaxAnisotropy:()=>8},
  getRenderTarget(){return null},setRenderTarget(){},
  readRenderTargetPixels(_target,x,y,w,h,data){reads++;bytes+=data.byteLength;data.fill(255);},
  render(){mainDraws++;}
 };
 const T={...T0,WebGLRenderer:PreviewRenderer,TextureLoader:class{
  load(url,done,_progress,error){
   if(!Canvas){done(new T0.Texture({width:8,height:8}));return;}
   resolveObjectURL(url).arrayBuffer().then(b=>Canvas.loadImage(Buffer.from(b))).then(image=>{
    if(Math.max(image.width,image.height)>maxAtlas){
      const factor=maxAtlas/Math.max(image.width,image.height);
      const resized=Canvas.createCanvas(Math.max(1,Math.round(image.width*factor)),Math.max(1,Math.round(image.height*factor)));
      resized.getContext('2d').drawImage(image,0,0,resized.width,resized.height);
      image=resized;
    }
    done(new T0.Texture(image));
   },error).catch(error);
  }
 }};
 const events=new Node(),wallet={skin:'classic',coins:250,owned:['classic']};
 const cx=vm.createContext({
  THREE:T,document,Math,console:{...console,info(){},warn(...v){warnings.push(v.join(' '))},error(...v){warnings.push(v.join(' '))}},
  URL,Blob,ArrayBuffer,DataView,TextDecoder,Uint8Array,Uint16Array,Uint32Array,Float32Array,Uint8ClampedArray,
  __agroRenderer:main,__agroNativeRender:capture,__agroLowPowerDevice:weak,devicePixelRatio:2,
  performance:{now:()=>now},profile:{character:'walter'},garageCharacter:'walter',garageCandidate:'classic',
  AgroCatalog:C,characters:chars.map(id=>({id,name:id})),walletView:()=>wallet,
  setTimeout(fn,delay=0){const id=++nextId;timers.set(id,{at:now+Math.max(0,delay),fn});return id;},
  clearTimeout:id=>timers.delete(id),
  MutationObserver:class{observe(){}},ResizeObserver:class{observe(){}},
  addEventListener:events.addEventListener.bind(events),
  fetch:async url=>{
   const b=fs.readFileSync(path.join(project,'public',decodeURIComponent(url.split('?')[0]).replace(/^\//,'')));
   return {ok:true,arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)};
  }
 });
 cx.window=cx;
 const run=f=>vm.runInContext(fs.readFileSync(path.join(project,'public',f),'utf8'),cx,{filename:f});
 run('agro-assets.js');
 for(const f of ['agro-gus.js','agro-saul.js','agro-human-models.js','agro-native-rig.js'])run(f);
 function ready(char){return !!(char==='gus'?cx.AGRO_GUS_CHARACTER.ready:char==='saul'?cx.AGRO_SAUL_CHARACTER.ready:cx.AGRO_HUMAN_MODELS[char].ready)}
 function create({character,skin}){
  creates++;
  if(!ready(character)){const a=new T.Group();a.add(new T.Mesh(new T.BoxGeometry(1,2,1),new T.MeshBasicMaterial()));return a;}
  const api=character==='gus'?cx.AGRO_GUS_CHARACTER:character==='saul'?cx.AGRO_SAUL_CHARACTER:cx.AGRO_HUMAN_MODELS[character];
  return api.create(skin);
 }
 cx.characterModelReady=ready;cx.createCharacter=create;
 const realDispose=cx.AGRO_ASSETS.disposeActor;
 cx.AGRO_ASSETS.disposeActor=actor=>{disposals++;realDispose(actor)};
 function advance(ms){
  const end=now+ms;let n=0;
  while(true){
   const due=[...timers].filter(([,a])=>a.at<=end+1e-7).sort((a,b)=>a[1].at-b[1].at)[0];
   if(!due)break;
   assert(++n<5000,'timer loop');
   timers.delete(due[0]);now=due[1].at;due[1].fn();
  }
  now=end;
 }
 function open(){nodes.get('homeView').style.display='none';nodes.get('garageView').style.display='block';nodes.get('mainOverlay').style.display='flex';cx.AGRO_PREVIEW.refresh();advance(350);}
 function select(character,skin){cx.garageCharacter=character;cx.garageCandidate=skin;cx.AGRO_PREVIEW.refresh();advance(350);return lastActor;}
 function signature(actor){
  assert(actor?.userData.glb,'real GLB required');
  const out=[];
  actor.traverse(o=>{
   if(!o.isMesh||o.parent?.parent?.name==='Gus visible cards')return;
   const m=o.material,g=o.geometry,im=m.map?.image;
   let mapHash='';
   if(im instanceof Node){
    const data=im.getContext('2d').getImageData(0,0,im.width,im.height).data;
    mapHash=crypto.createHash('sha256').update(data).digest('hex');
   }
   out.push([o.name,g.attributes.position.count,g.index?.count||0,m.name,m.color?.getHex(),im?.width||0,im?.height||0,mapHash]);
  });
  return JSON.stringify(out);
 }
 function counters(){return {draws,reads,bytes,creates,disposals,contexts,losses,mainDraws};}
 async function load(){
  // Prewarm every model for the exhaustive 72-look comparison, not a startup test.
  for(const m of [cx.AGRO_GUS_CHARACTER,cx.AGRO_SAUL_CHARACTER,...Object.values(cx.AGRO_HUMAN_MODELS)])m.load?.();
  for(let i=0;i<1000&&!chars.every(ready);i++)await new Promise(r=>setTimeout(r,5));
  assert(chars.every(ready),warnings.join('\n'));
  run('agro-preview.js');advance(350);open();
 }
 return {cx,nodes,document,events,load,select,advance,open,counters,signature,create,ready,warnings,wallet,
  actor:()=>lastActor,stats:()=>cx.AGRO_PREVIEW.getStats?.()};
}
async function allLooks(f){
 const result={};
 for(const c of chars)for(const item of C.items){
  const a=f.select(c,item.id);
  result[c+'|'+item.id]=f.signature(a);
  assert.equal(f.wallet.coins,250);
  assert.equal(f.wallet.skin,'classic');
 }
 return result;
}
async function rotation(f,legacy){
 f.select('jesse','royal');
 const before=f.counters();
 for(let i=0;i<60;i++){f.cx.AGRO_PREVIEW.rotate(.071+i*.0001);f.advance(350);}
 const after=f.counters(),delta=Object.fromEntries(Object.keys(after).map(k=>[k,after[k]-before[k]]));
 if(legacy){assert.equal(delta.reads,60);assert.equal(delta.creates,60);}
 else{assert.equal(delta.reads,0);assert.equal(delta.creates,0);assert.equal(delta.mainDraws,0);}
 return delta;
}
(async()=>{
 const desktop=fixture(root,false);await desktop.load();
 const actual=await allLooks(desktop);
 assert.equal(Object.keys(actual).length,72);
 assert(desktop.stats().cacheSize<=8);
 const first=desktop.counters();desktop.select('saul','obsidian');desktop.select('saul','royal');
 assert.equal(desktop.counters().creates,first.creates,'recent actors must be reused');
 const rotationNew=await rotation(desktop,false);
 const p=desktop.nodes.get('garagePreview'),before=desktop.counters(),angle=desktop.stats().angle;
 p.fire('pointerdown',{button:0,pointerId:1,clientX:10});
 for(let i=0;i<80;i++)p.fire('pointermove',{pointerId:1,clientX:10+i});
 desktop.advance(40);
 assert(Math.abs(desktop.stats().angle-angle)>.1,'drag must rotate before pointerup');
 assert(desktop.counters().draws-before.draws<=3,'pointer burst must be coalesced');
 p.fire('pointerup',{pointerId:1});desktop.advance(300);
 assert.equal(desktop.counters().creates,before.creates);
 assert.equal(desktop.counters().reads,0);
 const still=desktop.counters();desktop.cx.AGRO_PREVIEW.refresh();desktop.advance(500);
 assert.equal(desktop.counters().draws,still.draws,'idle previews do not redraw');
 // Context restoration and cleanup: only the preview context is released.
 const surface=p.children[0];surface.fire('webglcontextlost',{preventDefault(){}});
 assert.equal(p.dataset.previewStatus,'unavailable');
 surface.fire('webglcontextrestored');desktop.advance(100);
 assert.equal(p.dataset.previewStatus,'ready');
 desktop.nodes.get('mainOverlay').style.display='none';desktop.cx.AGRO_PREVIEW.refresh();desktop.advance(3000);
 assert.equal(desktop.stats().cacheSize,0);assert.equal(desktop.stats().context,false);
 assert.equal(desktop.counters().losses,1);assert.equal(desktop.counters().mainDraws,0);
 desktop.open();assert.equal(desktop.stats().context,true);assert.equal(desktop.counters().contexts,2);
 // Compare all derived skin buffers, verify they are shared without sharing bones.
 for(const c of chars){
  const a=desktop.create({character:c,skin:'classic'}),b=desktop.create({character:c,skin:'royal'});
  const x=desktop.cx.AGRO_NATIVE_RIG.attach(a,c),y=desktop.cx.AGRO_NATIVE_RIG.attach(b,c);
  assert(x&&y&&x.meshes.length===y.meshes.length);
  assert.notEqual(x.skeleton,y.skeleton);
  if(c==='red'||c==='vega'){
    const animation=desktop.cx.AGRO_NATIVE_RIG;
    const blinks=[],gaze=[],speech=[],breaths=[];
    for(let frame=0;frame<260;frame++){
      animation.pose(x,frame*17,'turn',.5,.5,'',true);
      blinks.push(x.eyes.scale.y);
      gaze.push(x.pupils.position.x);
      speech.push(x.jaw.position.y);
      breaths.push(x.arms[0].shoulder.position.y);
    }
    for(const values of [blinks,gaze,speech,breaths]){
      assert(values.every(Number.isFinite));
      assert(Math.max(...values)-Math.min(...values)>.002,c+' motion');
    }
    assert(Math.min(...blinks)<.16);
    assert.notEqual(x.phase,y.phase);
    assert.equal(y.eyes.scale.y,1);
    for(const [prefix,bone] of [['Eyes_',10],['Pupils_',11],['Jaw_',12]]){
      const part=x.meshes.find(o=>o.name.startsWith(prefix));
      assert(part);
      assert.equal(part.geometry.attributes.skinIndex.getX(0),bone);
    }
  }
  for(let i=0;i<x.meshes.length;i++){
   const g=x.meshes[i].geometry,w=g.attributes.skinWeight;
   assert.equal(g,y.meshes[i].geometry,'identical derived GLB skinning buffers must be reused');
   for(let j=0;j<w.count;j++)assert(Math.abs(w.getX(j)+w.getY(j)+w.getZ(j)+w.getW(j)-1)<1e-5);
  }
  desktop.cx.AGRO_ASSETS.disposeActor(a);desktop.cx.AGRO_ASSETS.disposeActor(b);
 }
 const mobile=fixture(root,true);await mobile.load();
 const mobileLooks=await allLooks(mobile);
 assert.deepEqual(mobileLooks,actual,'mobile retains the exact same base geometry and texture variants');
 assert(mobile.stats().cacheSize<=4);assert.equal(mobile.counters().reads,0);
 assert.equal(mobile.counters().mainDraws,0);
 const report={imageDecode:Canvas?(Number.isFinite(maxAtlas)?'real decoded PNG/JPEG resized to max '+maxAtlas+'px for test; WebGL mocked':'real embedded PNG/JPEG via native Canvas; WebGL mocked'):'mock 8x8 texture image; WebGL mocked',looks:72,desktop:desktop.counters(),mobile:mobile.counters(),rotationNew,assetCache:desktop.cx.AGRO_ASSETS.getStats()};
 if(baselineRoot){
  const old=fixture(baselineRoot,false,true);await old.load();
  const original=await allLooks(old);
  assert.deepEqual(actual,original,'all 72 base/variant material colors, texture bytes and mesh counts must match original');
  report.rotationOld=await rotation(old,true);
  report.baselineLooksEqual=true;
 }
 assert(!desktop.warnings.length,desktop.warnings.join('\n'));assert(!mobile.warnings.length,mobile.warnings.join('\n'));
 console.log('PREVIEW TESTS OK: 6 GLBs × 12 skins, bounded cache, no readback, coalesced drag, texture/geometry invariants, cleanup and restore.');
 console.log(JSON.stringify(report,null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
