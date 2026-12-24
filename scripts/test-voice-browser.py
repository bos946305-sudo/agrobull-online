"""Local browser/media cleanup check. Uses Chromium synthetic audio; no real mic or account."""
import argparse, os, socket, subprocess, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
root = Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser()
parser.add_argument('--browser',default=os.environ.get('CHROMIUM_PATH'))
args=parser.parse_args()
with socket.socket() as s:
 s.bind(('127.0.0.1',0))
 port=s.getsockname()[1]
url=f'http://127.0.0.1:{port}/'
server=subprocess.Popen(['node','server.js'],cwd=root,env={**os.environ,'PORT':str(port),'DATABASE_URL':'','TURN_URLS':'','STUN_URLS':'stun:127.0.0.1:3478'},stdout=subprocess.DEVNULL)
try:
 for _ in range(100):
  try:
   if urllib.request.urlopen(url+'health',timeout=1).status==200:break
  except OSError: time.sleep(.1)
 with sync_playwright() as p:
  client=p.chromium.launch(executable_path=args.browser,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-webgl','--no-proxy-server','--disable-features=NetworkServiceSandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
  session=client.new_context(permissions=['microphone'])
  page=session.new_page()
  page.on('pageerror',lambda e: print('pageerror',e))
  page.add_init_script("""window.testTracks=[];
    const g=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia=async opts=>{
      const stream=await g(opts);
      window.testTracks.push(...stream.getTracks());
      if (window.voiceDeliver) await new Promise(resolve => window.releaseVoice = resolve);
      return stream;
    };""")
  page.on('requestfailed',lambda q: print('request failed',q.url,q.failure,flush=True))
  page.goto(url,wait_until='domcontentloaded')
  print(page.evaluate("() => ({title:document.title, origin:location.origin, socket:typeof socket, connected:typeof socket !== 'undefined'&&socket?.connected, rtc:typeof RTCPeerConnection, media:!!navigator.mediaDevices, voice:!!window.AgroVoice, account:!!window.AgroAccountReady, body:document.body.innerText.slice(0,130)})"),flush=True)
  page.evaluate("""()=>{if (!socket.connected) {socket.disconnect();socket.io.opts.transports=['polling'];socket.connect();}}""" )
  page.wait_for_function('!!window.AgroVoice && socket?.connected && !!window.AgroAccountReady',timeout=8500)
  page.evaluate("""()=>{socket.on('voiceError',()=>window.serverDenied=true);socket.emit('createRoom',{name:'Guest QA',character:'walter',skin:'default'});}""")
  page.wait_for_function("!!room")
  page.evaluate("""()=>{window.AgroAccountReady=()=>true;document.querySelector('[aria-label="Голосовой чат"]').click();}""")
  page.locator('#agroVoiceJoin').click()
  page.wait_for_function("window.serverDenied && testTracks[0]?.readyState==='ended' && !!document.querySelector('#agroVoiceJoin')")
  print('Chromium + real local Socket.IO: server denies guest, synthetic track ends, Join button returns.')
  page.evaluate('window.voiceDeliver=true')
  page.locator('#agroVoiceJoin').click()
  page.wait_for_function("typeof releaseVoice==='function' && testTracks[1]?.readyState==='live'")
  page.locator('#agroVoiceLeave').click()
  page.evaluate('releaseVoice()')
  page.wait_for_function("testTracks[1]?.readyState==='ended' && !!document.querySelector('#agroVoiceJoin')")
  print('Chromium: cancelling the panel while permission resolves ends the late synthetic track.')
  client.close()
finally:
 server.terminate()
 server.wait(timeout=10)
