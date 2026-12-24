"""Guest-start timing, baseline only. Isolated local server / emulated network."""
import os,sys,json,time,socket,subprocess,urllib.request,statistics
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(os.getenv('QA_ROOT','../table-clean')).resolve()
with socket.socket() as s:
 s.bind(('127.0.0.1',0));port=s.getsockname()[1]
url=f'http://127.0.0.1:{port}/'
server=subprocess.Popen(['node','server.js'],cwd=root,env={**os.environ,'PORT':str(port),'DATABASE_URL':''})
def wait(p,expr):p.wait_for_function(expr,timeout=90000,polling=100)
def click(p,s):p.locator(s).evaluate('e=>e.click()')
def context(br,no3d=False):
 c=br.new_context(viewport={'width':390,'height':780},is_mobile=True,has_touch=True,device_scale_factor=1)
 c.add_init_script("""localStorage.setItem('agro_settings_v1',JSON.stringify({q:'low',fps:30,battery:true,fov:76}));""")
 if no3d:c.add_init_script("""(()=>{
 const f=HTMLCanvasElement.prototype.getContext;
 HTMLCanvasElement.prototype.getContext=function(kind,...a){return this.id==='scene'&&/webgl/.test(kind)?null:f.call(this,kind,...a)}
 })()""")
 return c
def scenario(br,mode):
 host=context(br,True).new_page()
 host.goto(url,wait_until='domcontentloaded');wait(host,'socket.connected && window.Night')
 host.fill('#playerName','QA Host');click(host,'[data-page=private]');click(host,'#createBtn');wait(host,'lobby?.players?.length===1')
 c=context(br,mode=='2d');guest=c.new_page()
 dev=c.new_cdp_session(guest);dev.send('Network.enable');dev.send('Network.emulateNetworkConditions',
  {'offline':False,'latency':100,'downloadThroughput':200*1024,'uploadThroughput':80*1024,'connectionType':'cellular3g'})
 for run in ('cold',):
  if run=='cold':dev.send('Network.clearBrowserCache')
  # Diagnostic intervention only: omit unused GLBs on the guest. This deliberately
  # cannot be shipped; it tests whether their download competes with entry.
  dev.send('Network.setBlockedURLs',{'urls':['*Gustavo_Fring*.glb*','*Saul_Goodman.glb*','*Walter.glb*','*Jesse.glb*']})
  start=time.monotonic()
  guest.goto(url+'?room='+host.evaluate('room'),wait_until='domcontentloaded')
  wait(guest,'socket.connected && window.Night')
  guest.fill('#playerName','QA Guest');
  if guest.evaluate("profile.character!=='vega'"):click(guest,'#nsNext')
  guest.press('#roomCodeInput','Enter');wait(guest,'lobby?.players?.length===2')
  admitted=guest.evaluate('performance.now()')
  click(guest,'#readyBtn');wait(host,'lobby.canStart');click(host,'#startBtn')
  # host first; send legal single card to enable guest.
  wait(host,"gameState?.phase==='playing' && gameState.currentId===selfId")
  host.evaluate("document.querySelector('#hand button').click();document.querySelector('#playBtn').click()")
  wait(guest,"gameState?.phase==='playing' && gameState.currentId===selfId && !document.querySelector('#callBtn').disabled")
  turn=guest.evaluate('performance.now()')
  ready=guest.evaluate("window.AGRO_HUMAN_MODELS?.vega.ready===true")
  wait(guest,"window.AGRO_HUMAN_MODELS?.vega.ready===true")
  model_end=guest.evaluate('performance.now()')
  # Wait for all asset requests at most 45s so the full waterfall is recorded
  wait(guest,'AGRO_HUMAN_MODELS.red.ready && AGRO_HUMAN_MODELS.vega.ready')
  vals=guest.evaluate("""()=>performance.getEntriesByType('resource').filter(r=>r.name.includes('.glb')).map(r=>({
    model:r.name.split('/').pop().split('?')[0],start:Math.round(r.startTime),end:Math.round(r.responseEnd),bytes:r.transferSize,body:r.encodedBodySize
  }))""")
  print(json.dumps(dict(mode=mode,cache=run,admitted=round(admitted),turn=round(turn),chosenReadyAtTurn=ready,selectedModelUpperBound=round(model_end),models=vals)),flush=True)
  # reset server-side room for equivalent next visit while keep browser cache.
  guest.evaluate("exitTable(true)");host.evaluate("exitTable(true)")
  wait(host,'!room');wait(guest,'!room')
 c.close();host.context.close()
try:
 for _ in range(100):
  try:
   if urllib.request.urlopen(url+'health',timeout=1).status==200:break
  except OSError:time.sleep(.1)
 with sync_playwright() as api,api.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage',
  '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--in-process-gpu','--no-zygote']) as br:
  for mode in ('3d','2d'):scenario(br,mode)
finally:
 server.terminate();server.wait(timeout=5)
