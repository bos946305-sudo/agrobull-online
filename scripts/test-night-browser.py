"""Real local server, two independent Chromium contexts. No external accounts or data."""
import argparse, json, os, socket, subprocess, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser()
parser.add_argument('--browser',default=os.environ.get('CHROMIUM_PATH'))
parser.add_argument('--root',type=Path,default=root,help='Compare with another local checkout')
parser.add_argument('--screenshots',type=Path)
parser.add_argument('--mode',choices=['match','bots','voice','recovery','extras','gestures','edge','insets','viewport','wardrobe-focus','pile'],default='match')
args=parser.parse_args()
root=args.root.resolve()
if args.screenshots:args.screenshots.mkdir(exist_ok=True,parents=True)
with socket.socket() as s:
    s.bind(('127.0.0.1',0))
    port=s.getsockname()[1]
url='http://127.0.0.1:'+str(port)+'/'
db=os.environ.get('AGRO_TEST_DB_URL','') if args.mode=='voice' else ''
if args.mode=='voice' and not db:raise SystemExit('Voice test needs a disposable local AGRO_TEST_DB_URL')
if db:
    from urllib.parse import urlsplit
    if urlsplit(db).hostname not in ('127.0.0.1','localhost','::1'):raise SystemExit('Use a disposable local DB only')
server=subprocess.Popen(['node','server.js'],cwd=root,env={**os.environ,'PORT':str(port),'DATABASE_URL':db,'DATABASE_SSL':'false','AGROBULL_BOT_URL':url,'TURN_URLS':'','STUN_URLS':'stun:127.0.0.1:3478'})
bad=[]

def check(p,condition,timeout=35000):
    try:p.wait_for_function(condition,timeout=timeout,polling=110)
    except Exception:
        print('FAILED',condition,p.evaluate("document.body.innerText.slice(-650)"))
        snap(p,'failure')
        raise

def snap(p,name):
    if args.screenshots:p.screenshot(path=str(args.screenshots/(name+'.png')),timeout=45000)

def open_panel(p):
    p.evaluate("""()=>{if(!document.querySelector('#agroVoiceJoin')&&!document.querySelector('#agroVoiceMute'))
        document.querySelector('[aria-label="Голосовой чат"]').click()}""")
    check(p,"!!document.querySelector('#agroVoiceJoin')")

def visit(browser,mobile,room=''):
    ctx=browser.new_context(viewport={'width':390 if mobile else 1024,'height':844 if mobile else 720},device_scale_factor=1,
        is_mobile=mobile,has_touch=mobile,permissions=['microphone'],locale='ru-RU')
    page=ctx.new_page()
    page.set_default_timeout(30000)
    page.on('pageerror',lambda e:bad.append(str(e)))
    page.on('console',lambda m:print('browser',m.type,m.text[:150]) if m.type in ['warning','error'] else None)
    page.add_init_script("""
      localStorage.setItem('agro_settings_v1',JSON.stringify({battery:true,q:'low',fov:76,fps:30}));
      window.micRequests=0;window.tracks=[];
      if(navigator.mediaDevices){
        const media=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        navigator.mediaDevices.getUserMedia=async opts=>{
          micRequests++;const stream=await media(opts);tracks.push(...stream.getTracks());return stream;
        };
      }
    """)
    page.goto(url+('?room='+room if room else ''),wait_until='domcontentloaded')
    check(page,"window.Night && socket?.connected")
    page.evaluate("AGRO_HUMAN_MODELS.red.load?.();AGRO_HUMAN_MODELS.vega.load?.()")
    check(page,"window.Night && socket?.connected && window.AGRO_HUMAN_MODELS?.red.ready && window.AGRO_HUMAN_MODELS?.vega.ready")
    if args.mode=='voice':
        page.evaluate("""()=>{window.accountConfirmed=false;socket.on('authOk',()=>{window.accountConfirmed=true;});
        socket.emit('authRegister',{username:'Qa_'+crypto.randomUUID().slice(0,8),password:crypto.randomUUID()});}""")
        check(page,"window.accountConfirmed")
    return page

