/* AGROBULL VOICE — room voice chat over peer-to-peer WebRTC. */
(() => {
  'use strict';
  if (typeof socket === 'undefined' || !socket || !window.RTCPeerConnection || !navigator.mediaDevices) return;

  const STORAGE_KEY = 'agro_voice_vol_v1';
  const JOIN_TIMEOUT_MS = 8000;
  let enabled = false, muted = false, stream = null, config = null;
  let pendingJoin = null, activeRoom = null, activeRequestId = null, resume = null, nextRequestId = 0;
  let roster = [], panelOpen = false, audioContext = null;
  const connections = new Map(), pendingIce = new Map(), audioElements = new Map();
  const speaking = new Map(), peerMuted = new Map(), meters = new Map();
  let volumes = {};
  try { volumes = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}; } catch (_) {}

  const escapeHtml = value => String(value == null ? '' : value).replace(/[&<>"]/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'
  })[char]);

  document.head.insertAdjacentHTML('beforeend',
    '<style>' +
    '#agroVoicePanel{position:fixed;right:12px;top:calc(env(safe-area-inset-top,0px) + 54px);z-index:88;display:none;width:min(310px,88vw);max-height:70vh;overflow:auto;padding:12px;border-radius:16px;background:rgba(16,11,8,.97);border:1px solid #c79a5a88;box-shadow:0 16px 44px #000c;color:#f3e3c3;font:700 12px Inter,sans-serif}' +
    '#agroVoicePanel .voiceRow{display:flex;align-items:center;gap:8px;margin:7px 0;min-height:28px}' +
    '#agroVoicePanel .voiceName{flex:1;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '#agroVoicePanel input[type=range]{width:88px;min-width:60px}' +
    '#agroVoicePanel button{padding:7px 10px;border-radius:9px;border:1px solid #a9803f;background:#2a211a;color:#f3dfb8;font:800 12px Inter,sans-serif}' +
    '#agroVoicePanel button.voiceGo{background:linear-gradient(180deg,#f7d78c,#c28a3c);color:#2b1807}' +
    '#agroVoicePanel .voiceDot{width:9px;height:9px;flex:none;border-radius:50%;background:#4a3a2a}' +
    '#agroVoicePanel .voiceDot.active{background:#4dff9a;box-shadow:0 0 8px #4dff9a}' +
    '</style>'
  );

  const panel = document.createElement('div');
  panel.id = 'agroVoicePanel';
  document.body.append(panel);

  const button = document.createElement('button');
  button.className = 'iconbtn';
  button.title = 'Голосовой чат';
  button.setAttribute('aria-label', 'Голосовой чат');
  button.textContent = '🎙';
  const topRight = document.querySelector('.topright');
  if (topRight) topRight.prepend(button);

  button.onclick = () => {
    panelOpen = !panelOpen;
    panel.style.display = panelOpen ? 'block' : 'none';
    render();
  };

  function selfId() {
    return config && config.self != null ? String(config.self) :
      (typeof window.selfId !== 'undefined' ? String(window.selfId) : '');
  }

  function playerName(id) {
    const player = roster.find(item => String(item.id) === String(id));
    return player && player.name || 'Игрок';
  }

  function render() {
    button.textContent = enabled && muted ? '🔇' : '🎙';
    if (!panelOpen) return;
    const others = roster.filter(player => String(player.id) !== selfId());
    let html = '<div style="display:flex;gap:6px;align-items:center;margin-bottom:8px">' +
      '<b style="flex:1;font-size:13px">Голосовой чат</b>' +
      (enabled ? '<button id="agroVoiceMute">' + (muted ? '🔇 Включить' : '🎙 Выключить') + '</button>' : '') +
      '</div>';

    html += enabled
      ? '<button id="agroVoiceLeave" style="width:100%">Выйти из голоса</button>'
      : pendingJoin
        ? '<div role="status" style="margin:8px 0">' +
          (pendingJoin.sent ? 'Сервер подтверждает вход…' : 'Запрашиваем микрофон…') + '</div>' +
          '<button id="agroVoiceLeave" style="width:100%">Отменить вход</button>'
        : '<button class="voiceGo" id="agroVoiceJoin" style="width:100%">' +
          (resume ? ('Вернуться в голос' + (resume.muted ? ' без звука' : '')) : 'Войти в голосовой чат') +
          '</button><div style="opacity:.72;margin-top:7px;font-weight:600">Микрофон запрашивается только после нажатия.</div>';

    if (!others.length) {
      html += '<div style="opacity:.7;margin-top:9px">В комнате пока нет других игроков.</div>';
    }

    html += others.map(player => {
      const id = String(player.id);
      const connected = connections.has(id) && audioElements.has(id);
      const value = volumes[player.name] == null ? 100 : Number(volumes[player.name]);
      return '<div class="voiceRow"><span class="voiceDot ' + (speaking.get(id) ? 'active' : '') + '"></span>' +
        '<span class="voiceName">' + escapeHtml(player.name) + ' ' + (peerMuted.get(id) ? '🔇' : '') + '</span>' +
        (connected
          ? '<input type="range" min="0" max="100" value="' + Math.max(0, Math.min(100, value)) + '" data-peer="' + escapeHtml(id) + '" aria-label="Громкость игрока">'
          : '<small style="opacity:.6">не в голосе</small>') +
        '</div>';
    }).join('');

    panel.innerHTML = html;
    const joinButton = panel.querySelector('#agroVoiceJoin');
    const leaveButton = panel.querySelector('#agroVoiceLeave');
    const muteButton = panel.querySelector('#agroVoiceMute');
    if (joinButton) joinButton.onclick = joinVoice;
    if (leaveButton) leaveButton.onclick = leaveVoice;
    if (muteButton) muteButton.onclick = toggleMute;

    panel.querySelectorAll('input[data-peer]').forEach(input => {
      input.oninput = () => {
        const id = input.dataset.peer, value = Number(input.value);
        volumes[playerName(id)] = value;
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(volumes)); } catch (_) {}
        const audio = audioElements.get(id);
        if (audio) audio.volume = value / 100;
      };
    });
  }

  const roomCode = () => typeof room === 'undefined' || room == null ? null : String(room);
  const accountReady = () => !window.AgroAccountReady || window.AgroAccountReady();
  const sameRoom = request => request.room === roomCode();
  const inform = message => { if (typeof notify === 'function') notify(message); };

  function stopTracks(mediaStream) {
    if (!mediaStream) return;
    for (const track of mediaStream.getTracks()) {
      try { track.stop(); } catch (_) {}
    }
  }

  async function joinVoice() {
    if (enabled || pendingJoin || !socket.connected) return;
    if (typeof room !== 'undefined' && !roomCode()) { inform('Сначала войди в комнату'); return; }
    if (!accountReady()) { inform('Для голосового чата войди в аккаунт'); return; }
    if (!window.isSecureContext && location.hostname !== 'localhost') {
      inform('Для микрофона нужен HTTPS.');
      return;
    }
    const request = { id: ++nextRequestId, room: roomCode(), sent: false, timer: null };
    pendingJoin = request;
    render();
    let acquired;
    try {
      // Request from the button gesture, but don't transmit/start meters before approval.
      acquired = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
    } catch (_) {
      if (pendingJoin !== request) return;
      resetVoice({ tellServer: false, keepResume: true });
      inform('Нет доступа к микрофону — разреши его в настройках браузера.');
      return;
    }
    if (pendingJoin !== request || !socket.connected || !sameRoom(request) || !accountReady()) {
      stopTracks(acquired);
      if (pendingJoin === request) resetVoice({ tellServer: false, keepResume: true });
      return;
    }

    stream = acquired;
    stream.getAudioTracks().forEach(track => {
      track.enabled = false;
      track.addEventListener?.('ended', () => {
        if (stream !== acquired) return;
        leaveVoice();
        inform('Микрофон отключён.');
      }, { once: true });
    });
    request.sent = true;
    request.timer = setTimeout(() => {
      if (pendingJoin !== request) return;
      resetVoice({ tellServer: true, keepResume: true });
      inform('Сервер не подтвердил вход в голосовой чат. Попробуй ещё раз.');
    }, JOIN_TIMEOUT_MS);
    render();
    try { socket.emit('voiceJoin', { requestId: request.id }); }
    catch (_) {
      resetVoice({ tellServer: true, keepResume: true });
      inform('Не удалось подключиться к голосовому чату.');
    }
  }

  function resetVoice({ tellServer = true, keepResume = false } = {}) {
    const leaveRequestId = activeRequestId ?? (pendingJoin?.sent ? pendingJoin.id : null);
    if (pendingJoin?.timer != null) clearTimeout(pendingJoin.timer);
    pendingJoin = null;
    if (!keepResume) resume = null;
    config = null;
    activeRoom = null;
    activeRequestId = null;
    enabled = false;
    muted = false;
    const oldStream = stream;
    stream = null;
    stopTracks(oldStream);
    closeAllConnections();
    // Closing the graph releases nodes even on repeated joins or permission races.
    if (audioContext) {
      const oldContext = audioContext;
      audioContext = null;
      try { oldContext.close()?.catch(() => {}); } catch (_) {}
    }
    if (leaveRequestId != null && tellServer && socket.connected) {
      try { socket.emit('voiceLeave', { requestId: leaveRequestId }); } catch (_) {}
    }
    render();
  }

  function leaveVoice() { resetVoice(); }

  function toggleMute() {
    if (!enabled || !stream) return;
    muted = !muted;
    stream.getAudioTracks().forEach(track => { track.enabled = !muted; });
    socket.emit('voiceMute', { muted });
    render();
  }

  function stopMeter(id) {
    const meter = meters.get(id);
    if (!meter) return;
    clearInterval(meter.timer);
    try { meter.source.disconnect(); } catch (_) {}
    try { meter.analyser.disconnect(); } catch (_) {}
    meters.delete(id);
  }

  function closeAllConnections() {
    Array.from(connections.keys()).forEach(id => dropPeer(id, false));
    Array.from(meters.keys()).forEach(stopMeter);
    pendingIce.clear();
    speaking.clear();
    peerMuted.clear();
  }

  const currentPeer = (id, connection) => enabled && connections.get(id) === connection;

  function connectPeer(id) {
    id = String(id);
    if (connections.has(id) || !stream || !config) return;
    const pc = new RTCPeerConnection({ iceServers: config.iceServers || [] });
    connections.set(id, pc);
    pendingIce.set(id, []);
    stream.getTracks().forEach(track => pc.addTrack(track, stream));

    pc.onicecandidate = event => {
      if (currentPeer(id, pc) && event.candidate) socket.emit('voiceSignal', { to: id, data: { candidate: event.candidate } });
    };
    pc.ontrack = event => {
      const remoteStream = event.streams && event.streams[0];
      if (currentPeer(id, pc) && remoteStream) attachAudio(id, remoteStream);
    };
    pc.onconnectionstatechange = () => {
      if (!currentPeer(id, pc)) return;
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') dropPeer(id);
      else render();
    };

    if (String(config.self) < id) createOffer(id, pc);
    render();
  }

  async function createOffer(id, pc) {
    try {
      const offer = await pc.createOffer();
      if (!currentPeer(id, pc)) return;
      await pc.setLocalDescription(offer);
      if (currentPeer(id, pc)) socket.emit('voiceSignal', { to: id, data: { description: pc.localDescription } });
    } catch (error) {
      if (!currentPeer(id, pc)) return;
      console.warn('[voice] offer failed:', error);
      dropPeer(id);
    }
  }

  function dropPeer(id, refresh = true) {
    id = String(id);
    const pc = connections.get(id);
    if (pc) {
      pc.onicecandidate = pc.ontrack = pc.onconnectionstatechange = null;
      try { pc.close(); } catch (_) {}
    }
    connections.delete(id);
    pendingIce.delete(id);
    speaking.delete(id);
    peerMuted.delete(id);
    const audio = audioElements.get(id);
    if (audio) {
      audio.srcObject = null;
      audio.remove();
    }
    audioElements.delete(id);
    stopMeter(id);
    if (refresh) render();
  }

  function attachAudio(id, mediaStream) {
    id = String(id);
    let audio = audioElements.get(id);
    if (!audio) {
      audio = document.createElement('audio');
      audio.autoplay = true;
      audio.playsInline = true;
      audio.setAttribute('data-agro-voice-peer', id);
      document.body.append(audio);
      audioElements.set(id, audio);
    }
    audio.srcObject = mediaStream;
    const volume = volumes[playerName(id)] == null ? 100 : Number(volumes[playerName(id)]);
    audio.volume = Math.max(0, Math.min(1, volume / 100));
    audio.play().catch(() => {});
    startMeter(mediaStream, id);
    render();
  }

  function startMeter(mediaStream, id) {
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      audioContext = audioContext || new AudioContextClass();
      stopMeter(id);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 512;
      const source = audioContext.createMediaStreamSource(mediaStream);
      source.connect(analyser);
      const buffer = new Uint8Array(analyser.fftSize);
      const timer = setInterval(() => {
        analyser.getByteTimeDomainData(buffer);
        let sum = 0;
        for (const sample of buffer) sum += (sample - 128) * (sample - 128);
        const active = Math.sqrt(sum / buffer.length) > 6 && !(id === '__self' && muted);
        if (speaking.get(id) !== active) {
          speaking.set(id, active);
          render();
        }
      }, 150);
      meters.set(id, { source, analyser, timer });
    } catch (error) {
      console.warn('[voice] audio meter unavailable:', error);
    }
  }

  async function handleSignal(event) {
    if (!enabled || !event || !event.from || !event.data) return;
    const id = String(event.from);
    if (!connections.has(id)) connectPeer(id);
    const pc = connections.get(id);
    if (!pc) return;

    try {
      const description = event.data.description;
      const candidate = event.data.candidate;
      if (description) {
        await pc.setRemoteDescription(description);
        if (!currentPeer(id, pc)) return;
        const queued = pendingIce.get(id) || [];
        for (const item of queued) {
          try { await pc.addIceCandidate(item); } catch (_) {}
          if (!currentPeer(id, pc)) return;
        }
        pendingIce.set(id, []);
        if (description.type === 'offer') {
          const answer = await pc.createAnswer();
          if (!currentPeer(id, pc)) return;
          await pc.setLocalDescription(answer);
          if (currentPeer(id, pc)) socket.emit('voiceSignal', { to: id, data: { description: pc.localDescription } });
        }
      } else if (candidate) {
        if (pc.remoteDescription) await pc.addIceCandidate(candidate);
        else {
          const queued = pendingIce.get(id) || [];
          if (queued.length < 64) queued.push(candidate);
          pendingIce.set(id, queued);
        }
      }
    } catch (error) {
      if (currentPeer(id, pc)) console.warn('[voice] signalling error:', error);
    }
  }

  socket.on('authOut', () => exitRoom());
  socket.on('voiceConfig', data => {
    const request = pendingJoin;
    if (!request?.sent || !stream || data?.requestId !== request.id) return;
    if (!socket.connected || !sameRoom(request) || !accountReady() ||
        !data || data.self == null || !Array.isArray(data.peers)) {
      resetVoice({ tellServer: true, keepResume: true });
      return;
    }
    clearTimeout(request.timer);
    pendingJoin = null;
    config = data;
    activeRoom = request.room;
    activeRequestId = request.id;
    muted = !!resume?.muted;
    resume = null;
    enabled = true;
    stream.getAudioTracks().forEach(track => { track.enabled = !muted; });
    if (muted) socket.emit('voiceMute', { muted: true });
    startMeter(stream, '__self');
    if (audioContext?.state === 'suspended') audioContext.resume().catch(() => {});
    data.peers.forEach(connectPeer);
    render();
  });
  socket.on('voicePeerJoined', event => {
    if (enabled && event && event.id != null) connectPeer(event.id);
  });
  socket.on('voicePeerLeft', event => { if (event && event.id != null) dropPeer(event.id); });
  socket.on('voiceMuted', event => {
    if (enabled && event && event.id != null) {
      peerMuted.set(String(event.id), !!event.muted);
      render();
    }
  });
  socket.on('voiceSignal', handleSignal);
  socket.on('voiceError', event => {
    const relevant = pendingJoin?.id ?? activeRequestId;
    if (relevant == null || (event?.requestId != null && event.requestId !== relevant)) return;
    resetVoice({ tellServer: false, keepResume: true });
    inform(event && event.message || 'Голосовой чат недоступен.');
  });
  socket.on('voiceForceLeave', event => {
    const relevant = pendingJoin?.id ?? activeRequestId;
    if (relevant != null && (event?.requestId == null || event.requestId === relevant)) {
      resetVoice({ tellServer: false });
    }
  });
  function exitRoom(tellServer = true) {
    panelOpen = false;
    panel.style.display = 'none';
    roster = [];
    resetVoice({ tellServer });
  }
  // Includes modes that emit leaveRoom from dynamically created buttons.
  if (typeof socket.onAnyOutgoing === 'function') {
    socket.onAnyOutgoing(event => { if (event === 'leaveRoom') exitRoom(false); });
  } else {
    for (const selector of ['#leaveBtn', '#resultBack']) {
      document.querySelector(selector)?.addEventListener('click', () => exitRoom());
    }
  }
  for (const event of ['rejoinFailed', 'replaced', 'kicked']) socket.on(event, () => exitRoom());
  socket.on('quickMatchCancelled', data => {
    if (data?.roomCode && [activeRoom, pendingJoin?.room].includes(data.roomCode)) exitRoom(false);
  });
  window.addEventListener('pagehide', () => exitRoom());

  function updateRoster(data) {
    if (data && Array.isArray(data.players)) {
      roster = data.players;
      render();
    }
  }
  socket.on('lobby', updateRoster);
  socket.on('gameState', updateRoster);
  socket.on('diceState', updateRoster);
  socket.on('pokerState', updateRoster);

  socket.on('joined', data => {
    const nextRoom = data?.roomCode == null ? roomCode() : String(data.roomCode);
    if (pendingJoin && (!data?.rejoined || pendingJoin.room !== nextRoom)) resetVoice();
    if (enabled && (!data?.rejoined || activeRoom !== nextRoom)) resetVoice();
    if (data?.rejoined && resume && resume.room === nextRoom) {
      // A reconnect never requests audio by itself. It offers the explicit button.
      panelOpen = true;
      panel.style.display = 'block';
    } else if (resume) {
      resume = null;
    }
    render();
  });
  socket.on('disconnect', () => {
    if (enabled) resume = { room: activeRoom, muted };
    resetVoice({ tellServer: false, keepResume: true });
  });

  document.addEventListener('pointerdown', () => {
    audioElements.forEach(audio => audio.play().catch(() => {}));
  }, { passive: true });

  window.AgroVoice = { join: joinVoice, leave: leaveVoice, mute: toggleMute };
})();
