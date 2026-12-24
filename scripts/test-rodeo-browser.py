"""Full local server + two Chromium viewers at 360px. No live services."""
import argparse,json,os,socket,subprocess,time,urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
p=argparse.ArgumentParser();p.add_argument('--browser',default='/tmp/chromium');opts=p.parse_args()

def run(browser,case):
 with socket.socket() as s:
  s.bind(('127.0.0.1',0));port=s.getsockname()[1]
 server=subprocess.Popen(['node','--require','./scripts/test-rodeo-deal-fixture.js','server.js'],cwd=root,
   env={**os.environ,'PORT':str(port),'DATABASE_URL':'','AGRO_QA_RODEO_SCENARIO':case})
 pages=[];errs=[];url=f'http://127.0.0.1:{port}'
 def wait(p,s):p.wait_for_function(s,timeout=22000,polling=90)
 def page(suffix=''):
  c=browser.new_context(viewport={'width':360,'height':780},device_scale_factor=1,is_mobile=True,has_touch=True)
  pages.append(c)
  c.add_init_script("""localStorage.setItem('agro_settings_v1',JSON.stringify({q:'low',fov:76,battery:true,fps:30}));""")
  d=c.new_page();d.set_default_timeout(22000);d.on('pageerror',lambda e:errs.append(str(e)))
  d.goto(url+suffix,wait_until='domcontentloaded');wait(d,'window.AGRO_CHARACTER_ANIM && socket.connected')
  return d
 def click(d,id):d.locator(id).evaluate('e=>e.click()')
 def verdict(d):
  return d.evaluate("""()=>{const s=document.querySelector('#agroBluffReveal'),r=s.getBoundingClientRect();
   return {visible:!s.hidden&&r.width>0,left:r.left,right:r.right,
   title:s.children[0].textContent,rider:s.children[1].textContent,why:s.children[2].textContent}}""")
 try:
  for _ in range(100):
   try:
    if urllib.request.urlopen(url+'/health',timeout=1).status==200:break
   except OSError:time.sleep(.1)
  a=page();a.fill('#playerName','Рэд');click(a,'[data-page=private]');click(a,'#createBtn')
  wait(a,'room && lobby?.players?.length===1')
  b=page('/?room='+a.evaluate('room'));b.fill('#playerName','Гас' if case=='save' else 'Вега')
  if case=='save':
   click(b,'#nsPrev');assert b.evaluate("profile.character==='gus'")
  else:click(b,'#nsNext')
  b.locator('#roomCodeInput').press('Enter');wait(b,'lobby?.players?.length===2')
  click(b,'#readyBtn');wait(a,'lobby.canStart');click(a,'#startBtn')
  for d in (a,b):wait(d,"gameState?.phase==='playing' && actorModels.size===2 && [...actorModels.values()].every(v=>v.group.userData.nativePose)")
  # This check is about DOM, real Socket.IO and pose routing, not GPU speed;
  # render background work would compete with the 2.5 second Revenge window.
  a.evaluate('worldReady=false');b.evaluate('worldReady=false')
  click(a,'#hand button:first-child');click(a,'#playBtn')
  wait(b,"gameState?.currentId===selfId && !document.querySelector('#callBtn').disabled")
  if case=='revenge': b.evaluate("""()=>{
   window.qaOriginal=null;
   socket.once('gameState',s=>{
    if(s.phase==='rodeo'&&!s.rodeo.revenged){
      qaOriginal=document.querySelector('#agroBluffReveal b').textContent;
      socket.emit('useCard',{type:'revenge'});
    }
   });
  }""")
  if case=='save': b.evaluate("""()=>socket.once('gameState', s=>{
   if(s.phase==='rodeo'&&s.rodeo.out)socket.emit('useAbility',{type:'revive'});
  })""")
  click(b,'#callBtn')
  extra={'bluff':'gameState.reveal.isLie===true','revenge':'gameState.rodeo.revenged===true','save':'gameState.rodeo.saved===true'}[case]
  for d in (a,b):wait(d,"gameState?.phase==='rodeo' && "+extra)
  reports=[verdict(d) for d in (a,b)]
  assert reports[0]==reports[1],reports
  v=reports[0];assert v['visible'] and 0<=v['left']<v['right']<=360,v
  if case=='revenge':
   assert 'Вега' in b.evaluate('qaOriginal')
   assert 'Рэд' in v['rider'] and 'Ошибка проверки: Вега' in v['why']
   value=b.evaluate("""()=>{
    const v=actorModels.get(selfId),act=v.animState.action, rig=v.group.userData.nativePose;
    if(!rig)return {type:act?.type,kind:act?.params?.kind,rig:false};
    const now=act.start+act.duration*.5;
    AGRO_NATIVE_RIG.pose(rig,now,'react',.5,0,'wrong');
    const dip=rig.head.rotation.x,glance=rig.head.rotation.y;
    AGRO_NATIVE_RIG.pose(rig,now+1000,'idle',1,0,'');
    return {type:act.type,kind:act.params.kind,rig:true,dip,glance,rest:rig.head.rotation.x};
   }""")
   assert value['type']=='react' and value['kind']=='wrong',value
   assert value['rig'] and value['dip']>.1 and value['glance']<-.2 and abs(value['rest'])<.03,value
   # Re-deliver the actual authoritative state. Do not replay the reaction.
   stable=b.evaluate("""()=>{const act=actorModels.get(selfId).animState.action;
    for(const cb of socket.listeners('gameState'))cb(gameState);
    return act===actorModels.get(selfId).animState.action}""")
   assert stable
   b.evaluate("""()=>{window.oldSocket=socket.id;window.resumeSeen=false;
    socket.on('joined',d=>{resumeSeen=!!d.rejoined});
    socket.io.engine.close();
   }""")
   wait(b,'socket.connected && socket.id!==oldSocket && resumeSeen && gameState?.rodeo?.revenged')
   assert verdict(b)==v
   print('VEGA POSE + REJOIN',json.dumps(value),flush=True)
  elif case=='save':assert 'Спасение: Гас' in v['rider'] and 'Ошибка проверки: Гас' in v['why']
  else:assert 'На быка: Рэд' in v['rider'] and 'Проверка верна: Вега' in v['why']
  assert not errs,errs
  print(case.upper(),json.dumps(v,ensure_ascii=False),flush=True)
 finally:
  for c in pages:c.close()
  server.terminate();server.wait(timeout=5)

with sync_playwright() as api:
 with api.chromium.launch(executable_path=opts.browser,headless=True,args=['--no-sandbox','--disable-dev-shm-usage',
   '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--in-process-gpu','--no-zygote']) as browser:
  for case in ('revenge','bluff','save'):run(browser,case)