def voice(a,b):
    for page in (a,b):
        open_panel(page)
        page.evaluate("()=>{AgroVoice.join();AgroVoice.join()}")
        check(page,"!!document.getElementById('agroVoiceMute') && tracks.length===1")
        assert page.evaluate('micRequests')==1
    for page in (a,b):
        check(page,"Array.from(document.querySelectorAll('audio')).some(x=>x.srcObject?.getAudioTracks().length)")
    a.evaluate("AgroVoice.mute()")
    assert a.evaluate("!tracks[0].enabled")
    print('VOICE · duplicate join guarded, two synthetic audio tracks attached, mute OK')

def suite(browser):
    a=visit(browser,False)
    if args.mode=='pile':
        check(a,"window.AgroPerf && !renderer.getContext().isContextLost()")
        result=a.evaluate("""()=>{
          const draw=()=>{renderer.render(scene,camera);return renderer.info.render.calls};
          update3dPile(0,'QA'); draw(); const none=draw();
          update3dPile(18,'QA'); draw(); const full=draw();
          const pile=cardStack.userData.agroPile;
          if(!pile){
            const objects=cardStack.children.length;
            update3dPile(0,'NEXT');
            return {none,full,cleared:draw(),objects,legacy:true};
          }
          const releases=pile.takeTop(3);
          const during=pile.mesh.count; const flown=draw();
          for(const release of releases)release?.();
          const restored=pile.mesh.count; const after=draw();
          update3dPile(0,'NEXT'); const cleared=draw();
          return {none,full,flown,after,cleared,
            during,restored,count:pile.mesh.count,objects:cardStack.children.length};
        }""")
        print('WEBGL PILE',json.dumps(result))
        if result.get('legacy'):
            assert result['objects']==18 and result['full']==result['none']+18 and result['cleared']==result['none']
            return
        assert result['full']==result['none']+1
        assert result['flown']==result['after']==result['full']
        assert result['cleared']==result['none']
        assert result['during']==15 and result['restored']==18 and result['objects']==1
        return
    if args.mode=='wardrobe-focus':
        roster=a.locator('#charGrid .choice')
        roster.nth(1).focus()
        a.evaluate("window.rosterFocus=document.activeElement")
        a.keyboard.press('Enter')
        assert a.evaluate("document.activeElement===rosterFocus && rosterFocus.getAttribute('aria-pressed')==='true'")
        a.locator('#garageBtn').click()
        skin=a.locator('#skinGrid .skinCard').nth(1)
        skin.focus()
        a.evaluate("window.focusedSkin=document.activeElement")
        a.keyboard.press('Enter')
        a.evaluate("renderGarage()") # Same call as a wallet refresh.
        assert a.evaluate("""document.activeElement===focusedSkin && focusedSkin.isConnected &&
          focusedSkin.getAttribute('aria-pressed')==='true' && document.querySelectorAll('#skinGrid .skinCard').length===skins.length""")
        a.locator('#nsQuery').fill('__no_skin__')
        assert not skin.is_visible()
        a.locator('#nsClear').click()
        assert skin.is_visible()
        print('WARDROBE FOCUS · roster and skin retain keyboard focus; wallet redraw and filters reuse buttons')
        return
    if args.mode=='viewport':
        # A paused, opaque menu has a WebGL context but does not paint match frames.
        check(a,"window.AgroPerf && renderer.getContext() && !renderer.getContext().isContextLost()")
        initial=a.evaluate("()=>[renderer.domElement.width,renderer.domElement.height]")
        assert initial[0]>0 and initial[1]>0
        a.set_viewport_size({'width':540,'height':880})
        check(a,"Math.abs(camera.aspect-540/880)<.001")
        a.set_viewport_size({'width':680,'height':820})
        check(a,"Math.abs(camera.aspect-680/820)<.001")
        a.wait_for_timeout(600) # Delayed mobile resize callbacks must not allocate either.
        state=a.evaluate("""()=>{
          const dims=()=>[renderer.domElement.width,renderer.domElement.height];
          const before=dims(), fov=camera.fov, shadows=renderer.shadowMap.enabled;
          const frame=renderer.info.render.frame;
          renderer.render(scene,camera);
          const first=dims(), firstFrame=renderer.info.render.frame;
          renderer.render(scene,camera);
          return {before,first,second:dims(),draw:firstFrame>frame,fov,shadows,stat:AgroPerf.getStats()};
        }""")
        print('WEBGL VIEWPORT',json.dumps(state,ensure_ascii=False))
        assert state['before']==initial
        assert state['draw'] and state['first']==state['second']==state['stat']['drawingBuffer']
        assert state['first']!=initial and state['fov']==76 and not state['shadows']
        assert abs(state['first'][0]/state['first'][1]-680/820)<.01
        return
    if args.mode=='insets':
        # Chromium 131 does not expose a display cutout. Emulate only the numeric
        # CSS env inputs on an isolated page, never override the game layout.
        for w,h,top,right,bottom,left in [(390,844,47,0,34,0),(844,390,0,47,21,47)]:
            a.set_viewport_size({'width':w,'height':h})
            a.evaluate("""insets=>{
              const src=Array.from(document.styleSheets).find(s=>s.href?.includes('night.css'));
              let text=Array.from(src.cssRules,r=>r.cssText).join(' ');
              for(const [edge,n] of Object.entries(insets))text=text.replaceAll('env(safe-area-inset-'+edge+')',n+'px');
              const style=document.getElementById('test-notch')||document.createElement('style');
              style.id='test-notch';style.textContent=text;document.head.append(style);
            }""",dict(top=top,right=right,bottom=bottom,left=left))
            a.wait_for_timeout(400)
            result=a.evaluate("""()=>{
              const o=document.getElementById('mainOverlay'),css=getComputedStyle(o);
              o.scrollTop=o.scrollHeight;
              const q=document.getElementById('quickBtn').getBoundingClientRect();
              const header=getComputedStyle(document.getElementById('topbar'));
              return {pads:['Top','Right','Bottom','Left'].map(k=>parseFloat(css['padding'+k])),
                      head:[parseFloat(header.paddingTop),parseFloat(header.paddingRight)],
                      pos:[q.x,q.right,q.bottom],overflow:o.scrollWidth-o.clientWidth}
            }""")
            print('SIMULATED CSS INSETS',w,result)
            assert all(a1>=b1 for a1,b1 in zip(result['pads'],[top,right,bottom,left]))
            assert result['head'][0]>=top and result['head'][1]>=right
            x,end,y=result['pos']
            assert x>=left-1 and end<=w-right+1 and 0<y<=h-bottom+1 and result['overflow']<=1
        return
    if args.mode=='edge':
        a.keyboard.press('Tab')
        a.evaluate("document.getElementById('nsNext').focus()")
        assert a.evaluate("""document.activeElement.matches(':focus-visible') &&
          getComputedStyle(document.activeElement).outlineWidth==='3px'""")
        a.locator('[data-page=practice]').click()
        a.evaluate("""()=>{
          const send=socket.emit.bind(socket);
          socket.emit=function(k,...rest){if(k==='createRoom')return this;return send(k,...rest)};
          const btn=document.getElementById('botBtn');btn.click();
          if(!btn.disabled)throw Error('practice should be pending');
          socket.disconnect();
          if(btn.disabled)throw Error('practice was not cancelled');
          socket.emit=send;
          socket.connect()
        }""")
        check(a,'socket.connected')
        a.locator('#playerName').fill('ШШШШШШШШШШШШШШШШ')
        a.locator('#botBtn').click()
        check(a,"gameState?.phase==='playing' && gameState.players.length===4 && renderer.info.render.frame>0")
        a.set_viewport_size({'width':360,'height':740})
        a.wait_for_timeout(650)
        metrics=a.evaluate("""()=>{
          const tags=[...document.querySelectorAll('#leftpanel .playerTag strong')];
          return tags.map(t=>({width:t.clientWidth,end:t.getBoundingClientRect().right,css:getComputedStyle(t).textOverflow}));
        }""")
        print('NAMES',metrics)
        assert len(metrics)==4 and all(t['end']<=361 and t['width']>0 and t['css']=='ellipsis' for t in metrics)
        a.evaluate("""()=>{
          window.testFailure=0;window.testDraw=renderer.render;
          window.beforeFrame=renderer.info.render.frame;
          renderer.render=()=>{testFailure++;throw Error('injected optional renderer failure')};
        }""")
        check(a,"window.__nightBypass>performance.now() && renderer.info.render.frame>=beforeFrame+3")
        assert a.evaluate("testFailure===1 && !graphicsFailed")
        a.evaluate("renderer.render=window.testDraw;window.__nightBypass=0")
        a.evaluate("""()=>{
          window.matchBefore=gameState.gameId;
          sessionStorage.setItem('restart-game',gameState.gameId);
          renderer.getContext().getExtension('WEBGL_lose_context').loseContext();
        }""")
        check(a,"contextLost && !!document.querySelector('#agro3dInitError button')")
        with a.expect_navigation(wait_until='domcontentloaded'):
            a.locator('#agro3dInitError button').click()
        check(a,"socket.connected && gameState?.phase==='playing' && gameState.gameId===sessionStorage.getItem('restart-game') && !graphicsFailed && !document.getElementById('agro3dInitError')")
        print('EDGE · keyboard focus, practice cancel, ellipsis, draw fallback, 3D restart and rejoin')
        return
    if args.mode=='gestures':
        a.locator('#nsOptions').click()
        a.evaluate("""()=>{
          Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class{constructor(t){this.text=t}}});
          window.words=[];
          Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[
            {lang:'ru-RU',localService:false},{lang:'en',localService:true},{lang:'ru_RU',localService:true}
          ],cancel(){},speak(msg){words.push(msg)}}});
          Object.defineProperty(navigator,'clipboard',{value:{writeText:t=>{window.copied=t;return Promise.resolve()}}})
        }""")
        a.locator('#nsAudition').click()
        assert a.evaluate("words.length===1&&words[0].voice.localService&&words[0].voice.lang==='ru_RU'&&words[0].volume===.65")
        a.locator('#nsReport').click()
        assert a.evaluate("copied.includes('Буфер сцены')")
        a.keyboard.press('Escape')
        a.locator('[data-page=practice]').click();a.select_option('#nsSeats','1')
        a.locator('#botBtn').click()
        check(a,"gameState?.phase==='playing' && Night.frames.read()?.n>1")
        assert a.evaluate("JSON.parse(localStorage.getItem('agro.night.log')).length>=1")
        a.evaluate("""()=>{
          const m=document.getElementById('nsOptions');m.click();
          const input=document.querySelector('[data-option=felt]');
          input.value='ocean';input.dispatchEvent(new Event('input'));
          if(window.__nightFelt.color.getHex()!==0x0a234f)throw Error('felt');
          document.getElementById('nsLast').click();
          document.getElementById('nsCopyLog').click();
        }""")
        assert a.evaluate(r"""copied===Night.history.lines.join('\n') && document.querySelector('#nsHistory').scrollWidth<=document.querySelector('#nsHistory').clientWidth+1""")
        a.keyboard.press('Escape')
        a.evaluate("""()=>{
           const check=(value,why)=>{if(!value)throw Error(why)};
           const api=window.AGRO_CHARACTER_ANIM;
           const players=['red','vega','red','vega'].map((character,i)=>({id:'t'+i,name:character,character,skin:'classic',handCount:3,hand:[],alive:true,rides:0,fallAt:3}));
           syncCharacters(players);
           const state={gameId:'sample',players,phase:'playing',currentId:'t1',round:1};
           const r=actorModels.get('t0'),x=r.group.userData.nativePose;
           check(!!x&&r.group.visible,'native pose');
           const base=performance.now();
           const pose=(type,kind='',p=.5)=>{
             r.animState.action={type,start:base-1000*p,duration:1000,params:{kind}};
             api.update(base,.016,state);
             return {head:x.head.rotation.x,turn:x.head.rotation.y,core:x.core.rotation.x,arm:x.arms[0].shoulder.rotation.x};
           };
           const idle=pose('idle');
           check(pose('turn').head>idle.head+.08,'turn');
           check(pose('play').core>.04,'play');
           check(pose('challenge').turn>idle.turn+.20,'challenge');
           check(pose('ride','caught',.12).head<idle.head-.15,'caught');
           check(pose('ride','wrong',.12).head>idle.head+.20,'wrong');
           check(pose('plea').head>idle.head+.12,'plea');
           check(pose('peek').turn<idle.turn-.15,'peek');
           check(pose('cheer').arm<idle.arm-.6,'cheer');
           api.update(base+2100,2.1,state);check(r.animState.action===null,'skip expired pose');
           state.currentId='t1';api.update(base+3300,.05,state);const first=x.gaze;
           state.currentId='t3';api.update(base+4400,.05,state);
           check(Math.abs(x.gaze-first)>.1,'gaze follows active player');
           window.suspended=0;
           const suspend=AudioContext.prototype.suspend;
           AudioContext.prototype.suspend=function(){suspended++;return suspend.call(this)};
           Object.defineProperty(document,'hidden',{configurable:true,value:true});
           document.dispatchEvent(new Event('visibilitychange'));
           check(suspended>0&&Night.frames.read()===null,'visibility reset');
           delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));
        }""")
        print('GESTURES · head, core, arms, late frame, active gaze, mock speech, audio suspend, history and metrics')
        return
    if args.mode=='extras':
        a.evaluate("""()=>{document.getElementById('nsPrev').click();}""")
        assert a.evaluate("profile.character==='gus' && document.querySelector('#charGrid [aria-pressed=true]').title.includes('Гас')")
        a.reload(wait_until='domcontentloaded');check(a,"window.Night && socket.connected && profile.character==='gus'")
        a.locator('#nsNext').click()
        a.locator('#garageBtn').click()
        for key in ['owned','crystals','afford','all']:
            a.select_option('#nsGroup',key)
            items=a.evaluate("Array.from(document.querySelectorAll('#skinGrid button:not([hidden])')).map(b=>b.dataset.skin)")
            assert items,(key,items)
            print('FILTER',key,len(items))
        a.evaluate('AGRO_PREVIEW.rotate(1.2)')
        check(a,"AGRO_PREVIEW.getStats().angle>.3")
        a.locator('#nsReset').click()
        check(a,"Math.abs(AGRO_PREVIEW.getStats().angle-.12)<1e-8 && AGRO_PREVIEW.getStats().desired===.12")
        a.keyboard.press('Escape')
        a.locator('#helpBtn').click();a.locator('#nsLesson').click()
        for i in range(5):
            a.locator('#nsCall').click();a.locator('#nsContinue').click()
        a.locator('#nsAgain').click()
        assert a.locator('#nsCall').is_visible()
        a.keyboard.press('Escape');a.locator('#nsOptions').click()
        for color in ['wine','ocean','forest','wine']:
            a.select_option('[data-option=felt]',color)
            assert a.evaluate('Night.settings.felt')==color
            assert a.evaluate('window.__nightFelt.color.getHex()')=={'wine':0x551124,'ocean':0x0a234f,'forest':0x063b31}[color]
        a.locator('[data-option=speechVolume]').press('Home')
        a.locator('[data-option=fx]').press('End')
        for key in ['speech','captions','reduce','large','contrast']:
            a.locator('[data-option='+key+']').click()
        assert a.evaluate("Night.settings.speech && !Night.settings.captions && document.body.matches('.ns-reduce.ns-large.ns-contrast')")
        a.reload(wait_until='domcontentloaded');check(a,"window.Night && socket.connected && Night.settings.felt==='wine' && Night.settings.large && Night.settings.fx===100 && Night.settings.speechVolume===0")
        a.locator('#nsOptions').click();a.locator('#nsWipe').click()
        assert a.evaluate("Night.settings.felt==='forest'&&Night.settings.fx===42&&Night.settings.speechVolume===65&&!Night.settings.large&&!Night.settings.speech&&Night.settings.captions")
        a.keyboard.press('Escape')
        a.evaluate("""()=>{
            const context=new AudioContext();window.played=0;
            for(const key of ['createBufferSource','createOscillator']){
              const make=AudioContext.prototype[key];AudioContext.prototype[key]=function(...args){played++;return make.apply(this,args)};
            }
            context.close();
        }""")
        a.locator('[data-page=practice]').click()
        a.evaluate("['play','tap','turn','ride','caught','wrong','win'].forEach(Night.effect)")
        assert a.evaluate('played')>=7
        print('OPTIONS · saved/reset, colours, captions, appearance, 7 generated sound sources')
        a.select_option('#nsSeats','2');a.select_option('#nsDiff','easy')
        a.locator('#botBtn').click()
        check(a,"gameState?.players.length===3 && gameState.mode==='classic' && gameState.currentId===selfId")
        a.locator('body').evaluate("e=>document.activeElement.blur()")
        a.keyboard.press('1')
        assert a.evaluate("selected.size===1 && document.getElementById('playBtn').textContent.includes('1') && !!document.querySelector('#hand button.selected')")
        a.keyboard.press('Escape')
        assert a.evaluate("selected.size===0 && !document.querySelector('#hand button.selected')")
        check(a,"Night.frames.read()?.n>=2")
        print('PRACTICE · classic table for 3, easy, keyboard 1 and Escape')
        return
    if args.mode=='recovery':
        a.locator('#garageBtn').click()
        check(a,"document.getElementById('garagePreview').dataset.previewStatus==='ready'")
        for target in ['garagePreview','scene']:
            if target=='scene':
                a.keyboard.press('Escape')
                a.locator('[data-page=practice]').click();a.select_option('#nsSeats','1')
                a.locator('#botBtn').click()
                check(a,"gameState?.phase==='playing' && renderer.info.render.frame>0")
                a.evaluate('window._gameId=gameState.gameId')
            a.evaluate("""id=>{
              const canvas=id==='scene'?document.getElementById(id):document.querySelector('#garagePreview canvas');
              window.lossAPI=(canvas.getContext('webgl2')||canvas.getContext('webgl')).getExtension('WEBGL_lose_context');
              if(!window.lossAPI)throw Error('WEBGL_lose_context unsupported');
              window.lossAPI.loseContext();
            }""",target)
            if target=='scene':
                check(a,"contextLost && document.getElementById('agro3dInitError')?.querySelector('button') && gameState.gameId===window._gameId")
                a.evaluate("""showPhysicalPeek({name:'Тест',cards:[{name:'Бык',icon:'🐂'}]})""")
                assert a.evaluate("document.getElementById('peekCards').textContent.includes('Бык')")
                a.locator('#peekClose').click()
            else:
                check(a,"document.getElementById('garagePreview').dataset.previewStatus==='unavailable'")
            a.wait_for_timeout(260)
            a.evaluate('window.lossAPI.restoreContext()')
            if target=='scene':
                check(a,"!contextLost && !graphicsFailed && gameState.gameId===window._gameId && !document.getElementById('agro3dInitError')")
            else:
                check(a,"document.getElementById('garagePreview').dataset.previewStatus==='ready'")
            print('RECOVERY OK',target)
        return
    if args.mode=='bots':
        a.locator('[data-page=practice]').click()
        a.select_option('#nsMode','sprint');a.select_option('#nsSeats','1');a.select_option('#nsDiff','hard')
        a.locator('#botBtn').click()
        check(a,"gameState?.mode==='sprint' && gameState.players.length===2")
        print('BOTS · sprint duel',a.evaluate("gameState.players.map(p=>p.name)"))
        a.wait_for_timeout(1200);snap(a,'bots')
        check(a,"gameState.currentId===selfId")
        a.evaluate("document.querySelector('#hand button').click();document.querySelector('#playBtn').click()")
        check(a,"gameState?.pileCount>=2||gameState?.phase==='rodeo'||gameState?.phase==='finished'")
        print('BOTS · opposing action received')
        return
    if args.mode=='match':
        a.locator('#nsTrain').click()
        for i in range(5):
            a.locator('#nsTrust').click();a.locator('#nsContinue').click()
        assert 'из 5' in a.locator('#nsContent').inner_text()
        a.keyboard.press('Escape')
        assert a.evaluate("walletView().coins===250")
        a.locator('#nsNext').click();check(a,"profile.character==='vega'")
        a.keyboard.press('ArrowLeft');check(a,"profile.character==='red'")
        a.locator('#garageBtn').click();a.locator('#nsQuery').fill('zzz')
        assert a.locator('#skinGrid button:visible').count()==0
        a.locator('#nsClear').click();assert a.locator('#skinGrid button:visible').count()==12
        a.keyboard.press('Escape');check(a,"document.body.dataset.view==='homeView'")
        print('SCHOOL · 5 questions, guest coins intact, arrows, wardrobe filters OK')
    a.fill('#playerName','Рэд');a.locator('[data-page=private]').click();a.locator('#createBtn').click()
    check(a,"room && lobby?.players?.length===1")
    a.select_option('#metaMode','sprint')
    check(a,"document.getElementById('metaFall').hidden")
    b=visit(browser,True,a.evaluate('room'))
    check(b,"!document.getElementById('private').hidden")
    b.fill('#playerName','Вега');b.locator('#nsNext').click()
    if args.mode=='match':
        b.locator('#garageBtn').click()
        check(b,"document.querySelector('#garagePreview').dataset.previewKey==='vega|classic|1'")
        size=b.locator('#garagePreview').bounding_box()
        print('Wardrobe mobile box',size);snap(b,'wardrobe')
        assert size['width']>105 and size['height']>125
        b.keyboard.press('Escape')
    b.press('#roomCodeInput','Enter');check(b,"room && lobby?.players?.length===2")
    if args.mode=='voice':voice(a,b)
    b.locator('#readyBtn').click();check(a,'lobby.canStart')
    a.locator('#startBtn').click()
    check(a,"gameState?.mode==='sprint' && gameState.ranked===false && gameState.currentId===selfId")
    check(b,"gameState?.phase==='playing' && actorModels.size===2")
    if args.mode=='voice':
        a.evaluate("window.accountConfirmed=false;window.before=socket.id;socket.io.engine.close()")
        check(a,"socket.connected && socket.id!==window.before && window.accountConfirmed && tracks[0].readyState==='ended' && document.getElementById('agroVoiceJoin')?.textContent.includes('Вернуться')")
        assert a.evaluate("micRequests===1")
        a.evaluate("AgroVoice.join()")
        check(a,"tracks.length===2 && !tracks[1].enabled")
        a.evaluate('AgroVoice.leave()');b.evaluate('AgroVoice.leave()')
        check(a,"tracks.every(t=>t.readyState==='ended')");check(b,"tracks.every(t=>t.readyState==='ended')")
        print('VOICE · reconnect did not request mic, manual muted return, tracks released')
        return
    print('MATCH · joined by URL and Enter, sprint started, character rigs',b.evaluate("[...actorModels.values()].map(v=>[v.player.character,!!v.group.userData.nativePose?.pupils])"))
    check(b,"[...actorModels.values()].every(v=>!!v.group.userData.nativePose?.pupils)")
    a.wait_for_timeout(1200)
    snap(a,'desktop');snap(b,'mobile')
    a.evaluate("document.querySelector('#hand button').click();document.querySelector('#skillControls button').click()")
    check(a,"gameState.players.find(p=>p.id===selfId).abilityUsed")
    a.evaluate("document.querySelector('#hand button').click();document.querySelector('#playBtn').click()")
    check(b,"gameState?.currentId===selfId && gameState.lastPlay?.count===1")
    b.evaluate("document.querySelector('#skillControls button').click()")
    check(b,"gameState.players.find(p=>p.id===selfId).abilityUsed")
    print('TIMINGS',a.evaluate("Night.metrics()"),b.evaluate("Night.metrics()"))
    b.evaluate("document.getElementById('callBtn').click()")
    check(a,"gameState.phase==='rodeo'")
    snap(a,'rodeo')
    if args.screenshots:
        from PIL import Image
        with Image.open(args.screenshots/'rodeo.png') as frame:
            # Sample the 3D scene between HUD and controls, not the UI's text pixels.
            W,H=frame.size
            pixels=frame.crop((int(.25*W),int(.37*H),int(.75*W),int(.58*H))).convert('L')
            fraction=sum(pixels.histogram()[15:])/(pixels.width*pixels.height)
            print('Rodeo · non-black center',round(fraction,3))
            assert fraction>.35,'black rodeo scene'
    check(b,"gameState.phase==='finished'")
    print('WINNER',b.evaluate('gameState.winnerName'),b.evaluate('Night.history.lines'))
    assert b.evaluate("Night.history.lines.some(t=>t.includes('Победа'))")
    snap(b,'win')
    b.locator('#resultBack').click()
    check(b,"!room && !gameState && document.body.dataset.view==='homeView'")
    b.locator('[data-page=private]').click();b.locator('#createBtn').click()
    check(b,"room && lobby?.players?.length===1")
    b.locator('#leaveBtn').click()
    check(b,"!room && document.body.dataset.view==='homeView' && !localStorage.getItem('agro_session_v1')")
    print('EXIT · match result, new lobby, then leave and clear session')

try:
    for _ in range(80):
        try:
            if urllib.request.urlopen(url+'health',timeout=1).status==200:break
        except OSError:time.sleep(.12)
    with sync_playwright() as api:
        browser=api.chromium.launch(executable_path=args.browser,headless=True,args=[
          '--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader',
          '--in-process-gpu','--no-zygote','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
        try:suite(browser)
        finally:
            browser.close()
            print('PAGE ERRORS',bad)
        assert not bad,bad
    print('NIGHT BROWSER OK',args.mode)
finally:
    server.terminate();server.wait(timeout=5)
