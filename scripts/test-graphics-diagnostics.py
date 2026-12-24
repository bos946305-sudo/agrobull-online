"""Local Chromium software WebGL QA. No physical phone, no real account, no external server."""
import json,os,socket,subprocess,time,urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
screens=root/'docs/graphics-diagnostics-qa'
with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
url=f'http://127.0.0.1:{port}/'
server=subprocess.Popen(['node','--require','./scripts/test-rodeo-deal-fixture.js','server.js'],cwd=root,
 env={**os.environ,'PORT':str(port),'DATABASE_URL':'','AGRO_QA_RODEO_SCENARIO':'bluff'})
errors=[]
def wait(p,cond):p.wait_for_function(cond,timeout=35000,polling=100)
def tab(br,blocked=False):
 c=br.new_context(viewport={'width':360,'height':780},device_scale_factor=1,is_mobile=True,has_touch=True)
 c.add_init_script("""localStorage.setItem('agro_settings_v1',JSON.stringify({q:'low',fov:76,battery:true,fps:30}));
 Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>Promise.reject(new Error('QA denied'))}});
 """)
 if blocked:c.add_init_script("""const orig=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...a){return this.id==='scene'&&['webgl','webgl2','experimental-webgl'].includes(k)?null:orig.call(this,k,...a)};""")
 p=c.new_page();p.set_default_timeout(25000);p.on('pageerror',lambda e:errors.append(str(e)));return p
def open_diag(p,entry='settings'):
 if entry=='wardrobe':p.click('#garageGraphicsDiag')
 else:
  if entry!='home' and not p.locator('#nsTools').is_visible():p.click('#moreBtn')
  p.click('#nsOptions' if entry=='home' else '#nsTools')
  p.click('#nsGraphicsDiag')
 wait(p,"document.querySelector('#nsDialog').open && !!document.querySelector('#nsGraphicsSnapshot').value")
 return p.locator('#nsGraphicsSnapshot').input_value()
def check_report(p,stage,expected,entry='settings',copy=False):
 report=open_diag(p,entry)
 assert all(a in report for a in expected),(stage,report)
 assert not any(p in report for p in ('QA_SECRET_RED','QA_SECRET_VEGA','http://','?room=','token','GPU')),report
 if copy:
  p.click('#nsGraphicsCopy');wait(p,"document.querySelector('#nsGraphicsNotice').textContent.includes('выделен')")
  assert p.locator('#nsGraphicsSnapshot').evaluate("e=>e.selectionStart===0 && e.selectionEnd===e.value.length")
 if stage in ('cold-menu','wardrobe-lost','match-lost'):p.screenshot(path=str(screens/(stage+'.png')))
 p.click('#nsClose');wait(p,"!document.querySelector('#nsDialog').open")
 print(stage,report.replace('\n',' | '),flush=True)
 return report
try:
 for _ in range(100):
  try:
   if urllib.request.urlopen(url+'health',timeout=1).status==200:break
  except OSError:time.sleep(.1)
 with sync_playwright() as pw, pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--in-process-gpu','--no-zygote']) as br:
  a=tab(br);b=tab(br,True)
  a.goto(url,wait_until='domcontentloaded');wait(a,"socket.connected && worldReady && window.Night")
  a.click('#garageBtn');wait(a,"document.querySelector('#garagePreview').dataset.previewStatus==='ready'")
  check_report(a,'wardrobe-active',['Экран: гардероб','Предпросмотр: кадр отправлен'],entry='wardrobe')
  a.evaluate("""()=>{const c=document.querySelector('#garagePreview canvas');window.qaLoss=(c.getContext('webgl2')||c.getContext('webgl')).getExtension('WEBGL_lose_context');qaLoss.loseContext()}""")
  wait(a,"AgroGraphicsDiag.snapshot().includes('Предпросмотр: контекст потерян')")
  check_report(a,'wardrobe-lost',['Предпросмотр: контекст потерян'],entry='wardrobe')
  a.evaluate('qaLoss.restoreContext()')
  wait(a,"AgroGraphicsDiag.snapshot().includes('Предпросмотр: кадр отправлен')")
  check_report(a,'wardrobe-restored',['Предпросмотр: кадр отправлен','Превью: восстановление'],entry='wardrobe')
  a.click('#garageBack')
  a.fill('#playerName','QA_SECRET_RED');a.click('[data-page=private]');a.click('#createBtn')
  wait(a,'room && lobby?.players?.length===1')
  b.goto(url+'?room='+a.evaluate('room'),wait_until='domcontentloaded')
  wait(b,"socket.connected && window.Night && graphicsFailed && !worldReady")
  check_report(b,'cold-menu',['Экран: меню','Сцена: не удалось создать','Предпросмотр: нет WebGL','Режим стола: да'],entry='home',copy=True)
  b.fill('#playerName','QA_SECRET_VEGA');b.click('#nsNext');b.press('#roomCodeInput','Enter')
  wait(b,'lobby?.players?.length===2');b.click('#readyBtn');wait(a,'lobby.canStart');a.click('#startBtn')
  wait(a,"gameState?.phase==='playing' && AgroGraphicsDiag.snapshot().includes('Сцена: кадр отправлен')")
  wait(b,"gameState?.phase==='playing' && graphicsFailed")
  check_report(b,'cold-match',['Экран: партия','Сцена: не удалось создать','Режим стола: да'])
  check_report(a,'match-active',['Экран: партия','Сцена: кадр отправлен','Предпросмотр: штатно освобождён'])
  a.evaluate("window.qaLoss=renderer.getContext().getExtension('WEBGL_lose_context');qaLoss.loseContext()")
  wait(a,"contextLost && graphicsFailed")
  check_report(a,'match-lost',['Сцена: контекст потерян','Предпросмотр: штатно освобождён','Режим стола: да'])
  a.evaluate('qaLoss.restoreContext()')
  wait(a,"!contextLost && !graphicsFailed && AgroGraphicsDiag.snapshot().includes('Сцена: кадр отправлен')")
  check_report(a,'match-restored',['Сцена: кадр отправлен','Сцена: восстановление'])
  assert a.locator('#nsDialog').evaluate('e=>!e.open')
  a.locator('#hand .playingcard').first.click();assert a.locator('#playBtn').is_enabled();a.click('#playBtn')
  wait(b,"gameState?.currentId===selfId && gameState?.lastPlay?.count===1")
  assert b.locator('#callBtn').is_enabled();b.click('#callBtn')
  for p in (a,b):wait(p,"gameState?.phase==='rodeo' && gameState.reveal?.isLie===true")
  assert not errors,errors
  print('PASS: no renderer, preview loss/recovery, intentional release, match loss/recovery, copy fallback, ordinary gameplay, no page errors',flush=True)
finally:
 server.terminate();server.wait(timeout=10)
