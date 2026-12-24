"""Short, fixed-buffer comparison of two local, trusted AGROBULL copies.
Real WebGL, real RAF and a mocked Socket.IO feed. No production data or uploads.
Example: python scripts/compare-frames.py --baseline ../pristine
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from functools import partial
import argparse, math, json, os, threading
parser=argparse.ArgumentParser()
parser.add_argument('--browser',default=os.environ.get('CHROMIUM_PATH'))
parser.add_argument('--baseline',type=Path,required=True)
parser.add_argument('--reverse',action='store_true',help='Reverse order of versions in each profile')
parser.add_argument('--frames',type=int,default=60)
args=parser.parse_args()
if not 10<=args.frames<=600:parser.error('use 10 to 600 frames')
stub=b"""
window.__events={};window.__emitted=[];
window.io=function(){return {id:'sock1',connected:true,on(name,fn){(__events[name]||=[]).push(fn);return this},emit(name,...args){__emitted.push([name,args]);if(name==='ping2'&&typeof args.at(-1)==='function')args.at(-1)();return this},io:{on(){}}}}
window.__fire=function(name,data){for(const f of (__events[name]||[]))f(data)}
"""
class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path.startswith('/socket.io/socket.io.js'):
            self.send_response(200)
            self.send_header("Content-Type","application/javascript")
            self.end_headers()
            self.wfile.write(stub)
        else:super().do_GET()
    def log_message(self,*a):pass

def run(browser,label,path,touch):
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(path/'public')))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    w,h=(390,844) if touch else (1024,720)
    ctx=browser.new_context(viewport={'width':w,'height':h},device_scale_factor=1,is_mobile=touch,has_touch=touch)
    try:
        page=ctx.new_page()
        errors=[]
        page.on('pageerror',lambda err:errors.append(str(err)))
        page.route('https://**/*',lambda r:r.abort())
        page.add_init_script("""
        // Both builds cache a reference to their own pixel policy during startup.
        // Pin only that return value in this disposable benchmark page.
        Object.defineProperty(window,'AgroGraphics',{configurable:true,set(api){
          Object.defineProperty(window,'AgroGraphics',{value:Object.freeze({...api,pixelRatio:()=>.8})});
        }});
        localStorage.setItem('agro_settings_v1',JSON.stringify({q:'low',fps:60,fov:76,battery:true}));
        localStorage.setItem('agro_account_prompted_v1','1');""")
        page.goto('http://127.0.0.1:'+str(server.server_port),wait_until='domcontentloaded')
        page.evaluate("Object.values(AGRO_HUMAN_MODELS).forEach(m=>m.load?.());AGRO_GUS_CHARACTER.load?.();AGRO_SAUL_CHARACTER.load?.()")
        page.wait_for_function("window.AgroPerf && window.AGRO_GUS_CHARACTER?.ready && window.AGRO_SAUL_CHARACTER?.ready && window.AGRO_HUMAN_MODELS?.walter.ready && window.AGRO_HUMAN_MODELS?.jesse.ready",timeout=90000)
        page.evaluate("""count=>{
          const players=['walter','jesse','gus','saul'].map((character,i)=>({id:'p'+i,name:character,character,skin:['ivory','emerald','lawyer','royal'][i],alive:true,handCount:3,rides:0,fallAt:3,hand:[]}));
          selfId='unseated';syncCharacters(players);
          if(actorModels.size!==4||![...actorModels.values()].every(m=>m.group.userData.nativePose))throw Error('GLB load');
          gameState={players,phase:'playing',currentId:'p0',gameId:'bench',round:1};
          hideOverlay();
          const draw=renderer.render.bind(renderer);
          window.probes=[];
          let warmup=20;
          renderer.render=(...a)=>{
            const oldFrame=renderer.info.render.frame,start=performance.now();
            const value=draw(...a),stats=renderer.info.render;
            if(stats.frame!==oldFrame && --warmup<0 && probes.length<=count)probes.push({
              at:start,width:renderer.domElement.width,height:renderer.domElement.height,
              fov:camera.fov,calls:stats.calls,triangles:stats.triangles,shadows:renderer.shadowMap.enabled
            });
            return value;
          };
        }""",args.frames)
        page.wait_for_function('probes.length>'+str(args.frames),timeout=180000,polling=400)
        probes=page.evaluate("probes")
        assert not errors,errors
        assert all((p['width'],p['height'])==(int(w*.8),int(h*.8)) and p['fov']==76 and not p['shadows'] for p in probes),probes[-1]
        vals=sorted(r['at']-l['at'] for l,r in zip(probes,probes[1:]))
        n=len(vals)
        print(json.dumps(dict(version=label,touch=touch,css=[w,h],buffer=[probes[-1][k] for k in ('width','height')],n=n,
            fps=round(n*1000/sum(vals),2),mean=round(sum(vals)/n,2),p95=round(vals[math.ceil(.95*n)-1],2),
            p99=round(vals[math.ceil(.99*n)-1],2),over50=sum(v>50 for v in vals),
            calls=probes[-1]['calls'],triangles=probes[-1]['triangles'])),flush=True)
    finally:
        ctx.close()
        server.shutdown()
        server.server_close()

versions=[('main',args.baseline.resolve()),('night',Path(__file__).resolve().parents[1])]
if args.reverse:versions.reverse()
assert all((path/'public'/'index.html').is_file() for _,path in versions)
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=args.browser,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--in-process-gpu','--no-zygote'])
    try:
        for touch in (False,True):
            for name,path in (versions[::-1] if touch else versions):
                print('Running',name,'touch',touch,flush=True)
                run(browser,name,path,touch)
    finally:browser.close()
