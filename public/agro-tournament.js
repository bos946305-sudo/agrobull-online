/* AGROBULL TOURNAMENTS — lobby UI for account-only tournaments. */
(() => {
  'use strict';
  if (typeof socket === 'undefined' || !socket || typeof document === 'undefined') return;

  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
  let data = { list: [], mine: null };
  let message = '';
  let busy = false;
  let selectedSize = 8;

  const style = document.createElement('style');
  style.textContent = [
    '#agroTournamentOverlay{z-index:92;padding:12px;overflow:auto}',
    '#agroTournamentOverlay .tourney-modal{width:min(560px,100%);max-height:calc(100dvh - 24px);overflow:auto}',
    '#agroTournamentOverlay .tourney-list{display:grid;gap:8px;margin:12px 0}',
    '#agroTournamentOverlay .tourney-item{display:flex;align-items:center;gap:10px;padding:11px;border:1px solid var(--line);border-radius:12px;background:rgba(255,255,255,.035)}',
    '#agroTournamentOverlay .tourney-copy{min-width:0;flex:1;text-align:left}',
    '#agroTournamentOverlay .tourney-copy b{display:block;color:#ffe6ac;font-size:13px}',
    '#agroTournamentOverlay .tourney-copy small{display:block;margin-top:4px;color:var(--muted);font-size:10px;line-height:1.4}',
    '#agroTournamentOverlay .tourney-item button{flex:none;padding:9px 11px}',
    '#agroTournamentOverlay .tourney-size{display:flex;gap:7px;margin:10px 0}',
    '#agroTournamentOverlay .tourney-size button{flex:1}',
    '#agroTournamentOverlay .tourney-size button.active{border-color:#ffe08a;box-shadow:0 0 10px #f0b24a66}',
    '#agroTournamentOverlay .tourney-message{min-height:18px;margin:8px 0;color:#ffb18c;font-size:11px}',
    '#agroTournamentOverlay .tourney-round{padding:9px 10px;margin:6px 0;border:1px solid var(--line);border-radius:9px;font-size:11px;text-align:left}',
    '#agroTournamentOverlay .tourney-round b{color:#ffe6ac}',
    '#agroTournamentButton{width:100%;margin-top:10px;border:1px solid #e7c27d;background:linear-gradient(180deg,#f0c46e,#9b672d);color:#21150c;font-weight:900}',
    '@media(max-width:520px){#agroTournamentOverlay{padding:7px}#agroTournamentOverlay .tourney-modal{max-height:calc(100dvh - 14px)}#agroTournamentOverlay .tourney-item{gap:7px;padding:8px}#agroTournamentOverlay .tourney-item button{padding:8px}}'
  ].join('');
  document.head.appendChild(style);

  const overlay = document.createElement('div');
  overlay.className = 'overlay';
  overlay.id = 'agroTournamentOverlay';
  overlay.style.display = 'none';
  document.body.appendChild(overlay);

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'primary';
  button.id = 'agroTournamentButton';
  button.textContent = '🏆 ТУРНИРЫ';
  const home = document.querySelector('#homeView');
  const quick = document.querySelector('#quickBtn');
  if (quick && quick.parentNode) quick.parentNode.insertBefore(button, quick.nextSibling);
  else if (home) home.appendChild(button);

  function requestList() {
    if (!socket.connected) {
      message = 'Нет соединения с сервером.';
      draw();
      return;
    }
    socket.emit('tournamentList');
  }

  function open() {
    message = '';
    overlay.style.display = 'flex';
    draw();
    requestList();
  }
  button.addEventListener('click', open);

  function draw() {
    const mine = data.mine;
    let html = '<div class="modal tourney-modal"><div class="eyebrow">AGROBULL · СОРЕВНОВАНИЯ</div>';
    html += '<h1 style="font-size:28px">ТУРНИРЫ</h1>';
    html += '<p class="intro" style="max-width:none;font-size:11px">Только для аккаунтов. Турнир на 8, 16 или 32 игрока. За столом до 4 игроков; победители проходят дальше. Набор закрывается при заполнении или через 5 минут (минимум 4 игрока).</p>';

    if (mine) {
      html += '<div class="tourney-item"><div class="tourney-copy"><b>ТВОЙ ТУРНИР · ' +
        esc(mine.size) + ' ИГРОКОВ</b><small>' +
        (mine.state === 'open' ? 'Набор открыт · участников: ' + esc(mine.count) + '/' + esc(mine.size) :
          'Идёт турнир · раунд ' + esc(mine.round)) +
        '</small></div>' +
        (mine.state === 'open' ? '<button class="secondary" id="agroTournamentLeave">Выйти</button>' : '') +
        '</div>';
      if (mine.players && mine.players.length) {
        html += '<div class="tourney-round"><b>Участники:</b> ' +
          mine.players.map(esc).join(' · ') + '</div>';
      }
      if (mine.rounds) {
        mine.rounds.forEach((round, index) => {
          html += '<div class="tourney-round"><b>Раунд ' + (index + 1) + ':</b><br>' +
            round.map(table => {
              const status = table.status === 'done' ? 'завершён' :
                table.status === 'play' ? 'играет' : 'ожидает';
              return esc(table.players.join(', ')) + ' — ' + status +
                (table.winner ? ' · победитель: ' + esc(table.winner) : '');
            }).join('<br>') + '</div>';
        });
      }
    } else {
      html += '<div class="sectiontitle" style="margin-top:12px">Создать турнир</div>';
      html += '<div class="tourney-size">' + [8,16,32].map(size =>
        '<button class="secondary ' + (selectedSize === size ? 'active' : '') +
        '" data-tourney-size="' + size + '">' + size + '</button>').join('') + '</div>';
      html += '<button class="primary" id="agroTournamentCreate" style="width:100%" ' +
        (busy ? 'disabled' : '') + '>СОЗДАТЬ ТУРНИР НА ' + selectedSize + '</button>';
      html += '<div class="sectiontitle" style="margin-top:16px">Открытый набор</div>';
      html += '<div class="tourney-list">';
      if (!data.list || !data.list.length) {
        html += '<div class="tourney-round">Сейчас нет открытых турниров. Создай свой или обнови список.</div>';
      } else {
        html += data.list.map(item =>
          '<div class="tourney-item"><div class="tourney-copy"><b>' +
          esc(item.size) + ' игроков · ' + esc(item.count) + '/' + esc(item.size) +
          '</b><small>Создатель: ' + esc(item.createdBy) +
          ' · старт набора через ' + esc(item.opensLeft) + ' сек.</small></div>' +
          '<button class="secondary" data-tourney-join="' + esc(item.id) + '">Войти</button></div>'
        ).join('');
      }
      html += '</div>';
    }
    html += '<div class="tourney-message">' + esc(message) + '</div>';
    html += '<div class="row"><button class="secondary" id="agroTournamentRefresh">Обновить</button>' +
      '<button class="secondary" id="agroTournamentClose">Закрыть</button></div></div>';
    overlay.innerHTML = html;

    overlay.querySelectorAll('[data-tourney-size]').forEach(el => {
      el.onclick = () => { selectedSize = Number(el.dataset.tourneySize); draw(); };
    });
    const create = overlay.querySelector('#agroTournamentCreate');
    if (create) create.onclick = () => {
      if (busy) return;
      busy = true;
      message = '';
      draw();
      socket.emit('tournamentCreate', { size: selectedSize, ...(typeof emitProfile === 'function' ? emitProfile() : {}) });
      setTimeout(() => { busy = false; }, 1200);
    };
    overlay.querySelectorAll('[data-tourney-join]').forEach(el => {
      el.onclick = () => socket.emit('tournamentJoin', {
        id: el.dataset.tourneyJoin,
        ...(typeof emitProfile === 'function' ? emitProfile() : {})
      });
    });
    const leave = overlay.querySelector('#agroTournamentLeave');
    if (leave) leave.onclick = () => socket.emit('tournamentLeave');
    const refresh = overlay.querySelector('#agroTournamentRefresh');
    if (refresh) refresh.onclick = requestList;
    const close = overlay.querySelector('#agroTournamentClose');
    if (close) close.onclick = () => { overlay.style.display = 'none'; };
  }

  socket.on('tournamentData', value => {
    data = value || { list: [], mine: null };
    if (overlay.style.display === 'flex') draw();
  });
  socket.on('tournamentUpdate', value => {
    data.mine = value || null;
    if (overlay.style.display === 'flex') draw();
  });
  socket.on('tournamentError', value => {
    busy = false;
    message = value && value.message || 'Не удалось выполнить действие.';
    if (overlay.style.display === 'flex') draw();
    else if (typeof notify === 'function') notify(message);
  });
  socket.on('tournamentInfo', value => {
    if (value && value.message) {
      message = value.message;
      if (overlay.style.display === 'flex') draw();
      else if (typeof notify === 'function') notify(message);
    }
  });
  socket.on('tournamentTable', value => {
    if (typeof notify === 'function') {
      notify('🏆 Турнир · раунд ' + value.round + ', стол ' + value.table +
        '. Игра начнётся через ' + value.startsIn + ' сек.');
    }
    overlay.style.display = 'none';
  });
  socket.on('tournamentRoomClosed', value => {
    if (!value || typeof room === 'undefined' || typeof selfId === 'undefined' ||
        room !== value.code || selfId !== value.playerId || typeof exitTable !== 'function') return;
    // The room was already left on the server. Sending leaveRoom again could leave a newly joined table.
    try {
      const saved = JSON.parse(localStorage.getItem('agro_session_v1') || 'null');
      if (saved?.code === value.code && saved.playerId === value.playerId) {
        localStorage.removeItem('agro_session_v1');
      }
    } catch (_) { /* no usable saved session */ }
    exitTable(false);
  });
  socket.on('tournamentDone', value => {
    const result = value && value.champion
      ? '🏆 Турнир завершён! Победитель: ' + value.champion
      : 'Турнир завершён без победителя.';
    if (typeof notify === 'function') notify(result);
    data.mine = null;
    requestList();
  });
  socket.on('connect', () => {
    if (overlay.style.display === 'flex') requestList();
  });
  socket.on('disconnect', () => {
    if (overlay.style.display === 'flex') {
      message = 'Соединение потеряно. Переподключаемся…';
      draw();
    }
  });
  window.AgroTournament = { open, refresh: requestList };
})();
