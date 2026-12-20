/* AGROBULL MOBILE — responsive HUD for portrait and landscape phones.
 * Loaded after the game modules. Does not replace the renderer or settings system.
 */
(() => {
  'use strict';
  const compactMeta = value => {
    const match = /(\d+)\s*карт\D+(\d+)\s*\/\s*(\d+)/i.exec(String(value || ''));
    return match ? `🃏${match[1]} · 🐂${match[2]}/${match[3]}` : String(value || '');
  };
  if (typeof document === 'undefined') return;

  const style = document.createElement('style');
  style.id = 'agroMobileStyle';
  style.textContent = `
    #agroTurnClock {position:static!important;transform:none!important;margin:4px auto 0;width:max-content}
    #agroSocialPanel,#agroSocialToggle {display:none}
    @media (orientation:portrait), (max-width:760px), (max-height:480px) and (orientation:landscape) {
      #rotate { display:none!important }
      #topbar { display:flex!important; padding:calc(env(safe-area-inset-top,0px) + 5px) 8px 5px!important }
      #topbar .brand { font-size:17px!important; letter-spacing:2px!important }
      #topbar .brand small { display:none!important }
      .topright { gap:5px!important }
      .topright .iconbtn,#moreBtn { width:34px!important;height:34px!important;font-size:15px!important }
      .topright .pill { padding:5px 8px!important;font-size:11px!important }
      #moreTray { position:fixed;z-index:80;top:calc(env(safe-area-inset-top,0px) + 46px);right:8px;display:none;grid-template-columns:repeat(3,46px);gap:7px;padding:9px;border:1px solid var(--line);border-radius:14px;background:rgba(14,10,8,.97);box-shadow:0 14px 40px #000c }
      #moreTray.open { display:grid }
      #moreTray .iconbtn { width:46px!important;height:46px!important;font-size:19px!important }
      #leftpanel { display:flex!important;flex-direction:row!important;left:6px!important;right:6px!important;top:calc(env(safe-area-inset-top,0px) + 49px)!important;max-width:none!important;gap:4px!important }
      .playerTag { width:auto!important;min-width:0!important;flex:1 1 0!important;padding:5px 3px!important;flex-direction:column!important;gap:1px!important;text-align:center;backdrop-filter:none!important }
      .playerTag.active{transform:none!important}
      .playerTag .face { width:29px!important;height:29px!important;font-size:15px!important }
      .playerTag .pmeta { width:100%;min-width:0;flex:none!important }
      .playerTag strong { font-size:9px!important;max-width:100%;overflow:hidden;text-overflow:ellipsis }
      .playerTag small { font-size:8px!important;white-space:nowrap;margin-top:1px!important }
      .playerTag .rides { display:none!important }
      #centerinfo { display:block!important;top:var(--agroStatusTop,136px)!important;bottom:auto!important;left:50%!important;right:auto!important;transform:translateX(-50%)!important;width:min(94vw,390px)!important;text-align:center!important }
      #centerinfo .glass { padding:5px 9px!important }
      #centerinfo .cropname { font-size:14px!important }
      #centerinfo .statusline { font-size:8px!important;margin-top:2px!important }
      #lastCards { top:var(--agroNoticeTop,200px)!important;left:50%!important;right:auto!important;transform:translateX(-50%)!important;width:min(92vw,330px)!important }
      #bottom { display:flex!important;flex-direction:column!important;width:calc(100vw - 8px)!important;left:50%!important;bottom:calc(env(safe-area-inset-bottom,0px) + 3px)!important;gap:4px!important }
      #bottom .skillControls { order:2!important }
      #bottom .controls { order:3!important;width:100%!important;padding:0 4px!important;gap:6px!important }
      #bottom .hand { order:1!important;min-height:86px!important;max-width:100%!important;padding:0 16px!important;overflow:visible!important }
      #bottom .hint { order:4!important;font-size:9px!important;min-height:12px!important }
      #bottom .controls .action { min-width:0!important;flex:1!important;padding:10px 5px!important;font-size:11px!important }
      #bottom .playingcard { width:clamp(43px,11vw,59px)!important;height:clamp(65px,17vw,84px)!important;margin:0 -8px!important;padding:5px 3px!important }
      #bottom .playingcard .sym { font-size:clamp(19px,5.5vw,26px)!important }
      #bottom .playingcard .label { font-size:7px!important }
      #agroTurnClock {position:static!important;transform:none!important;margin:4px auto 0!important;width:max-content;max-width:100%;font-size:10px!important;padding:3px 9px!important}
      #agroSocialToggle {display:block;position:fixed;z-index:25;right:8px;bottom:calc(var(--agroBottomHeight,160px) + env(safe-area-inset-bottom,0px) + 9px);width:39px;height:39px;border-radius:12px;background:#201a15;border:1px solid #b58d58;color:#f8deb2}
      #agroSocialPanel {position:fixed;z-index:26;right:8px;bottom:calc(var(--agroBottomHeight,160px) + env(safe-area-inset-bottom,0px) + 54px);max-width:calc(100vw - 16px);max-height:42vh;overflow:auto;background:#17120ef5;border:1px solid var(--line);border-radius:12px;padding:8px;gap:8px}
      #agroSocialPanel:not(.open) {display:none!important}
      #agroSocialPanel.open {display:flex;flex-direction:column}
      #agroSocialPanel #agroQuickDock,#agroSocialPanel #emoBar {position:static!important;max-width:none!important;transform:none!important;flex-direction:row!important;flex-wrap:wrap;align-items:center}
      #agroSocialPanel #agroQuickDock button {padding:8px!important;min-height:33px}
      #agroSocialPanel #emoRow {flex-wrap:wrap;flex-direction:row!important}
      #agroSocialPanel #emoHint {position:static!important;max-width:160px}
      #bottom {background:linear-gradient(transparent,#100c09c9 60%);border-radius:13px;padding-bottom:4px}
      #bottom .controls .action {min-height:44px}
      .playerTag {min-height:55px!important}
      #agroChatLog {top:43%!important;max-width:36vw!important}
      #ab2 { left:6px!important;bottom:calc(var(--agroBottomHeight,160px) + env(safe-area-inset-bottom,0px) + 9px)!important;max-width:58vw }
      #ab2P {bottom:calc(var(--agroBottomHeight,160px) + env(safe-area-inset-bottom,0px) + 60px)!important;left:6px!important}
      #ab2 .b { padding:6px 8px!important }
      #ab2 .b small { display:none!important }
      #netP { left:6px!important;right:auto!important;bottom:calc(env(safe-area-inset-bottom,0px) + 1px)!important;font-size:8px!important }
      #turnT { top:calc(env(safe-area-inset-top,0px) + 198px)!important }
      #fxBar { top:calc(env(safe-area-inset-top,0px) + 202px)!important }
      #peekTag { bottom:190px!important }
    }
    @media (max-height:480px) and (orientation:landscape) {
      #leftpanel{top:48px!important;left:5px!important;right:auto!important;flex-direction:column!important;width:132px!important}
      #leftpanel .playerTag{min-height:39px!important;flex-direction:row!important;gap:3px!important}
      #leftpanel .pmeta{width:auto!important;flex:1!important}
      #centerinfo{top:48px!important;width:min(42vw,360px)!important}
      #lastCards{top:116px!important;width:40vw!important}
      #bottom{width:60vw!important}
      #bottom .hand{min-height:62px!important}
      #bottom .playingcard{height:64px!important;width:45px!important}
      #bottom .controls .action{min-height:37px}
    }
    @media (max-width:380px) {
      #bottom .playingcard { margin:0 -10px!important;width:46px!important;height:69px!important }
      #leftpanel .playerTag strong { font-size:8px!important }
      #topbar .pill { display:none!important }
    }
  `;
  document.head.appendChild(style);

  const clock=document.getElementById('agroTurnClock');
  if(clock)document.querySelector('#centerinfo .glass')?.append(clock);
  const social=document.createElement('div');social.id='agroSocialPanel';
  const socialToggle=document.createElement('button');socialToggle.id='agroSocialToggle';socialToggle.textContent='💬';socialToggle.setAttribute('aria-label','Чат и эмоции');socialToggle.setAttribute('aria-expanded','false');socialToggle.className='iconbtn';
  document.body.append(social,socialToggle);
  const dock=document.getElementById('agroQuickDock'),emotes=document.getElementById('emoBar');
  function setSocial(open){social.classList.toggle('open',open);socialToggle.setAttribute('aria-expanded',String(open))}
  socialToggle.onclick=()=>setSocial(!social.classList.contains('open'));
  document.addEventListener('pointerdown',e=>{if(!social.contains(e.target)&&e.target!==socialToggle)setSocial(false)});
  function layoutSocial(){
    const mobile=narrow();
    socialToggle.style.display=mobile&&document.body.classList.contains('agro-game-active')?'':'none';
    if(mobile){for(const el of [dock,emotes])if(el&&el.parentNode!==social)social.append(el)}
    else{setSocial(false);for(const el of [dock,emotes])if(el&&el.parentNode!==document.body)document.body.append(el)}
  }
  const status=document.getElementById('centerinfo'),players=document.getElementById('leftpanel');
  function reserveHud(){if(!status||!players)return;const mobile=window.innerHeight>window.innerWidth||window.innerWidth<=760&&window.innerHeight>480;if(mobile){document.documentElement.style.setProperty('--agroStatusTop',Math.max(116,Math.ceil(players.getBoundingClientRect().bottom)+7)+'px');document.documentElement.style.setProperty('--agroNoticeTop',Math.ceil(status.getBoundingClientRect().bottom)+6+'px');}}
  if(window.ResizeObserver&&status&&players){const observer=new ResizeObserver(reserveHud);observer.observe(status);observer.observe(players);}
  window.addEventListener('resize',reserveHud);
  const bottom=document.getElementById('bottom');
  if(bottom&&window.ResizeObserver)new ResizeObserver(()=>document.documentElement.style.setProperty('--agroBottomHeight',Math.ceil(bottom.getBoundingClientRect().height)+'px')).observe(bottom);
  if(typeof MutationObserver!=='undefined')new MutationObserver(layoutSocial).observe(document.body,{attributes:true,attributeFilter:['class']});
  const top = document.querySelector('.topright');
  const help = document.getElementById('helpBtn');
  const more = document.createElement('button');
  more.type = 'button'; more.className = 'iconbtn'; more.id = 'moreBtn';
  more.textContent = '⋯'; more.title = 'Дополнительные кнопки'; more.style.display = 'none';
  const tray = document.createElement('div'); tray.id = 'moreTray';
  document.body.appendChild(tray);

  const narrow = () => !!(window.matchMedia && window.matchMedia('(orientation:portrait),(max-width:760px),(max-height:480px) and (orientation:landscape)').matches);
  const extraButtons = () => [...document.querySelectorAll('.topright > .iconbtn, #moreTray > .iconbtn')]
    .filter(button => button !== help && button !== more);
  function layoutTopbar() {
    if (!top) return;
    layoutSocial();
    if (!more.parentNode) top.appendChild(more);
    const compact = narrow();
    more.style.display = compact ? '' : 'none';
    extraButtons().forEach(button => {
      if (compact) tray.appendChild(button);
      else top.insertBefore(button, help || more);
    });
    if (!compact) tray.classList.remove('open');
  }
  more.addEventListener('click', event => {
    event.stopPropagation(); tray.classList.toggle('open');
  });
  document.addEventListener('click', event => {
    if (!tray.contains(event.target) && event.target !== more) tray.classList.remove('open');
  });
  tray.addEventListener('click', () => {
    window.setTimeout(() => tray.classList.remove('open'), 60);
  });
  layoutTopbar();
  window.setTimeout(layoutTopbar, 700);
  window.setTimeout(layoutTopbar, 2200);
  window.addEventListener('resize', layoutTopbar);
  window.addEventListener('orientationchange', () => window.setTimeout(layoutTopbar, 180));

  const playerPanel = document.getElementById('leftpanel');
  const updateMeta = () => {
    if (!playerPanel) return;
    playerPanel.querySelectorAll('.playerTag small').forEach(node => {
      const next = compactMeta(node.textContent);
      if (next !== node.textContent) node.textContent = next;
    });
  };
  if (playerPanel && typeof MutationObserver !== 'undefined') {
    new MutationObserver(updateMeta).observe(playerPanel, { childList:true, subtree:true, characterData:true });
    updateMeta();
  }

  // Layout only: the settings controller is the sole owner of camera FOV.
  window.AGROMOBILE = { compactMeta, refresh: layoutTopbar };
})();
