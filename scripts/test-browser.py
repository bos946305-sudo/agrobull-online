from playwright.sync_api import sync_playwright
import argparse, json, os, threading
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
parser=argparse.ArgumentParser(description='Run the real client on Chromium with deterministic fake Socket.IO messages.')
parser.add_argument('--browser',default=os.environ.get('CHROMIUM_PATH'),help='Path to Chromium, optional with installed Playwright browser')
parser.add_argument('--screenshots',type=Path,help='Optional folder for visual inspection')
parser.add_argument('--full-preview',action='store_true',help='Test all 72 real GLB/skin combinations and rotation on the actual browser')
args=parser.parse_args()
public=Path(__file__).resolve().parents[1]/'public'
stub=b"""
window.__events={};window.__emitted=[];
window.io=function(){return {id:'sock1',connected:true,on(name,fn){(__events[name]||=[]).push(fn);return this},emit(name,...args){__emitted.push([name,args]);if(name==='ping2'&&typeof args.at(-1)==='function')args.at(-1)();return this},io:{on(){}}}}
window.__fire=function(name,data){for(const f of (__events[name]||[]))f(data)}
"""
class Handler(SimpleHTTPRequestHandler):
 def do_GET(self):
  if self.path.startswith('/socket.io/socket.io.js'):
   self.send_response(200);self.send_header('Content-Type','application/javascript');self.end_headers();self.wfile.write(stub)
  else: super().do_GET()
 def log_message(self,*a): pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(public)))
threading.Thread(target=server.serve_forever,daemon=True).start()
if args.screenshots: args.screenshots.mkdir(parents=True,exist_ok=True)
url='http://127.0.0.1:'+str(server.server_port)+'/?perf=1'

