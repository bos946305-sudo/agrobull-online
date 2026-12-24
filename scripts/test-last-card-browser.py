"""Actual Socket.IO server, normal 3D host + forced 2D guest, Chromium software GL."""
import json,os,socket,subprocess,time,urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]; out=root/'docs/endgame-qa'
out.mkdir(parents=True,exist_ok=True)
def run(br,mode):
 with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
 url=f'http://127.0.0.1:{port}/'
 server=subprocess.Popen(['node','--require','./scripts/test-rodeo-deal-fixture.js','server.js'],cwd=root,env={**os.environ,'PORT':str(port),'DATABASE_URL':'','AGRO_QA_RODEO_SCENARIO':mode})
 contexts=[];errors=[]
 def wait(p,x):p.wait_for_function(x,timeout=24000,polling=100)
 def page(no3d=False,suffix=''):
  c=br.new_context(viewport={'width':360,'height':780},device_scale_factor=1,is_mobile=True,has_touch=True)
  contexts.append(c)
  c.add_init_script("localStorage.setItem('agro_settings_v1',JSON.stringify({q:'low',fov:76,battery:true,fps:30}));")
  if no3d:c.add_init_script("""const orig=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...a){return this.id==='scene'&&['webgl','webgl2','experimental-webgl'].includes(k)?null:orig.call(this,k,...a)};""")
  p=c.new_page();p.set_default_timeout(25000);p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto(url+suffix,wait_until='domcontentloaded');wait(p,"socket.connected && window.Night")
  p.evaluate("""()=>{window.qaCalls=0;window.qaReveals=[];const emit=socket.emit.bind(socket);
   socket.emit=(name,...args)=>{if(name==='callBluff')qaCalls++;return emit(name,...args)};
   socket.on('gameState',s=>{if(s.phase==='rodeo')qaReveals.push({trigger:s.reveal.trigger,rideTrigger:s.rodeo.trigger,caller:s.reveal.callerId,played:s.reveal.playedById,rider:s.rodeo.playerId,lie:s.reveal.isLie,count:s.reveal.cards.length,revenged:!!s.rodeo.revenged,message:s.message})})}""")
  return p
 def report(p):
  return p.locator('#agroBluffReveal').evaluate("""e=>{const b=e.getBoundingClientRect();return {text:e.innerText,why:e.children[2].textContent,visible:!e.hidden&&b.width>0&&b.x>=0&&b.right<=361&&b.y>=0&&b.bottom<=781}}""")
 try:
  for _ in range(100):
   try:
    if urllib.request.urlopen(url+'health',timeout=1).status==200:break
   except OSError:time.sleep(.1)
  a=page();a.fill('#playerName','Рэд');a.click('[data-page=private]');a.click('#createBtn')
  wait(a,'room && lobby?.players?.length===1')
  b=page(True,'?room='+a.evaluate('room'));b.fill('#playerName','Вега');b.click('#nsNext');b.press('#roomCodeInput','Enter')
  wait(b,'lobby?.players?.length===2');b.click('#readyBtn');wait(a,'lobby.canStart');a.click('#startBtn')
  wait(a,"gameState?.phase==='playing' && worldReady && !graphicsFailed && renderer.info.render.frame>0")
  wait(b,"gameState?.phase==='playing' && graphicsFailed && !worldReady")
  aid=a.evaluate('selfId');bid=b.evaluate('selfId')
  assert a.evaluate('gameState.currentId')==aid
  assert a.locator('#hand .playingcard').count()==1 and b.locator('#hand .playingcard').count()>0
  if mode=='last-revenge':
   b.evaluate("""()=>socket.on('gameState',function onRodeo(s){if(s.phase==='rodeo'&&!s.rodeo.revenged){socket.off('gameState',onRodeo);socket.emit('useCard',{type:'revenge'})}})""")
  a.locator('#hand .playingcard').first.click();assert a.locator('#playBtn').is_enabled();a.click('#playBtn')
  for p in (a,b):wait(p,"gameState?.phase==='rodeo' && "+("gameState.rodeo.revenged" if mode=='last-revenge' else "qaReveals.length>0"))
  reports=[report(p) for p in (a,b)]
  assert reports[0]==reports[1] and reports[0]['visible'],reports
  assert 'Автопроверка последней карты' in reports[0]['why'],reports
  truthful=mode!='last-lie'; target=bid if truthful else aid
  for p in (a,b):
   records=p.evaluate('qaReveals')
   assert p.evaluate('qaCalls')==0,records
   original=[r for r in records if not r['revenged']]
   assert len(original)==1,records
   r=original[0]
   assert (r['trigger'],r['rideTrigger'],r['caller'],r['played'],r['rider'],r['lie'],r['count'])==('last-card','last-card',bid,aid,target,not truthful,1),records
   assert r['message'].startswith('Автопроверка последней карты:'),records
   if mode=='last-revenge':
    swapped=records[-1];assert swapped['revenged'] and swapped['rider']==aid and swapped['trigger']=='last-card',records
    assert 'РЕВАНШ' in reports[0]['text'] and 'На быка: Рэд' in reports[0]['text'],reports
   else:
    assert len(records)==1,records
    assert ('На быка: Вега' if truthful else 'На быка: Рэд') in reports[0]['text'],reports
  assert not errors,errors
  a.screenshot(path=str(out/(mode+'-3d.png')),timeout=12000)
  b.screenshot(path=str(out/(mode+'-2d.png')),timeout=12000)
  print(mode,json.dumps(reports[0],ensure_ascii=False),flush=True)
 finally:
  for c in contexts:c.close()
  server.terminate();server.wait(timeout=10)

with sync_playwright() as pw, pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--in-process-gpu','--no-zygote']) as br:
 for mode in ('last-truth','last-lie','last-revenge'):run(br,mode)
print('LAST CARD PASS: honest, bluff, Revenge; two clients agree; no callBluff; one initial reveal; 3D + 2D; no uncaught errors.',flush=True)
