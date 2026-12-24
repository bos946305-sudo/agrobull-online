"""Local fresh guest browser regression, no physical phone."""
import argparse,os,socket,subprocess,time,urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
parser=argparse.ArgumentParser();parser.add_argument('root');parser.add_argument('--baseline',action='store_true');args=parser.parse_args()
root=Path(args.root).resolve();out=root/'docs/quick-qa';out.mkdir(parents=True,exist_ok=True)
with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
url=f'http://127.0.0.1:{port}/';server=subprocess.Popen(['node','server.js'],cwd=root,env={**os.environ,'PORT':str(port),'DATABASE_URL':''})
errors=[]
def wait(p,c,timeout=20000):p.wait_for_function(c,timeout=timeout,polling=50)
def page(br,name):
 ctx=br.new_context(viewport={'width':360,'height':780},device_scale_factor=1,is_mobile=True,has_touch=True)
 ctx.add_init_script("""const orig=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...a){return ['webgl','webgl2','experimental-webgl'].includes(k)?null:orig.call(this,k,...a)};""")
 p=ctx.new_page();p.on('pageerror',lambda e:errors.append(str(e)));p.goto(url,wait_until='domcontentloaded');wait(p,"socket.connected && window.Night");p.fill('#playerName',name)
 p.evaluate("""()=>{window.qaEvents=[];for(const e of ['joined','quickMatchFound','quickMatchCountdown','quickMatchCancelled','quickSearching','gameState','diceState','ratingChange','roomError'])socket.on(e,d=>qaEvents.push({e,d}));}""")
 return p
def search(p,mode):p.click('#quickBtn' if mode=='cards' else '#quickDiceButton')
def matched(p):wait(p,"room && document.querySelector('#agroQueueTitle').textContent.startsWith('СОПЕРНИК НАЙДЕН')")
def panel(p):return p.evaluate("""()=>({room,view:document.body.dataset.view,panel:document.querySelector('#agroQueuePanel').style.display,details:document.querySelector('#agroQueueDetails').textContent,session:!!localStorage.getItem('agro_session_v1'),events:qaEvents.map(x=>x.e)})""")
try:
 for _ in range(100):
  try:
   if urllib.request.urlopen(url+'health',timeout=1).status==200:break
  except OSError:time.sleep(.1)
 with sync_playwright() as pw,pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--no-zygote']) as br:
  for mode,drop in ([('cards','leave')] if args.baseline else [('cards','leave'),('dice','disconnect')]):
   a,b,c=[page(br,n) for n in ['Гость A','Гость B','Гость C']];search(a,mode);wait(a,"document.querySelector('#agroQueueTitle').textContent.startsWith('ПОИСК СОПЕРНИКА')");search(b,mode);matched(a);matched(b);old=a.evaluate('room');assert old==b.evaluate('room')
   wait(b,"qaEvents.some(x=>x.e==='quickMatchCountdown'&&x.d.seconds===2)")
   if drop=='leave':b.click('#leaveBtn')
   else:b.context.close()
   if args.baseline:
    a.wait_for_timeout(2800);state=panel(a);print('BASELINE',state,flush=True);assert state['room']==old and state['panel']=='flex' and '1 сек.' in state['details'];a.screenshot(path=str(out/'baseline-stuck.png'));break
   wait(a,"room===null && document.body.dataset.view==='homeView' && document.querySelector('#agroQueuePanel').style.display==='none' && !localStorage.getItem('agro_session_v1')")
   print('CANCELLED',mode,drop,panel(a),flush=True)
   assert a.evaluate("qaEvents.filter(x=>x.e==='quickMatchCancelled').length") == 1
   if drop=='leave':
    wait(b,"room===null && document.querySelector('#agroQueuePanel').style.display==='none'");assert not panel(b)['session']
   a.screenshot(path=str(out/(mode+'-cancelled.png')))
   search(a,mode);wait(a,"qaEvents.filter(x=>x.e==='quickSearching').length===2");search(c,mode);matched(a);matched(c);new=a.evaluate('room');assert new!=old and new==c.evaluate('room')
   if mode=='cards':
    for p in (a,c):wait(p,"gameState?.phase==='playing'")
   else:
    for p in (a,c):wait(p,"qaEvents.some(x=>x.e==='diceState'&&x.d.phase==='bidding')")
   for p in (a,c):assert panel(p)['panel']=='none' and p.evaluate('room')==new and not p.evaluate("qaEvents.some(x=>x.e==='ratingChange')")
   print('REMATCH STARTED WITHOUT RELOAD',mode,flush=True);a.screenshot(path=str(out/(mode+'-rematch.png')))
   for p in (a,b,c):
    if not p.is_closed():p.context.close()
  assert not errors,errors
finally:server.terminate();server.wait(timeout=10)
