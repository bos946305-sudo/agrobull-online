"""Live local two guests; actual keyboard and pointer paths; no physical device."""
import argparse,json,os,socket,subprocess,time,urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1];out=root/'docs/hand-qa';out.mkdir(parents=True,exist_ok=True)
args=argparse.ArgumentParser();args.add_argument('--baseline',action='store_true');args=args.parse_args()
with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
url=f'http://127.0.0.1:{port}/'
server=subprocess.Popen(['node','--require','./scripts/test-rodeo-deal-fixture.js','server.js'],cwd=root,env={**os.environ,'PORT':str(port),'DATABASE_URL':'','AGRO_QA_RODEO_SCENARIO':'bluff'})
errors=[]
def wait(p,c):p.wait_for_function(c,timeout=30000,polling=100)
def page(br,no3d=False,suffix=''):
 ctx=br.new_context(viewport={'width':360,'height':780},device_scale_factor=1,is_mobile=True,has_touch=True)
 ctx.add_init_script("localStorage.setItem('agro_settings_v1',JSON.stringify({q:'low',fov:76,battery:true,fps:30}));")
 if no3d:ctx.add_init_script("""const orig=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...a){return this.id==='scene'&&['webgl','webgl2','experimental-webgl'].includes(k)?null:orig.call(this,k,...a)};""")
 p=ctx.new_page();p.set_default_timeout(21000);p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(url+suffix,wait_until='domcontentloaded');wait(p,"socket.connected && window.Night")
 return p
def focus(p):p.evaluate("document.activeElement.blur();document.body.tabIndex=-1;document.body.focus()")
def select_key(p,key):focus(p);p.keyboard.press(key)
def status(p):
 return p.evaluate("""()=>({mode:AGRO_HAND.mode(),selected:[...selected],play:!document.querySelector('#playBtn').disabled,call:!document.querySelector('#callBtn').disabled,pile:gameState.pileCount,turn:gameState.currentId===selfId,hand:gameState.players.find(x=>x.id===selfId).hand.length})""")
def bounds(p,sel):
 b=p.locator(sel).bounding_box();assert b and b['width']>0 and b['height']>0 and b['x']>=-1 and b['x']+b['width']<=361 and b['y']>=0 and b['y']+b['height']<=781,(sel,b)
try:
 for _ in range(100):
  try:
   if urllib.request.urlopen(url+'health',timeout=1).status==200:break
  except OSError:time.sleep(.1)
 with sync_playwright() as pw,pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--in-process-gpu','--no-zygote']) as br:
  a=page(br);a.fill('#playerName','Рэд');a.click('[data-page=private]');a.click('#createBtn');wait(a,'room && lobby?.players?.length===1')
  b=page(br,True,'?room='+a.evaluate('room'));b.fill('#playerName','Вега');b.click('#nsNext');b.press('#roomCodeInput','Enter');wait(b,'lobby?.players?.length===2');b.click('#readyBtn');wait(a,'lobby.canStart');a.click('#startBtn')
  wait(a,"gameState?.phase==='playing' && worldReady && renderer.info.render.frame>0");wait(b,"gameState?.phase==='playing' && graphicsFailed && !worldReady")
  for p in (a,b):p.evaluate("""()=>{window.qaPlays=0;window.qaCalls=0;const emit=socket.emit.bind(socket);socket.emit=(name,...args)=>{if(name==='playCards')qaPlays++;if(name==='callBluff')qaCalls++;return emit(name,...args)}}""")
  for p in (a,b):
   assert status(p)['mode']=='table'
  assert status(a)['turn']
  a.get_by_role('button',name='↓ Опустить карты').click();assert status(a)['mode']=='lowered'
  select_key(a,'1');hidden=status(a);print('3D lowered digit',hidden,flush=True)
  if args.baseline:
   assert hidden['selected']==[0] and hidden['play'],hidden
   select_key(a,'Enter');wait(b,'gameState?.currentId===selfId')
   assert a.evaluate('qaPlays')==1
   b.locator('#hand .playingcard').first.click();b.get_by_role('button',name='↓ Опустить карты').click()
   prior=status(b);print('2D selected before lowering',prior,flush=True)
   assert prior['play'] and prior['selected']==[0]
   b.click('#playBtn');wait(a,'gameState?.currentId===selfId')
   assert b.evaluate('qaPlays')==1
   print('REPRODUCED: invisible digit selection and Enter in 3D; invisible selected-card pointer submission in 2D',flush=True)
  else:
   assert hidden['selected']==[] and not hidden['play']
   # no programmatic click can sneak a hidden selection.
   a.locator('#hand .playingcard').first.evaluate('e=>e.click()')
   assert not status(a)['selected']
   a.get_by_role('button',name='↑ Поднять карты').click();select_key(a,'1');assert status(a)['selected']==[0] and status(a)['play']
   a.get_by_role('button',name='↓ Опустить карты').click();assert status(a)['selected']==[0] and not status(a)['play']
   for k in ('2','Escape','Enter'):select_key(a,k)
   assert status(a)['selected']==[0] and a.evaluate('qaPlays')==0
   a.locator('#playBtn').evaluate('e=>e.onclick()');assert a.evaluate('qaPlays')==0
   bounds(a,'#agroHandControls button:nth-child(2)');bounds(a,'#playBtn')
   # Real wheel path changes FOV without revealing the hand.
   fov=a.evaluate('camera.fov');a.locator('#scene').evaluate("e=>e.dispatchEvent(new WheelEvent('wheel',{deltaY:120,cancelable:true,bubbles:true}))")
   assert a.evaluate('camera.fov')!=fov and status(a)['mode']=='lowered'
   a.screenshot(path=str(out/'3d-lowered.png'))
   a.get_by_role('button',name='↑ Поднять карты').click();assert status(a)['selected']==[0] and status(a)['play']
   select_key(a,'Enter');wait(b,"gameState?.currentId===selfId")
   assert a.evaluate('qaPlays')==1
   # 2D also has keyboard via renderer-independent listener. Bluff remains available.
   select_key(b,'1');assert status(b)['selected']==[0]
   b.get_by_role('button',name='↓ Опустить карты').click();st=status(b);print('2D lowered',st,flush=True)
   assert st['call'] and st['selected']==[0] and not st['play']
   for k in ('2','Escape','Enter'):select_key(b,k)
   assert status(b)['selected']==[0] and b.evaluate('qaPlays')==0
   bounds(b,'#agroHandControls button:nth-child(2)');bounds(b,'#callBtn')
   b.screenshot(path=str(out/'2d-lowered.png'))
   # Raising restores selection; lowering again allows a bluff, without blind play.
   b.get_by_role('button',name='↑ Поднять карты').click();assert status(b)['play'] and status(b)['selected']==[0]
   b.get_by_role('button',name='↓ Опустить карты').click();select_key(b,'b');wait(a,"gameState?.phase==='rodeo'&&gameState.reveal?.isLie===true")
   assert b.evaluate('qaCalls')==1 and b.evaluate('qaPlays')==0
   assert not errors,errors
   print('PASS: guarded hidden hand, kept selection, raised to play, 2D shortcut and bluff, camera FOV, bounds, no page errors',flush=True)
finally:
 server.terminate();server.wait(timeout=10)
