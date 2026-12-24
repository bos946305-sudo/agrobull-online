import os,json,socket,subprocess,time,urllib.request
from pathlib import Path
from collections import Counter
from playwright.sync_api import sync_playwright
root=Path(os.getenv('QA_ROOT',Path(__file__).resolve().parents[1])).resolve()
with socket.socket() as s:
 s.bind(('127.0.0.1',0));port=s.getsockname()[1]
url=f'http://127.0.0.1:{port}/';server=subprocess.Popen(['node','server.js'],cwd=root,env={**os.environ,'PORT':str(port),'DATABASE_URL':''})
def w(p,s):p.wait_for_function(s,timeout=30000,polling=100)
try:
 for _ in range(100):
  try:
   if urllib.request.urlopen(url+'health',timeout=1).status==200:break
  except OSError:time.sleep(.1)
 with sync_playwright() as api,api.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/tmp/chromium'),headless=True,args=[
  '--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--in-process-gpu','--no-zygote']) as br:
  c=br.new_context(viewport={'width':390,'height':780},is_mobile=True,has_touch=True)
  c.add_init_script("localStorage.setItem('agro_settings_v1',JSON.stringify({q:'low',battery:true,fps:30}));")
  d=c.new_page();req=[];errors=[]
  d.on('request',lambda r:req.append(r.url.split('/')[-1].split('?')[0]) if '.glb' in r.url else None)
  d.on('pageerror',lambda e:errors.append(str(e)))
  d.goto(url,wait_until='domcontentloaded')
  w(d,"window.Night && AGRO_HUMAN_MODELS?.red.ready && document.getElementById('heroPreview').dataset.previewKey==='red|classic|1'")
  assert req==['red.glb'],req
  d.locator('#garageBtn').click()
  w(d,"document.getElementById('garagePreview').dataset.previewKey==='red|classic|1'")
  # Network jitter must not replace the final selection with a stale model.
  d.evaluate("""()=>{
   const sel=document.getElementById('garageCharacter');
   for(const name of ['gus','saul','vega','jesse','walter','gus','vega']){
     sel.value=name;sel.dispatchEvent(new Event('change',{bubbles:true}));
   }
  }""")
  w(d,"document.getElementById('garagePreview').dataset.previewKey==='vega|classic|1'")
  for name in ['gus','saul','walter','jesse','red','vega']:
   d.select_option('#garageCharacter',name)
   w(d,"document.getElementById('garagePreview').dataset.previewKey.startsWith('"+name+"|') && document.getElementById('garagePreview').dataset.previewKey.endsWith('|1')")
   assert d.locator('#skinGrid button').count()==12
   d.locator('#skinGrid button').nth(3).click()
   w(d,"document.getElementById('garagePreview').dataset.previewKey.startsWith('"+name+"|') && document.getElementById('garagePreview').dataset.previewKey.endsWith('|1')")
   d.locator('#skinGrid button').first.click()
  assert len(req)==6 and set(Counter(req).values())=={1},req
  assert not errors,errors
  print('ON DEMAND OK: initial red only; rapid switches; all 6 full GLBs and 12 available skins; each model fetched once',req)
  c.close()
  failed=br.new_context(viewport={'width':390,'height':780},is_mobile=True,has_touch=True)
  failed.route('**/Saul_Goodman.glb*',lambda route:route.abort())
  t=failed.new_page()
  t.goto(url,wait_until='domcontentloaded');w(t,'window.Night && AGRO_HUMAN_MODELS.red.ready')
  t.locator('#garageBtn').click();t.select_option('#garageCharacter','saul')
  w(t,"AGRO_SAUL_CHARACTER.error && document.getElementById('garagePreviewName').textContent.includes('базовая модель')")
  assert t.locator('#garagePreview canvas').is_visible()
  print('FAILED ASSET OK: procedural preview remains visible and label explains fallback')
finally:
 server.terminate();server.wait(timeout=5)
