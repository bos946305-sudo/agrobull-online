/* AGROBULL MOBILE — responsive HUD for portrait and landscape phones.
 * Loaded after the game modules. Does not replace the renderer or settings system.
 */
(() => {
  'use strict';
  const compactMeta = value => {
    const match = /(\\d+)\\s*карт\\D+(\\d+)\\s*\\/\\s*(\\d+)/i.exec(String(value || ''));
    return match ? `🃏${match[1]} · 🐂${match[2]}/${match[3]}` : String(value || '');
  };
  if (typeof document === 'undefined') return;

  const style = document.createElement('style');
  style.id = 'agroMobileStyle';
  style.textContent = `
    @media (orientation:portrait), (max-width:760px) {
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
      .playerTag .face { font-size:17px!important }
      .playerTag .pmeta { width:100%;min-width:0;flex:none!important }
      .playerTag strong { font-size:9px!important;max-width:100%;overflow:hidden;text-overflow:ellipsis }
      .playerTag small { font-size:8px!important;white-space:nowrap;margin-top:1px!important }
      .playerTag .rides { display:none!important }
      #centerinfo { display:block!important;top:calc(env(safe-area-inset-top,0px) + 105px)!important;bottom:auto!important;left:50%!important;right:auto!important;transform:translateX(-50%)!important;width:min(94vw,390px)!important;text-align:center!important }
      #centerinfo .glass { padding:5px 9px!important }
      #centerinfo .cropname { font-size:14px!important }
      #centerinfo .statusline { font-size:8px!important;margin-top:2px!important }
      #lastCards { top:calc(env(safe-area-inset-top,0px) + 151px)!important;left:50%!important;right:auto!important;transform:translateX(-50%)!important;width:min(92vw,330px)!important }
      #bottom { display:flex!important;flex-direction:column!important;width:calc(100vw - 8px)!important;left:50%!important;bottom:calc(env(safe-area-inset-bottom,0px) + 3px)!important;gap:4px!important }
      #bottom .skillControls { order:1!important }
      #bottom .controls { order:2!important;width:100%!important;padding:0 4px!important;gap:6px!important }
      #bottom .hand { order:3!important;min-height:86px!important;max-width:100%!important;padding:0 16px!important;overflow:visible!important }
      #bottom .hint { order:4!important;font-size:9px!important;min-height:12px!important }
      #bottom .controls .action { min-width:0!important;flex:1!important;padding:10px 5px!important;font-size:11px!important }
      #bottom .playingcard { width:clamp(43px,11vw,59px)!important;height:clamp(65px,17vw,84px)!important;margin:0 -8px!important;padding:5px 3px!important }
      #bottom .playingcard .sym { font-size:clamp(19px,5.5vw,26px)!important }
      #bottom .playingcard .label { font-size:7px!important }
      #emoBar { left:auto!important;right:6px!important;bottom:calc(env(safe-area-inset-bottom,0px) + 150px)!important;flex-direction:column-reverse!important;align-items:flex-end!important }
      #emoBar #emoRow { flex-direction:column!important }
      #emoBar button { width:36px!important;height:36px!important }
      #ab2 { left:6px!important;bottom:calc(env(safe-area-inset-bottom,0px) + 150px)!important;max-width:58vw }
      #ab2 .b { padding:6px 8px!important }
      #ab2 .b small { display:none!important }
      #netP { left:6px!important;right:auto!important;bottom:calc(env(safe-area-inset-bottom,0px) + 1px)!important;font-size:8px!important }
      #turnT { top:calc(env(safe-area-inset-top,0px) + 198px)!important }
      #fxBar { top:calc(env(safe-area-inset-top,0px) + 202px)!important }
      #peekTag { bottom:190px!important }
    }
    @media (max-width:380px) {
      #bottom .playingcard { margin:0 -10px!important;width:46px!important;height:69px!important }
      #leftpanel .playerTag strong { font-size:8px!important }
      #topbar .pill { display:none!important }
    }
  `;
  document.head.appendChild(style);

  const top = document.querySelector('.topright');
  const help = document.getElementById('helpBtn');
  const more = document.createElement('button');
  more.type = 'button'; more.className = 'iconbtn'; more.id = 'moreBtn';
  more.textContent = '⋯'; more.title = 'Дополнительные кнопки'; more.style.display = 'none';
  const tray = document.createElement('div'); tray.id = 'moreTray';
  document.body.appendChild(tray);

  const narrow = () => !!(window.matchMedia && window.matchMedia('(orientation:portrait),(max-width:760px)').matches);
  const extraButtons = () => [...document.querySelectorAll('.topright > .iconbtn, #moreTray > .iconbtn')]
    .filter(button => button !== help && button !== more);
  function layoutTopbar() {
    if (!top) return;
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

  // Wider portrait framing, without fighting the user's FOV setting every few seconds.
  function updatePortraitFov() {
    try {
      if (typeof camera === 'undefined' || !camera || !narrow()) return;
      const target = window.innerWidth / Math.max(1, window.innerHeight) < .9 ? 84 : 72;
      if (Math.abs(camera.fov - target) > .1) {
        camera.fov = target;
        camera.updateProjectionMatrix();
      }
    } catch (_) {}
  }
  window.addEventListener('resize', () => window.setTimeout(updatePortraitFov, 140));
  window.addEventListener('orientationchange', () => window.setTimeout(updatePortraitFov, 220));
  window.setTimeout(updatePortraitFov, 500);
  window.AGROMOBILE = { compactMeta, refresh: layoutTopbar };
})();