with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=args.browser,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--in-process-gpu','--no-zygote'])
 for mobile in (False,True):
  ctx=browser.new_context(viewport={'width':390 if mobile else 960,'height':844 if mobile else 720},device_scale_factor=2,has_touch=mobile,is_mobile=mobile)
  page=ctx.new_page();print('starting',mobile,flush=True)
  errs=[]; logs=[]
  page.on('pageerror',lambda e: errs.append(str(e)))
  page.on('console',lambda m:logs.append(m.type+': '+m.text) if m.type in ('warning','error') else None)
  page.route('https://**/*',lambda route:route.abort())
  page.add_init_script("window.__agroTestReadbacks=0;for(const Context of [window.WebGLRenderingContext,window.WebGL2RenderingContext]){if(!Context)continue;const d=Object.getOwnPropertyDescriptor(Context.prototype,'readPixels');if(d&&typeof d.value==='function'){const read=d.value;Object.defineProperty(Context.prototype,'readPixels',{...d,value:function(...args){window.__agroTestReadbacks++;return read.apply(this,args)}})}};window.requestAnimationFrame=(f)=>{(window.__rafQueue||=[]).push(f);return window.__rafQueue.length};localStorage.setItem('agro_settings_v1',JSON.stringify({q:'low',fps:60,fov:90,battery:true}));localStorage.setItem('agro_account_prompted_v1','1')")
  page.goto(url,wait_until='domcontentloaded',timeout=90000)
  print('loaded',mobile, 'errors',errs,'console',logs[-10:],flush=True);page.evaluate("Object.values(AGRO_HUMAN_MODELS).forEach(m=>m.load?.());AGRO_GUS_CHARACTER.load?.();AGRO_SAUL_CHARACTER.load?.()");page.wait_for_function("window.AgroPerf && window.AGRO_GUS_CHARACTER?.ready && window.AGRO_SAUL_CHARACTER?.ready && window.AGRO_HUMAN_MODELS?.red.ready && window.AGRO_HUMAN_MODELS?.vega.ready && window.AGRO_HUMAN_MODELS?.walter.ready && window.AGRO_HUMAN_MODELS?.jesse.ready",timeout=90000,polling=100)
  print('assets ready',mobile,flush=True);page.wait_for_timeout(300)
  page.wait_for_function("document.getElementById('heroPreview').dataset.previewStatus==='ready' && document.getElementById('heroPreview').dataset.previewKey.endsWith('|1')",timeout=30000,polling=100)
  assert page.evaluate("document.getElementById('heroPreview').firstElementChild instanceof HTMLCanvasElement && AGRO_PREVIEW.getStats().renders>0")
  if args.screenshots: page.screenshot(path=str(args.screenshots/('home_mobile.png' if mobile else 'home_desktop.png')))
  # Fitting room actually renders an unowned skin, including a different selected model.
  page.evaluate("document.getElementById('garageBtn').click();document.getElementById('garageCharacter').value='jesse';document.getElementById('garageCharacter').dispatchEvent(new Event('change'));document.querySelector('[data-skin=obsidian]').click()")
  page.wait_for_function("document.getElementById('garagePreview').dataset.previewKey==='jesse|obsidian|1'",timeout=30000,polling=100)
  assert page.evaluate("document.getElementById('garagePreview').dataset.previewStatus==='ready' && walletView().skin==='classic' && walletView().coins===250 && document.getElementById('skinConfirm').disabled")
  before_preview=page.evaluate("AGRO_PREVIEW.getStats()")
  before_reads=page.evaluate('window.__agroTestReadbacks')
  before_pixels=page.screenshot(clip=page.locator('#garagePreview').bounding_box())
  page.evaluate("AGRO_PREVIEW.rotate(.78)")
  page.wait_for_function("Math.abs(AGRO_PREVIEW.getStats().desired-AGRO_PREVIEW.getStats().angle)<.009",polling=80)
  after_preview=page.evaluate("AGRO_PREVIEW.getStats()")
  assert after_preview['created']==before_preview['created'] and after_preview['renders']>before_preview['renders']
  assert before_pixels!=page.screenshot(clip=page.locator('#garagePreview').bounding_box()),'portrait visibly rotates'
  if args.full_preview:
   for char in ['red','vega','walter','jesse','gus','saul']:
    page.evaluate("(c)=>{const e=document.getElementById('garageCharacter');e.value=c;e.dispatchEvent(new Event('change'))}",char)
    for skin in page.evaluate("AgroCatalog.items.map(x=>x.id)"):
     page.evaluate("(s)=>document.querySelector('[data-skin='+s+']').click()",skin)
     page.wait_for_function("(key)=>document.getElementById('garagePreview').dataset.previewKey===key && document.getElementById('garagePreview').dataset.previewStatus==='ready'",arg=char+'|'+skin+'|1',timeout=30000,polling=80)
     assert page.evaluate("walletView().skin==='classic' && walletView().coins===250")
   print('72 GLB/skin combinations rendered in browser',flush=True)
  assert page.evaluate("AGRO_PREVIEW.getStats().cacheSize<=AGRO_PREVIEW.getStats().cacheLimit")
  assert page.evaluate('window.__agroTestReadbacks')==before_reads,'no synchronous WebGL readbacks during rotation or wardrobe selection'
  if args.screenshots: page.screenshot(path=str(args.screenshots/('garage_mobile.png' if mobile else 'garage_desktop.png')))
  page.evaluate("document.getElementById('garageBack').click()")
  stats=lambda:page.evaluate("({fov:camera.fov,shadows:renderer.shadowMap.enabled,dpr:renderer.getPixelRatio(),aspect:camera.aspect,stats:AgroPerf.getStats(),error:window.__agroLastFrameError?.message,renderError:window.__agroRenderError?.message})")
  before=stats();print("initial",before,flush=True); assert before['fov']==90 and not before['shadows'] and before['dpr']<=.82,before
  page.set_viewport_size({'width':844 if mobile else 1050,'height':390 if mobile else 760})
  page.wait_for_timeout(550)
  after=stats();print("resized",after,flush=True);assert after['fov']==90 and not after['shadows'] and after['dpr']<=.82,after
  page.evaluate("AgroSettings.setFov(81)")
  page.wait_for_timeout(200)
  assert stats()['fov']==81
  page.evaluate("""()=>{let e=document.getElementById('sB');e.checked=false;e.dispatchEvent(new Event('input',{bubbles:true}));let q=document.getElementById('sQ');q.value='high';q.dispatchEvent(new Event('input',{bubbles:true}));}""")
  high=stats();print("high",high,flush=True);assert high['shadows']==(not mobile),high
  assert high['dpr']<= (1.08 if mobile else 1.38),high
  if not mobile:
   page.set_viewport_size({'width':1920,'height':1080})
   page.evaluate("(()=>{const q=document.getElementById('sQ');q.value='ultra';q.dispatchEvent(new Event('input',{bubbles:true}));resize3d()})()")
   assert page.evaluate("renderer.getDrawingBufferSize(new THREE.Vector2()).toArray().join('x')==='3840x2160'")
   page.set_viewport_size({'width':1050,'height':760})
   page.evaluate("(()=>{const q=document.getElementById('sQ');q.value='high';q.dispatchEvent(new Event('input',{bubbles:true}));resize3d()})()")

  # Four real character models plus GLB skin variants.
  result=page.evaluate("""()=>{
      const players=['walter','jesse','gus','saul'].map((character,i)=>({id:'p'+i,name:character,character,skin:['ivory','emerald','lawyer','royal'][i],alive:true,handCount:3,rides:0,fallAt:3,hand:[]}));
      selfId='unseated';syncCharacters(players);
      const models=[...actorModels.values()].map(r=>({character:r.player.character,glb:!!r.group.userData.glb,meshes:0,skin:r.player.skin,rig:!!r.group.userData.agroAnimRig,native:!!r.group.userData.nativePose, height:new THREE.Box3().setFromObject(r.group).getSize(new THREE.Vector3()).y}));
      [...actorModels.values()].forEach((r,i)=>r.group.traverse(o=>{if(o.isMesh)models[i].meshes++}));
      gameState={players,phase:'playing',currentId:'p0',gameId:'smoke',round:1};hideOverlay();return models;
  }""")
  print('models',result,flush=True);assert len(result)==4 and all(m['rig'] and m['meshes']>0 and m['height']>0.5 for m in result),result
  assert all(m['glb'] and m['native'] for m in result),result
  assert page.evaluate("[...actorModels.values()].every(r=>r.group.userData.nativePose.meshes.every(m=>m.isSkinnedMesh&&m.material.skinning&&m.geometry.attributes.skinWeight.count===m.geometry.attributes.position.count))")
  assert page.evaluate("actorModels.get('p0').group.userData.nativePose.seated && !actorModels.get('p0').group.userData.nativePose.riding")
  # Exercise rodeo transforms, restore and stable GLB height/skin on resync.
  page.evaluate("selfId='p0';startRodeoVisual({playerId:'p0',out:true});lastAnimationFrameAt=0;animate3d()")
  assert page.evaluate("actorModels.get('p0').group.visible && actorModels.get('p0').group.userData.nativePose.riding && camera.position.distanceTo(bullRig.root.position)>4 && camera.fov===81")
  assert page.evaluate('''()=>{
    const r=actorModels.get('p0'),g=r.group,scale=g.scale.y;
    for(const t of [0,.4,1.52,2.3]){
      bullRig.body.rotation.x=.14*Math.sin(t);bullRig.body.rotation.z=.21*Math.cos(t);followSaddle(r,t);
      const seat=new THREE.Vector3(0,.78,0);g.localToWorld(seat);bullRig.body.worldToLocal(seat);
      if(Math.abs(seat.x+.13)>.002||Math.abs(seat.z)>.002||Math.abs(seat.y-2.39)>.027||g.scale.y!==scale)throw new Error(JSON.stringify([t,seat,g.scale.y,scale]));
    }
    return true;
  }'''),'pelvis stays on saddle at different bull tilts'
  if args.screenshots: page.screenshot(path=str(args.screenshots/('rodeo_mobile.png' if mobile else 'rodeo_desktop.png')))
  page.evaluate("restoreRider(actorModels.get('p0'));rodeomotion=null")
  assert page.evaluate("actorModels.get('p0').group.userData.nativePose.seated && !actorModels.get('p0').group.userData.nativePose.riding")

  # Verify original GLB geometry now uses normalized GPU skeletal weights.
  page.evaluate("selfId='p0';syncCharacters(gameState.players)")
  assert page.evaluate("!actorModels.get('p0').group.visible")
  assert page.evaluate("['walter','jesse'].every(c=>{let a=createCharacter({character:c,skin:'classic'}),b=createCharacter({character:c,skin:'royal'}),x=a.getObjectByName('Head').children[0],y=b.getObjectByName('Head').children[0];let same=x.material===y.material,changed=a.getObjectByName('AgroCloth main').children[0].material.color.getHex()!==b.getObjectByName('AgroCloth main').children[0].material.color.getHex();AGRO_ASSETS.disposeActor(a);AGRO_ASSETS.disposeActor(b);return same&&changed})")
  assert page.evaluate("Array.from(actorModels.values()).every(r=>r.group.userData.nativePose.meshes.every(m=>{let w=m.geometry.attributes.skinWeight;for(let i=0;i<w.count;i++)if(Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)>1e-5)return false;return true;}))")
  assert page.evaluate("Array.from(actorModels.values()).every(r=>{let rig=r.group.userData.nativePose,b=rig.arms[0].shoulder.rotation.x;AGRO_NATIVE_RIG.pose(rig,500,'cheer',.5);return Number.isFinite(rig.arms[0].shoulder.rotation.x)&&Math.abs(b-rig.arms[0].shoulder.rotation.x)>.1;})")
  page.evaluate('lastAnimationFrameAt=0;animate3d()');print('rendered',flush=True);page.wait_for_timeout(200)
  info=page.evaluate("({calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,frame:renderer.info.render.frame})")
  print('info',info,flush=True)
  if args.screenshots: page.screenshot(path=str(args.screenshots/('game_mobile.png' if mobile else 'game_desktop.png')))
  # Portrait and landscape HUD geometry, real client markup.
  page.evaluate("document.body.classList.add('agro-game-active');gameState.players[0].hand=[{id:'a',icon:'🌽',name:'Кукуруза'},{id:'b',icon:'🐂',name:'Бык'},{id:'c',icon:'🥕',name:'Морковь'}];renderGameState(gameState);__fire('turnTimer',{id:'p0',deadline:Date.now()+17000});")
  if mobile:
   for width,height in [(390,844),(360,780),(844,390)]:
    page.set_viewport_size({'width':width,'height':height});page.wait_for_timeout(200);page.evaluate('lastAnimationFrameAt=0;animate3d()')
    hud=page.evaluate("""()=>{const a=document.querySelector('#leftpanel').getBoundingClientRect(),b=document.querySelector('#centerinfo').getBoundingClientRect(),c=document.querySelector('#agroTurnClock').getBoundingClientRect(),d=document.querySelector('#bottom').getBoundingClientRect(),e=document.querySelector('#agroSocialToggle').getBoundingClientRect();const overlap=(x,y)=>x.left<y.right&&x.right>y.left&&x.top<y.bottom&&x.bottom>y.top;return {playersStatus:overlap(a,b),clockContained:c.top>=b.top&&c.bottom<=b.bottom,socialControls:overlap(d,e)}}""")
    print('HUD',width,height,hud,flush=True)
    if args.screenshots: page.screenshot(path=str(args.screenshots/('hud_'+str(width)+'.png')))
    assert not hud['playersStatus'] and hud['clockContained'] and not hud['socialControls'],hud
  # Camera focus and reaction targeting must not trigger two actions on one tap.
  assert page.evaluate("""()=>{const tags=document.querySelectorAll('.playerTag'),count=__emitted.filter(e=>e[0]==='emote').length;targetOrbitYaw=0;tags[1].click();const focused=Math.abs(targetOrbitYaw)>.2&&__emitted.filter(e=>e[0]==='emote').length===count;document.getElementById('emoT').click();document.querySelector('#emoRow button').click();const yaw=targetOrbitYaw;tags[2].click();const reacted=__emitted.filter(e=>e[0]==='emote').length===count+1&&targetOrbitYaw===yaw&&!AGRO_EMOTE_ARMED();document.getElementById('cameraReset').click();return focused&&reacted&&targetOrbitYaw===0}""")
  # Account wallet UI, purchase event and guest balance isolation
  wallet=page.evaluate("""()=>{const old=profile.coins;__fire('authOk',{token:'x',profile:{id:'u1',name:'Tester',wallet:{coins:500,crystals:40,owned:['classic'],skin:'classic'}}});renderGarage();const card=[...document.querySelectorAll('#skinGrid .skinCard')].find(b=>b.textContent.includes('Северная звезда'));const count=__emitted.filter(e=>e[0]==='walletAction').length;card.click();const preview=garageCandidate==='ivory'&&AgroWallet.get().crystals===40&&__emitted.filter(e=>e[0]==='walletAction').length===count;document.getElementById('skinConfirm').click();const event=__emitted.filter(e=>e[0]==='walletAction').at(-1);__fire('walletResult',{ok:true,message:'ok',wallet:{coins:500,crystals:5,owned:['classic','ivory'],skin:'ivory'}});const result={preview,event,wallet:AgroWallet.get(),old,guest:profile.coins};__fire('authOut',{});result.reset=AgroWallet.get()===null;return result}""")
  assert wallet['preview'] and wallet['wallet']['crystals']==5 and wallet['guest']==wallet['old'] and wallet['reset'] and wallet['event'][1][0]=={'action':'buy','skin':'ivory'},wallet
  print(json.dumps({'mobile':mobile,'initial':before,'after_resize':after,'high':high,'models':result,'render_info':info,'wallet':wallet,'errors':errs,'console':logs[-20:]},ensure_ascii=False),flush=True)
  assert not errs,errs
  assert not stats().get('error') and not stats().get('renderError'),stats()
  ctx.close()
 browser.close()
