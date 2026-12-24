"""Cold WebGL startup failure on one guest only; real local match and challenge."""
import json,os,socket,subprocess,time,urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
root=Path(os.environ.get('QA_ROOT',Path(__file__).resolve().parents[1])).resolve()
with socket.socket() as s:
 s.bind(('127.0.0.1',0));port=s.getsockname()[1]
url=f'http://127.0.0.1:{port}/'
server=subprocess.Popen(['node','--require','./scripts/test-rodeo-deal-fixture.js','server.js'],
 cwd=root,env={**os.environ,'PORT':str(port),'DATABASE_URL':'','AGRO_QA_RODEO_SCENARIO':'bluff'})
def wait(d,cond):d.wait_for_function(cond,timeout=23000,polling=100)
def tab(browser,no3d=False):
 c=browser.new_context(viewport={'width':360,'height':780},device_scale_factor=1,is_mobile=True,has_touch=True)
 if no3d:c.add_init_script("""(()=>{
    const original=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(kind,...rest){
      return this.id==='scene'&&['webgl','webgl2','experimental-webgl'].includes(kind)?null:original.call(this,kind,...rest);
    };})()""")
 c.add_init_script("""localStorage.setItem('agro_settings_v1',JSON.stringify({q:'low',fov:76,battery:true,fps:30}));""")
 p=c.new_page();p.set_default_timeout(21000)
 p.on('pageerror',lambda e:errors.append(str(e)))
 return p
def verdict(p):
 return p.locator('#agroBluffReveal').inner_text()
def fits(d,selector):
 el=d.locator(selector);expect(el).to_be_visible()
 b=el.bounding_box()
 assert b and b['x']>=-1 and b['x']+b['width']<=361 and b['y']>=0 and b['y']+b['height']<=781,(selector,b)
errors=[]
try:
 for _ in range(100):
  try:
   if urllib.request.urlopen(url+'health',timeout=1).status==200:break
  except OSError:time.sleep(.1)
 with sync_playwright() as pw, pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),headless=True,args=[
      '--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--in-process-gpu','--no-zygote']) as br:
  a=tab(br);a.goto(url,wait_until='domcontentloaded');wait(a,'socket.connected && worldReady')
  a.fill('#playerName','Рэд');a.click('[data-page=private]');a.click('#createBtn')
  wait(a,'room && lobby?.players?.length===1')
  b=tab(br,True);b.goto(url+'?room='+a.evaluate('room'),wait_until='domcontentloaded')
  wait(b,"socket.connected && window.Night && graphicsFailed && !worldReady")
  b.fill('#playerName','Вега');b.click('#nsNext');b.press('#roomCodeInput','Enter')
  wait(b,'lobby?.players?.length===2');b.click('#readyBtn');wait(a,'lobby.canStart');a.click('#startBtn')
  wait(a,"gameState?.phase==='playing' && renderer.info.render.frame>0")
  wait(b,"gameState?.phase==='playing' && graphicsFailed && !worldReady")
  for selector in ('#cropName','#statusLine','#hand .playingcard:first-child','#agroTableFallback'):
   fits(b,selector)
  assert 'Рэд' in b.locator('#leftpanel .playerTag.active').inner_text()
  assert len(b.locator('#hand .playingcard').all())==5
  a.locator('#hand .playingcard').first.click();a.click('#playBtn')
  wait(b,"gameState?.currentId===selfId && gameState?.lastPlay?.count===1")
  for selector in ('#cropName','#statusLine','#lastCards','#callBtn','#hand .playingcard:first-child'):
   fits(b,selector)
  copy={selector:b.locator(selector).inner_text() for selector in ('#cropName','#statusLine','#lastCards','#hint')}
  assert 'Рэд' in copy['#lastCards'] and '1' in copy['#lastCards'] and 'рубашкой вверх' in copy['#lastCards'],copy
  assert b.locator('#callBtn').is_enabled() and 'Твой ход' in copy['#hint'],copy
  assert b.locator('#cropName').inner_text().upper().endswith(b.evaluate('gameState.table.name').upper()),copy
  print('BEFORE CHALLENGE',json.dumps(copy,ensure_ascii=False),flush=True)
  b.wait_for_timeout(4900)
  late=b.locator('#lastCards').evaluate("(e)=>({visibility:getComputedStyle(e).visibility,opacity:getComputedStyle(e).opacity})")
  assert b.locator('#callBtn').is_enabled() and late=={'visibility':'visible','opacity':'1'},late
  b.screenshot(path='cold-2d-decision.png',timeout=12000)
  b.click('#callBtn')
  for p in (a,b):wait(p,"gameState?.phase==='rodeo' && gameState.reveal?.isLie===true")
  fits(b,'#agroBluffReveal')
  v=[verdict(d) for d in (a,b)]
  assert v[0]==v[1] and all(word in v[1] for word in ('БЛЕФ РАСКРЫТ','На быка: Рэд','Проверка верна: Вега')),v
  print('VERDICT BOTH',v[1].replace('\n',' · '),flush=True)
  b.screenshot(path='cold-2d-verdict.png',timeout=12000)
  a.screenshot(path='normal-3d-verdict.png',timeout=12000)
  for p in (a,b):wait(p,"gameState?.phase==='playing' && gameState.round===2")
  assert a.evaluate('gameState.currentId')==b.evaluate('selfId')==b.evaluate('gameState.currentId')
  assert a.evaluate('worldReady && !graphicsFailed && renderer.info.render.frame>0')
  assert b.evaluate('!worldReady && graphicsFailed') and b.locator('#playBtn').is_disabled()
  b.locator('#hand .playingcard').first.click();assert b.locator('#playBtn').is_enabled();b.click('#playBtn')
  wait(a,"gameState?.lastPlay?.playerId!==selfId && gameState?.lastPlay?.count===1")
  assert not errors,errors
  print('PASS: same next player, cold 2D submitted real challenge and following play, no uncaught errors')
finally:
 server.terminate();server.wait(timeout=5)
