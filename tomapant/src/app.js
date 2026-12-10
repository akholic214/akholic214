/* Țomapant application: transport, host game loop, guest mirror, robot players, UI. */
(function () {
  'use strict';
  var E = window.TomapantEngine;
  var CATS = E.CATEGORIES;
  var PROTOCOL_VERSION = 1;
  var PEER_PREFIX = 'tomapant-ro-';
  var MAX_PLAYERS = 5;
  var START_DELAY = 3500; // letter draw before the round clock starts
  var LS_NAME = 'tomapant_nume';
  var LS_AVATAR = 'tomapant_avatar';
  var LS_ACCEPTED = 'tomapant_cuvinte_acceptate';
  var LS_MUTE = 'tomapant_mut';
  var SS_SESSION = 'tomapant_sesiune';
  var CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  var AVATARS = ['🦊', '🐻', '🐼', '🐸', '🦁', '🐯', '🐨', '🐷', '🐵', '🦄', '🐙', '🦉', '🐧', '🐝', '🐢', '🦖', '🐳', '🦋', '🐱', '🐶'];
  var REACTIONS = ['👏', '😂', '😱', '🤔', '🔥', '😭'];
  var BOT_NAMES = ['Robi', 'Bibi', 'Tic', 'Tac'];
  var BOT_LEVELS = {
    usor: { fill: 0.5, pace: 0.92, gata: false },
    mediu: { fill: 0.72, pace: 0.68, gata: true, gataMin: 0.75, gataMax: 0.95 },
    greu: { fill: 0.93, pace: 0.38, gata: true, gataMin: 0.42, gataMax: 0.6 }
  };
  var SETTING_OPTIONS = {
    round: [[60, '60 s'], [90, '90 s'], [120, '120 s'], [180, '180 s']],
    grace: [[5, '5'], [10, '10'], [15, '15'], [20, '20']],
    rounds: [[5, '5'], [10, '10'], [15, '15'], ['all', 'Toate literele']],
    bot: [['usor', 'Ușor'], ['mediu', 'Mediu'], ['greu', 'Greu']]
  };
  var params = new URLSearchParams(location.search);
  var TRANSPORT_KIND = params.get('transport') === 'local' ? 'local' : 'peer';
  var TEST_MODE = TRANSPORT_KIND === 'local' || !!params.get('peerserver');
  var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- small helpers ---------- */
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function show(node, on) { if (node) node.style.display = on ? '' : 'none'; }
  function now() { return Date.now(); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function plural(n, one, many) { return n === 1 ? one : many; }
  function randomCode() {
    var arr = new Uint32Array(5); crypto.getRandomValues(arr);
    var s = ''; for (var i = 0; i < 5; i++) s += CODE_ALPHABET[arr[i] % CODE_ALPHABET.length];
    return s;
  }
  function randomIndex(n) { var a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } }
  function ssGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function ssSet(k, v) { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) { /* ignore */ } }
  function fmtTime(ms) { var s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function catById(id) { for (var i = 0; i < CATS.length; i++) if (CATS[i].id === id) return CATS[i]; return null; }
  function joinNames(names) {
    if (names.length <= 1) return names.join('');
    return names.slice(0, -1).join(', ') + ' și ' + names[names.length - 1];
  }
  function countFilled(a) { var n = 0; CATS.forEach(function (c) { if (a && E.normalise(a[c.id] || '')) n++; }); return n; }
  /* One bit per rubric: which ones have something written in them. */
  function maskOf(a) { var m = 0; CATS.forEach(function (c, i) { if (a && E.normalise(a[c.id] || '')) m |= (1 << i); }); return m; }

  var toastTimer = null;
  function toast(msg) {
    var t = $('toast'); t.textContent = msg; show(t, true);
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { show(t, false); }, 2600);
  }
  function openDialog(dlg) {
    if (typeof dlg.showModal === 'function') { try { dlg.showModal(); return true; } catch (e) { return false; } }
    return false;
  }
  function closeDialog(dlg) { if (typeof dlg.close === 'function') { try { dlg.close(); return; } catch (e) { /* fall through */ } } dlg.removeAttribute('open'); }

  /* ---------- library ---------- */
  var LIB = E.buildLibrary(window.TOMAPANT_DATA || {});
  window.__tomapantLibraryBuildMs = LIB.__buildMs;

  /* ---------- accepted words (device memory) ---------- */
  var deviceAccepted = {};
  (function loadAccepted() {
    try { var raw = lsGet(LS_ACCEPTED); if (raw) deviceAccepted = JSON.parse(raw) || {}; } catch (e) { deviceAccepted = {}; }
  })();
  function rememberAccepted(cat, key) {
    if (!deviceAccepted[cat]) deviceAccepted[cat] = [];
    if (deviceAccepted[cat].indexOf(key) < 0) { deviceAccepted[cat].push(key); lsSet(LS_ACCEPTED, JSON.stringify(deviceAccepted)); }
  }

  /* ---------- sound, vibration, wake lock ---------- */
  var muted = lsGet(LS_MUTE) === '1';
  var audioCtx = null;
  function unlockAudio() {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
    } catch (e) { /* no audio */ }
  }
  document.addEventListener('pointerdown', unlockAudio, { passive: true });
  document.addEventListener('keydown', unlockAudio);
  function tone(freq, delay, dur, type, gain) {
    if (muted) return;
    try {
      unlockAudio(); if (!audioCtx) return;
      var t0 = audioCtx.currentTime + (delay || 0);
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain || 0.08, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(audioCtx.destination); o.start(t0); o.stop(t0 + dur + 0.02);
    } catch (e) { /* no audio */ }
  }
  var sfx = {
    tick: function () { tone(880, 0, 0.12, 'sine', 0.08); },
    spin: function () { tone(420 + Math.random() * 260, 0, 0.05, 'square', 0.025); },
    land: function () { tone(523, 0, 0.14, 'triangle', 0.1); tone(784, 0.1, 0.22, 'triangle', 0.1); },
    go: function () { tone(1047, 0, 0.25, 'triangle', 0.1); },
    gata: function () { tone(1319, 0, 0.5, 'sine', 0.12); tone(1568, 0.02, 0.6, 'sine', 0.06); },
    alarm: function () { tone(988, 0, 0.12, 'square', 0.05); tone(988, 0.18, 0.12, 'square', 0.05); },
    ding: function (i) { tone(520 + i * 70, 0, 0.14, 'triangle', 0.07); },
    total: function () { tone(659, 0, 0.12, 'triangle', 0.09); tone(880, 0.1, 0.12, 'triangle', 0.09); tone(1175, 0.2, 0.3, 'triangle', 0.09); },
    win: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, i * 0.11, 0.3, 'triangle', 0.1); }); },
    lose: function () { tone(392, 0, 0.25, 'sine', 0.08); tone(330, 0.2, 0.4, 'sine', 0.08); },
    pop: function () { tone(700, 0, 0.08, 'sine', 0.06); }
  };
  function vibrate(pattern) { try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) { /* ignore */ } }
  var wakeLock = null;
  function requestWakeLock() {
    try { if (navigator.wakeLock && !wakeLock) navigator.wakeLock.request('screen').then(function (l) { wakeLock = l; l.addEventListener('release', function () { wakeLock = null; }); }).catch(function () { }); } catch (e) { /* ignore */ }
  }
  function releaseWakeLock() { try { if (wakeLock) wakeLock.release(); } catch (e) { /* ignore */ } wakeLock = null; }
  function updateMuteButton() { $('btn-mute').textContent = muted ? '🔕' : '🔔'; $('btn-mute').setAttribute('aria-label', muted ? 'Pornește sunetul' : 'Oprește sunetul'); }

  /* ---------- transport layer ----------
   * A transport exposes:
   *   host(code) -> Promise<{ onConnection(fn), ensure(), close() }>
   *   join(code) -> Promise<conn>
   * A conn exposes: send(obj), onMessage(fn), onClose(fn), close(), open (bool), id
   */
  function makeConn(id, sendImpl, closeImpl) {
    var handlers = { msg: [], close: [] };
    var conn = {
      id: id, open: true,
      send: function (obj) { if (conn.open && !conn._muted) { try { sendImpl(obj); } catch (e) { /* dropped */ } } },
      onMessage: function (fn) { handlers.msg.push(fn); },
      onClose: function (fn) { handlers.close.push(fn); },
      _deliver: function (obj) { if (conn._muted) return; handlers.msg.forEach(function (fn) { fn(obj); }); },
      _closed: function () { if (!conn.open) return; conn.open = false; handlers.close.forEach(function (fn) { fn(); }); },
      close: function () { try { closeImpl(); } catch (e) { /* ignore */ } conn._closed(); }
    };
    return conn;
  }

  var PeerTransport = {
    _errorInfo: function (err) {
      var type = err && err.type;
      if (type === 'peer-unavailable') return { code: 'no-room', message: 'Camera nu există sau gazda nu mai e conectată' };
      if (type === 'network' || type === 'server-error' || type === 'socket-error' || type === 'socket-closed') return { code: 'offline', message: 'Nu există conexiune la internet sau serverul de conectare nu răspunde.' };
      if (type === 'webrtc' || type === 'disconnected') return { code: 'blocked', message: 'Conexiunea directă între telefoane e blocată de rețea. Încercați amândoi pe Wi-Fi.' };
      if (type === 'browser-incompatible') return { code: 'browser', message: 'Browserul acesta nu suportă conexiuni directe. Încearcă Safari, Chrome sau Firefox.' };
      return { code: 'unknown', message: 'Nu s-a putut face conexiunea. Verifică internetul și încearcă din nou.' };
    },
    _newPeer: function (id) {
      var opts = {
        debug: 0,
        config: {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:global.stun.twilio.com:3478' },
            // The PeerJS project's own free relay (the library default). The phones try a straight link first;
            // when the network does not allow one, the messages pass through this relay instead.
            { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' }
          ]
        }
      };
      // Test-only: a signalling server on this machine (?peerserver=127.0.0.1:9000), optionally with a local relay
      // (?turn=127.0.0.1:3478) and the straight link switched off (?relayonly=1).
      var ps = params.get('peerserver');
      if (ps && /^(127\.0\.0\.1|localhost):\d+$/.test(ps)) {
        opts.host = ps.split(':')[0]; opts.port = +ps.split(':')[1]; opts.path = '/'; opts.secure = false; opts.config = { iceServers: [] };
        var turn = params.get('turn');
        if (turn && /^(127\.0\.0\.1|localhost):\d+$/.test(turn)) {
          opts.config.iceServers = [{ urls: 'turn:' + turn, username: 'test', credential: 'test' }];
          if (params.get('relayonly')) opts.config.iceTransportPolicy = 'relay';
        }
      }
      return new window.Peer(id, opts);
    },
    _wrap: function (dc) {
      var conn = makeConn(dc.peer, function (obj) { dc.send(obj); }, function () { dc.close(); });
      dc.on('data', function (d) { conn._deliver(d); });
      dc.on('close', function () { conn._closed(); });
      dc.on('error', function () { conn._closed(); });
      return conn;
    },
    host: function (code) {
      var self = this;
      return new Promise(function (resolve, reject) {
        var peer = self._newPeer(PEER_PREFIX + code.toLowerCase());
        var settled = false;
        var connHandlers = [];
        peer.on('open', function () {
          settled = true;
          resolve({
            onConnection: function (fn) { connHandlers.push(fn); },
            ensure: function () { try { if (peer.disconnected && !peer.destroyed) peer.reconnect(); } catch (e) { /* ignore */ } },
            close: function () { try { peer.destroy(); } catch (e) { /* ignore */ } }
          });
        });
        peer.on('connection', function (dc) {
          dc.on('open', function () { var c = self._wrap(dc); connHandlers.forEach(function (fn) { fn(c); }); });
        });
        peer.on('error', function (err) {
          if (!settled) {
            settled = true;
            try { peer.destroy(); } catch (e) { /* ignore */ }
            var info = self._errorInfo(err);
            if (err && err.type === 'unavailable-id') info = { code: 'unavailable-id', message: 'Codul e ocupat' };
            reject(info);
          }
        });
        peer.on('disconnected', function () { try { if (!peer.destroyed) peer.reconnect(); } catch (e) { /* ignore */ } });
      });
    },
    join: function (code) {
      var self = this;
      return new Promise(function (resolve, reject) {
        var peer = self._newPeer(undefined);
        var settled = false;
        var timer = setTimeout(function () { if (!settled) { settled = true; try { peer.destroy(); } catch (e) { /* ignore */ } reject({ code: 'blocked', message: 'Conexiunea directă între telefoane e blocată de rețea. Încercați amândoi pe Wi-Fi.' }); } }, 20000);
        peer.on('open', function () {
          var dc = peer.connect(PEER_PREFIX + code.toLowerCase(), { reliable: true });
          dc.on('open', function () {
            if (settled) return; settled = true; clearTimeout(timer);
            var conn = self._wrap(dc);
            conn.onClose(function () { try { peer.destroy(); } catch (e) { /* ignore */ } });
            resolve(conn);
          });
          dc.on('error', function (err) { if (!settled) { settled = true; clearTimeout(timer); try { peer.destroy(); } catch (e) { /* ignore */ } reject(self._errorInfo(err)); } });
        });
        peer.on('error', function (err) {
          if (!settled) { settled = true; clearTimeout(timer); try { peer.destroy(); } catch (e) { /* ignore */ } reject(self._errorInfo(err)); }
        });
      });
    }
  };

  /* BroadcastChannel transport for automated tests on one machine (?transport=local). */
  var LocalTransport = {
    _chan: function (code) { return new BroadcastChannel('tomapant-local-' + code.toUpperCase()); },
    host: function (code) {
      var self = this;
      return new Promise(function (resolve) {
        var ch = self._chan(code);
        var connHandlers = [];
        var conns = {};
        ch.onmessage = function (ev) {
          var m = ev.data || {};
          if (m.op === 'connect') {
            var gid = m.from;
            var conn = makeConn(gid, function (obj) { ch.postMessage({ op: 'msg', to: gid, data: obj }); }, function () { ch.postMessage({ op: 'close', to: gid }); });
            conns[gid] = conn;
            ch.postMessage({ op: 'accept', to: gid });
            connHandlers.forEach(function (fn) { fn(conn); });
          } else if (m.op === 'msg' && m.to === 'host' && conns[m.from]) {
            conns[m.from]._deliver(m.data);
          } else if (m.op === 'close' && m.to === 'host' && conns[m.from]) {
            conns[m.from]._closed(); delete conns[m.from];
          }
        };
        resolve({ onConnection: function (fn) { connHandlers.push(fn); }, ensure: function () { }, close: function () { ch.close(); } });
      });
    },
    join: function (code) {
      var self = this;
      return new Promise(function (resolve, reject) {
        var ch = self._chan(code);
        var gid = 'g' + Math.random().toString(36).slice(2, 10);
        var conn = null;
        var timer = setTimeout(function () { ch.close(); reject({ code: 'no-room', message: 'Camera nu există sau gazda nu mai e conectată' }); }, 1500);
        ch.onmessage = function (ev) {
          var m = ev.data || {};
          if (m.op === 'accept' && m.to === gid) {
            clearTimeout(timer);
            conn = makeConn('host', function (obj) { ch.postMessage({ op: 'msg', from: gid, to: 'host', data: obj }); }, function () { ch.postMessage({ op: 'close', from: gid, to: 'host' }); ch.close(); });
            resolve(conn);
          } else if (conn && m.op === 'msg' && m.to === gid) {
            conn._deliver(m.data);
          } else if (conn && m.op === 'close' && m.to === gid) {
            conn._closed(); ch.close();
          }
        };
        ch.postMessage({ op: 'connect', from: gid });
      });
    }
  };
  var transport = TRANSPORT_KIND === 'local' ? LocalTransport : PeerTransport;

  /* ---------- game state ---------- */
  var me = { name: '', id: null, isHost: false, avatar: AVATARS[0] };
  var room = { code: '', server: null, conn: null, conns: {} };
  var state = null;     // full game state (host authoritative, guest mirrored)
  var local = freshLocal();
  function freshLocal() {
    return {
      deadline: 0, closeAt: 0, startAt: 0, started: false, rtt: 0, finished: false, locked: false, answers: {}, filled: 0, mask: 0,
      draftTimer: null, timerInterval: null, lastTickSecond: -1, spinTimer: null, landTimer: null,
      reconnectTimer: null, reconnectUntil: 0, sheetTab: null, myReviews: {}, lastRoundShown: -1,
      hostTimers: {}, pingTimer: null, lastSeen: {}, lastPong: 0, lastBeat: 0, lastHostBeat: 0, disconnectedSince: {},
      closeFallbackTimer: null, finalWaiting: null, reviewAutoTimers: {}, botPlan: {}, lastReaction: 0
    };
  }

  function freshState(settings) {
    return {
      version: 1, phase: 'lobby', solo: false, players: [],
      settings: settings || { roundSeconds: 120, graceSeconds: 10, rounds: 10, hardLetters: false, soloBonus: false, botLevel: 'mediu' },
      roundIndex: -1, totalRounds: 0, lettersUsed: [], rounds: [], accepted: {}
    };
  }

  function currentRound() { return state && state.roundIndex >= 0 ? state.rounds[state.roundIndex] : null; }
  function playerById(id) { if (!state) return null; for (var i = 0; i < state.players.length; i++) if (state.players[i].id === id) return state.players[i]; return null; }
  function playerIndex(id) { if (!state) return 0; for (var i = 0; i < state.players.length; i++) if (state.players[i].id === id) return i; return 0; }
  function playerName(id) { var p = playerById(id); return p ? p.name : '?'; }
  function otherPlayers() { return state ? state.players.filter(function (p) { return p.id !== me.id; }) : []; }
  function grandTotal(pid) { return state ? E.sumTotals(state.rounds, pid) : 0; }
  function hasBots() { return !!state && state.players.some(function (p) { return p.bot; }); }
  function sessionAccepted(cat, key) {
    if (state && state.accepted[cat] && state.accepted[cat].indexOf(key) >= 0) return true;
    return !!(deviceAccepted[cat] && deviceAccepted[cat].indexOf(key) >= 0);
  }
  function avatarNode(pid, size) {
    var p = playerById(pid);
    var n = el('span', 'av pc' + (playerIndex(pid) % 5) + (size ? ' ' + size : ''), p && p.avatar ? p.avatar : '🙂');
    n.setAttribute('aria-hidden', 'true');
    return n;
  }

  /* ---------- persistence (refresh resume) ---------- */
  function saveSession() {
    if (!state) { ssSet(SS_SESSION, null); return; }
    ssSet(SS_SESSION, JSON.stringify({
      role: me.isHost ? 'host' : 'guest', code: room.code, solo: !!state.solo, name: me.name, avatar: me.avatar, playerId: me.id,
      state: me.isHost ? state : null, answers: local.answers, roundIndex: state.roundIndex,
      deadline: local.deadline, closeAt: local.closeAt, startAt: local.startAt, finished: local.finished
    }));
  }
  function loadSession() { try { var raw = ssGet(SS_SESSION); return raw ? JSON.parse(raw) : null; } catch (e) { return null; } }

  /* ---------- messaging ---------- */
  function msg(type, data) { var m = data || {}; m.v = PROTOCOL_VERSION; m.t = type; return m; }
  function sendToHost(type, data) { if (room.conn) room.conn.send(msg(type, data)); }
  function sendTo(pid, type, data) { var c = room.conns[pid]; if (c && c.open) c.send(msg(type, data)); }
  function broadcast(type, data, except) {
    Object.keys(room.conns).forEach(function (pid) { if (pid !== except) sendTo(pid, type, data); });
  }

  /* ---------- screens ---------- */
  function showScreen(name) {
    document.querySelectorAll('.screen').forEach(function (s) { s.classList.toggle('active', s.id === 'screen-' + name); });
    if (name !== 'round') hidePreRound();
    window.scrollTo(0, 0);
    if (name === 'start') releaseWakeLock(); else requestWakeLock();
  }
  function setConnBar(text, isError) {
    var b = $('conn-bar');
    if (!text) { show(b, false); return; }
    b.textContent = text; b.classList.toggle('error', !!isError); show(b, true);
  }

  /* ---------- START SCREEN ---------- */
  function buildAvatarPicker() {
    var box = $('avatar-picker'); box.innerHTML = '';
    var saved = lsGet(LS_AVATAR);
    me.avatar = AVATARS.indexOf(saved) >= 0 ? saved : AVATARS[randomIndex(AVATARS.length)];
    AVATARS.forEach(function (a) {
      var b = el('button', 'avatar-opt', a); b.type = 'button'; b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(a === me.avatar)); b.setAttribute('aria-label', 'Personajul ' + a);
      b.addEventListener('click', function () {
        me.avatar = a; lsSet(LS_AVATAR, a); sfx.pop();
        box.querySelectorAll('.avatar-opt').forEach(function (o) { o.setAttribute('aria-checked', String(o === b)); });
      });
      box.appendChild(b);
    });
    var sel = box.querySelector('[aria-checked="true"]');
    if (sel) setTimeout(function () { box.scrollLeft = Math.max(0, sel.offsetLeft - box.clientWidth / 2 + 24); }, 0);
  }
  function initStart() {
    var saved = lsGet(LS_NAME); if (saved) $('player-name').value = saved;
    var cod = params.get('cod'); if (cod) $('join-code').value = cod.toUpperCase().slice(0, 5);
    buildAvatarPicker();
    $('btn-create').addEventListener('click', createRoom);
    $('btn-solo').addEventListener('click', startSolo);
    $('btn-join').addEventListener('click', function () { joinRoom($('join-code').value); });
    $('join-code').addEventListener('keydown', function (e) { if (e.key === 'Enter') joinRoom($('join-code').value); });
    $('btn-help').addEventListener('click', function () { if (!openDialog($('dlg-help'))) $('dlg-help').setAttribute('open', ''); });
    $('help-close').addEventListener('click', function () { closeDialog($('dlg-help')); });
    $('player-name').addEventListener('keydown', function (e) { if (e.key === 'Enter') { if ($('join-code').value.trim().length === 5) joinRoom($('join-code').value); else createRoom(); } });
    var sess = loadSession();
    if (sess && (sess.code || sess.solo)) {
      show($('btn-resume'), true);
      $('btn-resume').addEventListener('click', function () { resumeSession(sess); });
      if (!cod || String(cod).toUpperCase() === sess.code) { setTimeout(function () { resumeSession(sess); }, 50); return; }
    }
    if (cod && saved) setTimeout(function () { joinRoom(cod); }, 100);
    else if (cod) $('player-name').focus();
  }
  function startError(text) { var n = $('start-error'); n.textContent = text; show(n, !!text); }
  function readName() {
    var n = $('player-name').value.trim().slice(0, 24);
    if (!n) { startError('Scrie-ți numele mai întâi.'); $('player-name').focus(); return null; }
    lsSet(LS_NAME, n); startError(''); return n;
  }

  /* ---------- HOST ---------- */
  function createRoom() {
    var name = readName(); if (!name) return;
    $('btn-create').disabled = true; $('btn-create').textContent = 'Se creează camera...'; startError('');
    hostWithCode(randomCode(), 0).then(function () {
      $('btn-create').textContent = 'Creează o cameră';
      me = { name: name, id: 'p1', isHost: true, avatar: me.avatar };
      state = freshState();
      state.players.push({ id: 'p1', name: name, avatar: me.avatar, connected: true });
      enterLobby();
      saveSession();
    }).catch(function (err) {
      $('btn-create').disabled = false; $('btn-create').textContent = 'Creează o cameră';
      startError(err && err.message ? err.message : 'Nu s-a putut crea camera.');
    });
  }
  /* A game on this device only, against the robot. Needs no network at all. */
  function startSolo() {
    var name = readName(); if (!name) return;
    me = { name: name, id: 'p1', isHost: true, avatar: me.avatar };
    room.code = '';
    state = freshState(); state.solo = true;
    state.players.push({ id: 'p1', name: name, avatar: me.avatar, connected: true });
    hostAddBot();
    startHostHeartbeat();
    enterLobby();
    saveSession();
  }
  function hostAddBot() {
    if (!me.isHost || !state || state.phase !== 'lobby' || state.players.length >= MAX_PLAYERS) return;
    var n = 1; while (playerById('b' + n)) n++;
    var used = state.players.map(function (p) { return p.name; });
    var name = BOT_NAMES.filter(function (b) { return used.indexOf(b) < 0; })[0] || ('Robot ' + n);
    state.players.push({ id: 'b' + n, name: name, avatar: '🤖', bot: true, connected: true });
    broadcast('roster', { players: state.players });
    refreshPlayersUI(); saveSession();
  }
  function hostRemovePlayer(pid) {
    if (!me.isHost || !state || state.phase !== 'lobby' || pid === me.id) return;
    var c = room.conns[pid];
    if (c) {
      sendTo(pid, 'refused', { reason: 'Gazda te-a scos din cameră.', kicked: true });
      delete room.conns[pid];
      setTimeout(function () { try { c.close(); } catch (e) { /* ignore */ } }, 300);
    }
    state.players = state.players.filter(function (p) { return p.id !== pid; });
    broadcast('roster', { players: state.players });
    refreshPlayersUI(); saveSession();
  }
  function startHostHeartbeat() {
    clearInterval(local.hostTimers.heartbeat);
    local.hostTimers.heartbeat = setInterval(hostHeartbeat, 3000);
  }
  function hostWithCode(code, attempt) {
    return transport.host(code).then(function (server) {
      room.code = code; room.server = server;
      server.onConnection(onGuestConnection);
      startHostHeartbeat();
      return server;
    }).catch(function (err) {
      if (err && err.code === 'unavailable-id' && attempt < 8) return hostWithCode(randomCode(), attempt + 1);
      if (err && err.code === 'unavailable-id' && attempt >= 100 && attempt < 108) {
        return new Promise(function (resolve) { setTimeout(resolve, 1500); }).then(function () { return hostWithCode(code, attempt + 1); });
      }
      throw err;
    });
  }
  /* Host heartbeat: a guest that has been silent for 12 seconds is treated as disconnected. */
  function hostHeartbeat() {
    if (!me.isHost || !state) return;
    var t = now();
    if (t - (local.lastHostBeat || t) > 6000) Object.keys(local.lastSeen).forEach(function (pid) { local.lastSeen[pid] = t; }); // this tab was asleep
    local.lastHostBeat = t;
    if (room.server && room.server.ensure) room.server.ensure();
    Object.keys(room.conns).forEach(function (pid) {
      var c = room.conns[pid];
      if (c && c.open && t - (local.lastSeen[pid] || t) > 12000) { try { c.close(); } catch (e) { /* ignore */ } }
    });
    var r = currentRound();
    if (state.phase === 'round' && r && !r.closed && t >= (local.closeAt || local.deadline) + 500) hostCloseRound();
  }

  function onGuestConnection(conn) {
    var pid = null;
    conn.onMessage(function (m) {
      if (!m || m.v !== PROTOCOL_VERSION) return;
      if (m.t === 'hello') { pid = hostHandleHello(conn, m); return; }
      if (!pid) return;
      local.lastSeen[pid] = now();
      hostHandleMessage(pid, m);
    });
    conn.onClose(function () { if (pid) hostGuestClosed(pid, conn); });
  }

  function hostHandleHello(conn, m) {
    var pid = null;
    var existing = m.playerId ? playerById(m.playerId) : null;
    if (existing && existing.bot) existing = null;
    if (!existing && state.phase !== 'lobby') {
      // a player who lost their saved id (new tab, cleared storage) gets their seat back by name
      var wanted = String(m.name || '').trim().toLowerCase();
      for (var i = 1; i < state.players.length; i++) {
        var q = state.players[i];
        if (!q.bot && !q.connected && q.name.trim().toLowerCase() === wanted) { existing = q; break; }
      }
    }
    var avatar = AVATARS.indexOf(m.avatar) >= 0 ? m.avatar : AVATARS[randomIndex(AVATARS.length)];
    if (existing && existing.id !== 'p1') {
      pid = existing.id;
      existing.name = String(m.name || existing.name).slice(0, 24) || existing.name;
      existing.avatar = avatar;
      existing.connected = true;
      delete local.disconnectedSince[pid];
      if (room.conns[pid] && room.conns[pid] !== conn) { try { room.conns[pid].close(); } catch (e) { /* ignore */ } }
    } else {
      if (state.players.length >= MAX_PLAYERS || state.phase !== 'lobby') {
        conn.send(msg('refused', { reason: state.phase !== 'lobby' ? 'Jocul a început deja în această cameră.' : 'Camera e plină (maximum 5 jucători).' }));
        setTimeout(function () { conn.close(); }, 300);
        return null;
      }
      var n = 2; while (playerById('p' + n)) n++;
      pid = 'p' + n;
      state.players.push({ id: pid, name: String(m.name || 'Jucător').slice(0, 24) || 'Jucător', avatar: avatar, connected: true });
      sfx.pop();
    }
    room.conns[pid] = conn;
    local.lastSeen[pid] = now();
    conn.send(msg('welcome', { playerId: pid, state: state, remainingMs: hostRemainingMs(), closeInMs: hostCloseInMs(), startInMs: hostStartInMs() }));
    broadcast('roster', { players: state.players }, pid);
    if (existing && state.phase === 'review') sendTo(pid, 'reviewRequest', { roundIndex: state.roundIndex, items: hostReviewItemsFor(pid) });
    refreshPlayersUI();
    saveSession();
    return pid;
  }

  function hostGuestClosed(pid, conn) {
    if (room.conns[pid] !== conn) return; // replaced by a newer connection
    delete room.conns[pid];
    var p = playerById(pid);
    if (state.phase === 'lobby') {
      // nobody keeps a seat in the lobby: a guest who left is simply removed
      state.players = state.players.filter(function (q) { return q.id !== pid; });
      broadcast('roster', { players: state.players });
      refreshPlayersUI(); saveSession();
      return;
    }
    if (p) p.connected = false;
    local.disconnectedSince[pid] = now();
    broadcast('roster', { players: state.players });
    refreshPlayersUI();
    if (state.phase === 'review') hostScheduleAutoAccept(pid);
    if (state.phase === 'round') hostMaybeAllFinished();
  }

  function hostHandleMessage(pid, m) {
    var r = currentRound();
    switch (m.t) {
      case 'ping': sendTo(pid, 'pong', { ts: m.ts, remainingMs: hostRemainingMs(), closeInMs: hostCloseInMs(), phase: state.phase, roundIndex: state.roundIndex }); break;
      case 'answersDraft':
        if (r && m.roundIndex === state.roundIndex && !r.closed) { r.drafts[pid] = sanitizeAnswers(m.answers); hostBroadcastProgress(); }
        break;
      case 'answersFinal':
        if (r && m.roundIndex === state.roundIndex) {
          r.drafts[pid] = sanitizeAnswers(m.answers);
          if (local.finalWaiting) { local.finalWaiting[pid] = true; hostCheckFinalsComplete(); }
        }
        break;
      case 'finish':
        if (r && m.roundIndex === state.roundIndex && !r.closed) { if (m.answers) r.drafts[pid] = sanitizeAnswers(m.answers); hostBroadcastProgress(); hostPlayerFinished(pid); }
        break;
      case 'reviewDecision':
        if (r && m.roundIndex === state.roundIndex && state.phase === 'review') hostApplyDecisions(pid, m.decisions || []);
        break;
      case 'reaction':
        if (REACTIONS.indexOf(m.emoji) >= 0) { broadcast('reaction', { playerId: pid, emoji: m.emoji }, pid); showReaction(pid, m.emoji); }
        break;
      default: break; // unknown message types are ignored
    }
  }
  function sanitizeAnswers(a) {
    var out = {}; if (!a || typeof a !== 'object') return out;
    CATS.forEach(function (c) { out[c.id] = typeof a[c.id] === 'string' ? a[c.id].slice(0, 60) : ''; });
    return out;
  }
  function hostRemainingMs() { return state && state.phase === 'round' ? Math.max(0, local.deadline - now()) : 0; }
  function hostCloseInMs() { return state && state.phase === 'round' && local.closeAt ? Math.max(0, local.closeAt - now()) : 0; }
  function hostStartInMs() { return state && state.phase === 'round' ? Math.max(0, local.startAt - now()) : 0; }

  /* --- lobby & settings --- */
  function buildSettingsUI() {
    Object.keys(SETTING_OPTIONS).forEach(function (group) {
      var box = document.querySelector('.seg[data-set="' + group + '"]'); box.innerHTML = '';
      SETTING_OPTIONS[group].forEach(function (opt) {
        var lab = el('label');
        var inp = el('input'); inp.type = 'radio'; inp.name = 'set-' + group; inp.value = String(opt[0]); inp.id = 'set-' + group + '-' + opt[0];
        inp.addEventListener('change', function () { if (me.isHost) { sfx.pop(); hostSettingsChanged(); } });
        lab.appendChild(inp); lab.appendChild(el('span', null, opt[1]));
        box.appendChild(lab);
      });
    });
    ['set-hard', 'set-bonus'].forEach(function (id) { $(id).addEventListener('change', function () { if (me.isHost) hostSettingsChanged(); }); });
  }
  function radioValue(group) { var c = document.querySelector('input[name="set-' + group + '"]:checked'); return c ? c.value : null; }
  function setRadio(group, value) { var i = $('set-' + group + '-' + value); if (i) i.checked = true; }
  function readSettings() {
    var rounds = radioValue('rounds') || '10';
    return {
      roundSeconds: +(radioValue('round') || 120), graceSeconds: +(radioValue('grace') || 10), rounds: rounds === 'all' ? 'all' : +rounds,
      hardLetters: $('set-hard').checked, soloBonus: $('set-bonus').checked, botLevel: radioValue('bot') || 'mediu'
    };
  }
  function applySettingsUI(s) {
    setRadio('round', s.roundSeconds); setRadio('grace', s.graceSeconds); setRadio('rounds', s.rounds); setRadio('bot', s.botLevel || 'mediu');
    $('set-hard').checked = !!s.hardLetters; $('set-bonus').checked = !!s.soloBonus;
  }
  function hostSettingsChanged() {
    state.settings = readSettings();
    broadcast('settings', { settings: state.settings });
    updateLobbyNote(); saveSession();
  }
  function plannedRounds(s) {
    var pool = E.letterPool(s.hardLetters).length;
    return s.rounds === 'all' ? pool : Math.min(s.rounds, pool);
  }
  function updateLobbyNote() {
    var s = state.settings; var n = plannedRounds(s);
    var note = '';
    if (s.rounds !== 'all' && n < s.rounds) note = 'Sunt doar ' + n + ' litere disponibile, așa că jocul va avea ' + n + ' runde.';
    else if (s.rounds === 'all') note = 'Jocul va avea ' + n + ' runde, câte una pentru fiecare literă.';
    $('lobby-note').textContent = note; show($('lobby-note'), !!note);
  }
  function shareLink() { return /^https?:$/.test(location.protocol) ? location.origin + location.pathname + '?cod=' + room.code : ''; }
  function enterLobby() {
    var rc = $('room-code'); rc.innerHTML = '';
    String(room.code).split('').forEach(function (ch) { rc.appendChild(el('span', null, ch)); });
    rc.setAttribute('aria-label', 'Codul camerei: ' + String(room.code).split('').join(' '));
    show($('code-card'), !state.solo); show($('solo-card'), !!state.solo);
    show(document.querySelector('#screen-lobby > .reactions'), !state.solo);
    var link = shareLink();
    show($('btn-share-link'), !!link); show($('lobby-link'), !!link);
    $('lobby-link').textContent = link;
    $('btn-share-link').onclick = function () {
      if (navigator.share) navigator.share({ title: 'Țomapant', text: 'Hai să jucăm Țomapant! Codul camerei: ' + room.code, url: link }).catch(function () { });
      else copyText(link, 'Linkul a fost copiat');
    };
    document.querySelectorAll('#settings input').forEach(function (i) { i.disabled = !me.isHost; });
    show($('btn-start'), me.isHost); show($('lobby-guest-wait'), !me.isHost);
    applySettingsUI(state.settings); updateLobbyNote();
    refreshPlayersUI();
    showScreen('lobby');
  }
  function copyText(text, okMsg) {
    var done = function () { toast(okMsg); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
    else { fallbackCopy(text); done(); }
  }
  function fallbackCopy(text) {
    var ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) { /* ignore */ } document.body.removeChild(ta);
  }
  function refreshPlayersUI() {
    if (!state) return;
    var ul = $('lobby-players'); ul.innerHTML = '';
    state.players.forEach(function (p, i) {
      var li = el('li', p.connected ? '' : 'off');
      li.appendChild(avatarNode(p.id));
      li.appendChild(el('span', 'pname', p.name + (p.id === me.id ? ' (tu)' : '')));
      li.appendChild(el('span', 'tag', i === 0 ? 'gazdă' : (p.bot ? 'robot' : (p.connected ? 'conectat' : 'deconectat'))));
      if (me.isHost && p.id !== me.id && state.phase === 'lobby') {
        var k = el('button', 'kick', '✕'); k.type = 'button'; k.setAttribute('aria-label', 'Scoate jucătorul ' + p.name);
        k.addEventListener('click', function () { hostRemovePlayer(p.id); });
        li.appendChild(k);
      }
      ul.appendChild(li);
    });
    var humans = state.players.filter(function (p) { return !p.bot; });
    var others = humans.length - 1;
    var wait = '';
    if (state.solo && others === 0) wait = hasBots() ? 'Gata de joc. Apasă „Începe jocul”.' : 'Adaugă un robot ca să poți începe.';
    else if (others === 0) wait = 'Se așteaptă adversarul...';
    else if (others === 1) wait = 'Conectat cu ' + humans[1].name + '. Mai pot intra încă ' + (MAX_PLAYERS - state.players.length) + ' jucători.';
    else wait = 'Conectat cu ' + joinNames(humans.slice(1).map(function (p) { return p.name; })) + '.';
    $('lobby-wait').textContent = wait;
    show($('btn-add-bot'), me.isHost && state.phase === 'lobby' && state.players.length < MAX_PLAYERS);
    show($('set-bot-row'), hasBots());
    if (me.isHost) $('btn-start').disabled = state.players.filter(function (p) { return p.connected; }).length < 2;
    renderOppStatus();
  }

  /* --- robot players (host only) --- */
  function hostPlanBots() {
    var r = currentRound(); if (!r) return;
    local.botPlan = {};
    var lvl = BOT_LEVELS[state.settings.botLevel] || BOT_LEVELS.mediu;
    var total = state.settings.roundSeconds * 1000;
    state.players.forEach(function (p) {
      if (!p.bot) return;
      if (!r.drafts[p.id]) r.drafts[p.id] = {};
      var steps = [];
      CATS.forEach(function (c) {
        if (r.drafts[p.id][c.id] || Math.random() > lvl.fill) return;
        var pool = E.entriesForLetter(LIB, c.id, r.letter).filter(function (w) { return w.length <= 16; });
        if (!pool.length) return;
        steps.push({ cat: c.id, word: pool[randomIndex(pool.length)] });
      });
      var span = Math.max(9000, total * lvl.pace);
      steps.forEach(function (s) { s.at = local.startAt + 3500 + Math.random() * (span - 3500); });
      steps.sort(function (a, b) { return a.at - b.at; });
      var last = steps.length ? steps[steps.length - 1].at : local.startAt + 5000;
      var finishAt = lvl.gata ? Math.max(last + 1500, local.startAt + total * (lvl.gataMin + Math.random() * (lvl.gataMax - lvl.gataMin))) : 0;
      local.botPlan[p.id] = { steps: steps, finishAt: finishAt };
    });
    clearInterval(local.hostTimers.bots);
    if (Object.keys(local.botPlan).length) local.hostTimers.bots = setInterval(hostBotTick, 500);
  }
  function hostBotTick() {
    var r = currentRound();
    if (!state || state.phase !== 'round' || !r || r.closed) { clearInterval(local.hostTimers.bots); return; }
    var t = now(); var changed = false;
    Object.keys(local.botPlan).forEach(function (pid) {
      var plan = local.botPlan[pid];
      while (plan.steps.length && plan.steps[0].at <= t) { var s = plan.steps.shift(); r.drafts[pid][s.cat] = s.word; changed = true; }
      if (plan.finishAt && t >= plan.finishAt && r.finishedBy.indexOf(pid) < 0 && countFilled(r.drafts[pid]) > 0) {
        plan.finishAt = 0;
        if (changed) { hostBroadcastProgress(); changed = false; }
        hostPlayerFinished(pid);
      }
    });
    if (changed) hostBroadcastProgress();
  }

  /* --- round lifecycle (host) --- */
  function hostStartGame() {
    state.settings = readSettings();
    state.totalRounds = plannedRounds(state.settings);
    if (TEST_MODE && params.get('rounds')) state.totalRounds = Math.max(1, Math.min(state.totalRounds, parseInt(params.get('rounds'), 10) || 1));
    state.rounds = []; state.lettersUsed = []; state.roundIndex = -1; state.accepted = {};
    hostStartRound();
  }
  function hostStartRound() {
    var pool = E.letterPool(state.settings.hardLetters).filter(function (l) { return state.lettersUsed.indexOf(l) < 0; });
    if (!pool.length || state.roundIndex + 1 >= state.totalRounds) { hostGameOver(); return; }
    var letter = pool[randomIndex(pool.length)];
    state.lettersUsed.push(letter);
    state.roundIndex += 1;
    state.rounds.push({ letter: letter, drafts: {}, answers: {}, evals: {}, reviews: {}, scores: null, finishedBy: [], progress: {}, closed: false, autoAccepted: [], closeReason: '' });
    state.phase = 'round';
    local.startAt = now() + START_DELAY;
    local.deadline = local.startAt + state.settings.roundSeconds * 1000;
    local.closeAt = 0;
    hostArmRoundTimers();
    broadcast('roundStart', { roundIndex: state.roundIndex, letter: letter, totalRounds: state.totalRounds, remainingMs: local.deadline - now(), startInMs: START_DELAY, players: state.players, settings: state.settings });
    hostPlanBots();
    beginRoundUI();
    saveSession();
  }
  function hostArmRoundTimers() {
    clearTimeout(local.hostTimers.close);
    local.hostTimers.close = setTimeout(hostCloseRound, Math.max(0, (local.closeAt || local.deadline) - now()));
    clearInterval(local.hostTimers.sync);
    local.hostTimers.sync = setInterval(function () { if (state && state.phase === 'round') broadcast('timeSync', { roundIndex: state.roundIndex, remainingMs: hostRemainingMs(), closeInMs: hostCloseInMs() }); }, 10000);
  }
  function hostBroadcastProgress() {
    var r = currentRound(); if (!r) return;
    var counts = {}, masks = {};
    state.players.forEach(function (p) {
      var a = p.id === me.id ? local.answers : r.drafts[p.id];
      counts[p.id] = countFilled(a); masks[p.id] = maskOf(a);
    });
    r.progress = counts; r.masks = masks;
    broadcast('progress', { roundIndex: state.roundIndex, counts: counts, masks: masks });
    renderOppStatus();
  }
  function hostAllHumansFinished(r) {
    return state.players.every(function (p) { return p.bot || !p.connected || r.finishedBy.indexOf(p.id) >= 0; });
  }
  function hostMaybeAllFinished() {
    var r = currentRound();
    if (r && !r.closed && r.finishedBy.length && hostAllHumansFinished(r)) hostCloseRound();
  }
  function hostPlayerFinished(pid) {
    var r = currentRound(); if (!r || r.closed) return;
    if (r.finishedBy.indexOf(pid) < 0) r.finishedBy.push(pid);
    if (hostAllHumansFinished(r)) { hostCloseRound(); return; }
    if (!local.closeAt) {
      local.closeAt = Math.min(local.deadline, now() + state.settings.graceSeconds * 1000);
      clearTimeout(local.hostTimers.close);
      local.hostTimers.close = setTimeout(hostCloseRound, Math.max(0, local.closeAt - now()));
    }
    broadcast('playerFinished', { roundIndex: state.roundIndex, playerId: pid, closeInMs: Math.max(0, local.closeAt - now()), finishedBy: r.finishedBy });
    onPlayerFinishedUI(pid, Math.max(0, local.closeAt - now()));
    saveSession();
  }
  function hostCloseRound() {
    var r = currentRound(); if (!r || r.closed) return;
    r.closed = true;
    clearTimeout(local.hostTimers.close); clearInterval(local.hostTimers.sync); clearInterval(local.hostTimers.bots);
    r.closeReason = local.closeAt && local.closeAt < local.deadline ? 'gata' : 'timp';
    broadcast('roundClose', { roundIndex: state.roundIndex });
    lockRoundUI();
    r.drafts[me.id] = sanitizeAnswers(local.answers);
    local.finalWaiting = {};
    state.players.forEach(function (p) { if (p.id !== me.id && !p.bot && p.connected) local.finalWaiting[p.id] = false; });
    clearTimeout(local.closeFallbackTimer);
    local.closeFallbackTimer = setTimeout(function () { if (local.finalWaiting) hostEvaluateRound(); }, 3000);
    hostCheckFinalsComplete();
  }
  function hostCheckFinalsComplete() {
    if (!local.finalWaiting) return;
    var pending = Object.keys(local.finalWaiting).filter(function (pid) { return !local.finalWaiting[pid]; });
    if (!pending.length) hostEvaluateRound();
  }
  function hostEvaluateRound() {
    var r = currentRound(); if (!r || r.evals && Object.keys(r.evals).length) { local.finalWaiting = null; return; }
    local.finalWaiting = null; clearTimeout(local.closeFallbackTimer);
    state.players.forEach(function (p) {
      r.answers[p.id] = sanitizeAnswers(r.drafts[p.id] || {});
      r.evals[p.id] = {};
      CATS.forEach(function (c) { r.evals[p.id][c.id] = E.evaluate(LIB, c.id, r.letter, r.answers[p.id][c.id], sessionAccepted); });
    });
    // review items: unknown answers, reviewed by every other player (robots always accept)
    r.reviews = {};
    state.players.forEach(function (p) {
      CATS.forEach(function (c) {
        if (r.evals[p.id][c.id].status === 'unknown') {
          var it = { targetId: p.id, cat: c.id, word: r.answers[p.id][c.id], key: r.evals[p.id][c.id].key, votes: {} };
          state.players.forEach(function (b) { if (b.bot && b.id !== p.id) it.votes[b.id] = true; });
          r.reviews[p.id + ':' + c.id] = it;
        }
      });
    });
    if (Object.keys(r.reviews).length === 0 || hostReviewComplete(r)) { hostFinishScoring(); return; }
    state.phase = 'review';
    state.players.forEach(function (p) { if (p.id !== me.id) sendTo(p.id, 'reviewRequest', { roundIndex: state.roundIndex, items: hostReviewItemsFor(p.id) }); });
    state.players.forEach(function (p) { if (!p.connected && p.id !== me.id) hostScheduleAutoAccept(p.id); });
    enterReviewUI(hostReviewItemsFor(me.id));
    saveSession();
  }
  function hostReviewItemsFor(reviewerId) {
    var r = currentRound(); var items = [];
    Object.keys(r.reviews).forEach(function (k) {
      var it = r.reviews[k];
      if (it.targetId !== reviewerId) items.push({ targetId: it.targetId, targetName: playerName(it.targetId), cat: it.cat, word: it.word, decided: it.votes[reviewerId] });
    });
    return items;
  }
  function hostApplyDecisions(reviewerId, decisions) {
    var r = currentRound(); if (!r || state.phase !== 'review') return;
    decisions.forEach(function (d) {
      var it = r.reviews[d.targetId + ':' + d.cat];
      if (it && it.targetId !== reviewerId && typeof d.accept === 'boolean' && it.votes[reviewerId] == null) it.votes[reviewerId] = d.accept;
    });
    hostCheckReviewComplete();
  }
  function hostReviewersFor(targetId) { return state.players.filter(function (p) { return p.id !== targetId; }).map(function (p) { return p.id; }); }
  function hostReviewComplete(r) {
    return Object.keys(r.reviews).every(function (k) {
      var it = r.reviews[k];
      return hostReviewersFor(it.targetId).every(function (rid) { return it.votes[rid] != null; });
    });
  }
  function hostCheckReviewComplete() {
    var r = currentRound();
    if (hostReviewComplete(r)) hostFinishScoring();
    else { broadcast('reviewProgress', { roundIndex: state.roundIndex }); saveSession(); }
  }
  function hostScheduleAutoAccept(pid) {
    clearTimeout(local.reviewAutoTimers[pid]);
    var since = local.disconnectedSince[pid] || now();
    var wait = Math.max(0, since + 60000 - now());
    local.reviewAutoTimers[pid] = setTimeout(function () {
      var r = currentRound(); if (!r || state.phase !== 'review') return;
      var p = playerById(pid); if (!p || p.connected) return;
      var changed = false;
      Object.keys(r.reviews).forEach(function (k) {
        var it = r.reviews[k];
        if (it.targetId !== pid && it.votes[pid] == null) { it.votes[pid] = true; changed = true; }
      });
      if (changed) { r.autoAccepted.push(pid); hostCheckReviewComplete(); }
    }, wait);
  }
  function hostFinishScoring() {
    var r = currentRound();
    Object.keys(local.reviewAutoTimers).forEach(function (k) { clearTimeout(local.reviewAutoTimers[k]); });
    // apply review outcomes
    Object.keys(r.reviews).forEach(function (k) {
      var it = r.reviews[k];
      var reviewers = hostReviewersFor(it.targetId);
      var acc = reviewers.filter(function (rid) { return it.votes[rid] === true; });
      var rej = reviewers.filter(function (rid) { return it.votes[rid] === false; });
      var ev = r.evals[it.targetId][it.cat];
      if (acc.length >= rej.length) {
        ev.status = 'valid'; ev.reason = 'acceptat de ' + joinNames(acc.map(playerName));
        if (!state.accepted[it.cat]) state.accepted[it.cat] = [];
        if (state.accepted[it.cat].indexOf(it.key) < 0) state.accepted[it.cat].push(it.key);
      } else {
        ev.status = 'rejected'; ev.reason = 'respins de ' + joinNames(rej.map(playerName));
      }
    });
    var scores = E.scoreRound(r.evals, { soloBonus: !!state.settings.soloBonus });
    Object.keys(scores).forEach(function (pid) {
      CATS.forEach(function (c) {
        var cell = scores[pid].cells[c.id]; var ev = r.evals[pid][c.id];
        cell.word = r.answers[pid][c.id] || '';
        cell.reason = ev.reason + (cell.shared ? (ev.reason ? ', ' : '') + 'același răspuns' : '') + (cell.points === 15 ? ', singurul răspuns bun' : '');
      });
    });
    r.scores = scores;
    state.phase = 'results';
    r.note = r.autoAccepted.length ? 'Cuvintele de verificat de ' + joinNames(r.autoAccepted.map(playerName)) + ' au fost acceptate automat, pentru că jucătorul nu a mai fost conectat.' : '';
    broadcast('roundResult', { roundIndex: state.roundIndex, round: r, accepted: state.accepted, players: state.players });
    enterResultsUI();
    saveSession();
  }
  function hostNextRound() {
    if (state.phase !== 'results') return;
    if (state.roundIndex + 1 >= state.totalRounds) hostGameOver(); else hostStartRound();
  }
  function hostGameOver() {
    state.phase = 'gameover';
    broadcast('gameOver', { state: state });
    enterGameOverUI();
    saveSession();
  }
  function hostRematch() {
    var settings = state.settings, players = state.players, solo = state.solo;
    state = freshState(settings); state.players = players; state.solo = solo;
    broadcast('rematch', { state: state });
    hostStartGame();
  }

  /* ---------- GUEST ---------- */
  function joinRoom(codeRaw) {
    var name = readName(); if (!name) return;
    var code = (codeRaw || '').trim().toUpperCase().replace(/\s+/g, '');
    if (code.length !== 5) { startError('Codul camerei are 5 caractere.'); return; }
    $('btn-join').disabled = true; $('btn-join').textContent = 'Se conectează...'; startError('');
    $('join-code').value = code;
    transport.join(code).then(function (conn) {
      $('btn-join').textContent = 'Intră într-o cameră';
      me = { name: name, id: me.id && !me.isHost ? me.id : null, isHost: false, avatar: me.avatar };
      room.code = code; room.conn = conn;
      attachGuestConn(conn);
      conn.send(msg('hello', { name: name, avatar: me.avatar, playerId: me.id }));
    }).catch(function (err) {
      $('btn-join').disabled = false; $('btn-join').textContent = 'Intră într-o cameră';
      startError(err && err.message ? err.message : 'Nu s-a putut intra în cameră.');
    });
  }
  function attachGuestConn(conn) {
    conn.onMessage(guestHandleMessage);
    conn.onClose(function () { if (room.conn === conn) guestLostConnection(); });
    clearInterval(local.pingTimer);
    local.lastPong = now(); local.lastBeat = now();
    local.pingTimer = setInterval(function () {
      var t = now();
      if (t - local.lastBeat > 6000) local.lastPong = t; // this tab was asleep, give the link a fresh chance
      local.lastBeat = t;
      if (room.conn && t - local.lastPong > 12000) { try { room.conn.close(); } catch (e) { /* ignore */ } return; }
      sendToHost('ping', { ts: t });
    }, 3000);
    sendToHost('ping', { ts: now() });
  }
  function guestLostConnection() {
    room.conn = null;
    if (!state || state.phase === 'gameover') { if (state) setConnBar('Gazda a închis camera.', true); return; }
    setConnBar('Conexiunea s-a întrerupt. Se încearcă reconectarea...');
    local.reconnectUntil = now() + 600000;
    clearTimeout(local.reconnectTimer);
    local.reconnectTimer = setTimeout(guestTryReconnect, 2000);
  }
  function guestTryReconnect() {
    clearTimeout(local.reconnectTimer);
    if (room.conn || !room.code) return;
    if (now() > local.reconnectUntil) { setConnBar('Camera nu există sau gazda nu mai e conectată. Atinge aici ca să încerci din nou.', true); return; }
    transport.join(room.code).then(function (conn) {
      room.conn = conn; attachGuestConn(conn);
      conn.send(msg('hello', { name: me.name, avatar: me.avatar, playerId: me.id }));
    }).catch(function () {
      local.reconnectTimer = setTimeout(guestTryReconnect, 2000);
    });
  }
  function guestApplyTiming(remainingMs, closeInMs) {
    var half = local.rtt / 2;
    if (typeof remainingMs === 'number') local.deadline = now() + remainingMs - half;
    if (typeof closeInMs === 'number' && closeInMs > 0) local.closeAt = now() + closeInMs - half; else if (closeInMs === 0) local.closeAt = 0;
  }
  function guestHandleMessage(m) {
    if (!m || m.v !== PROTOCOL_VERSION) return;
    switch (m.t) {
      case 'refused': {
        var reason = m.reason || 'Nu poți intra în această cameră.';
        if (state) leaveToStart();
        $('btn-join').disabled = false; $('btn-join').textContent = 'Intră într-o cameră';
        startError(reason);
        break;
      }
      case 'welcome': {
        var resuming = !!me.id;
        me.id = m.playerId;
        state = m.state;
        setConnBar('');
        $('btn-join').disabled = false;
        guestApplyTiming(m.remainingMs, m.closeInMs);
        local.startAt = m.startInMs > 0 ? now() + m.startInMs : 0;
        guestRestoreView(resuming);
        saveSession();
        break;
      }
      case 'roster': if (state) { var before = state.players.length; state.players = m.players; if (m.players.length > before) sfx.pop(); refreshPlayersUI(); } break;
      case 'settings': if (state) { state.settings = m.settings; applySettingsUI(state.settings); updateLobbyNote(); } break;
      case 'pong': {
        local.lastPong = now();
        local.rtt = clamp(now() - m.ts, 0, 5000);
        if (state && state.phase === 'round' && m.phase === 'round' && m.roundIndex === state.roundIndex) guestApplyTiming(m.remainingMs, m.closeInMs);
        break;
      }
      case 'timeSync': if (state && state.phase === 'round' && m.roundIndex === state.roundIndex) guestApplyTiming(m.remainingMs, m.closeInMs); break;
      case 'roundStart': {
        if (!state) return;
        if (m.players) state.players = m.players;
        if (m.settings) state.settings = m.settings;
        state.totalRounds = m.totalRounds;
        var fresh = { letter: m.letter, answers: {}, evals: {}, reviews: {}, scores: null, finishedBy: [], progress: {}, closed: false };
        if (m.roundIndex < state.rounds.length) state.rounds.length = m.roundIndex;
        state.rounds[m.roundIndex] = fresh;
        state.roundIndex = m.roundIndex; state.phase = 'round';
        state.lettersUsed.push(m.letter);
        local.closeAt = 0; guestApplyTiming(m.remainingMs, 0);
        local.startAt = now() + (m.startInMs || 0) - local.rtt / 2;
        beginRoundUI(); saveSession();
        break;
      }
      case 'progress': {
        var pr = currentRound(); if (!pr || m.roundIndex !== state.roundIndex) return;
        pr.progress = m.counts || {}; pr.masks = m.masks || {}; renderOppStatus();
        break;
      }
      case 'playerFinished': {
        var r = currentRound(); if (!r || m.roundIndex !== state.roundIndex) return;
        r.finishedBy = m.finishedBy || r.finishedBy;
        guestApplyTiming(undefined, m.closeInMs);
        onPlayerFinishedUI(m.playerId, Math.max(0, local.closeAt - now()));
        break;
      }
      case 'roundClose': {
        var rc = currentRound(); if (!rc || m.roundIndex !== state.roundIndex) return;
        rc.closed = true; lockRoundUI();
        sendToHost('answersFinal', { roundIndex: state.roundIndex, answers: local.answers });
        break;
      }
      case 'reviewRequest': {
        if (!state || m.roundIndex !== state.roundIndex) return;
        state.phase = 'review'; var cr = currentRound(); if (cr) cr.closed = true;
        lockRoundUI();
        enterReviewUI(m.items); saveSession();
        break;
      }
      case 'reviewProgress': break;
      case 'roundResult': {
        if (!state || m.roundIndex !== state.roundIndex) return;
        if (m.players) state.players = m.players;
        state.rounds[m.roundIndex] = m.round; state.accepted = m.accepted || state.accepted; state.phase = 'results';
        enterResultsUI(); saveSession();
        break;
      }
      case 'reaction': showReaction(m.playerId, m.emoji); break;
      case 'gameOver': if (state) { state = m.state; enterGameOverUI(); saveSession(); } break;
      case 'rematch': if (state) { state = m.state; local.lastRoundShown = -1; enterLobby(); saveSession(); } break;
      case 'stateSnapshot': if (state) { state = m.state; guestApplyTiming(m.remainingMs, m.closeInMs); guestRestoreView(true); saveSession(); } break;
      default: break;
    }
  }
  function guestRestoreView(resuming) {
    refreshPlayersUI();
    switch (state.phase) {
      case 'lobby': enterLobby(); break;
      case 'round': beginRoundUI(resuming); break;
      case 'review': lockRoundUI(); enterReviewUI(reviewItemsFromState(me.id)); break;
      case 'results': enterResultsUI(true); break;
      case 'gameover': enterGameOverUI(true); break;
      default: enterLobby();
    }
  }
  function reviewItemsFromState(reviewerId) {
    var r = currentRound(); var items = [];
    if (!r || !r.reviews) return items;
    Object.keys(r.reviews).forEach(function (k) {
      var it = r.reviews[k];
      if (it.targetId !== reviewerId) items.push({ targetId: it.targetId, targetName: playerName(it.targetId), cat: it.cat, word: it.word, decided: it.votes ? it.votes[reviewerId] : undefined });
    });
    return items;
  }

  /* ---------- resume after refresh ---------- */
  function resumeSession(sess) {
    me = { name: sess.name, id: sess.playerId, isHost: sess.role === 'host', avatar: AVATARS.indexOf(sess.avatar) >= 0 ? sess.avatar : me.avatar };
    lsSet(LS_NAME, sess.name);
    local.lastRoundShown = typeof sess.roundIndex === 'number' ? sess.roundIndex : -1;
    show($('btn-resume'), false);
    if (sess.role === 'host' && sess.state) {
      state = sess.state;
      local.answers = sess.answers || {};
      var ready = state.solo ? Promise.resolve().then(startHostHeartbeat) : hostWithCode(sess.code, 100);
      ready.then(function () {
        state.players.forEach(function (p, i) { if (i > 0 && !p.bot) p.connected = false; });
        var rr = currentRound();
        if (state.phase === 'round' && rr && !rr.closed && sess.deadline && (sess.closeAt || sess.deadline) > now() + 1500) {
          // the round is still running on the host's clock: carry on with the time that is left
          local.deadline = sess.deadline; local.closeAt = sess.closeAt || 0; local.startAt = sess.startAt || 0; local.finished = !!sess.finished;
          hostArmRoundTimers();
          hostPlanBots();
          beginRoundUI(true);
        } else if (state.phase === 'round') {
          // the round ran out while the page was away: close it now with the saved drafts
          if (rr) rr.closed = true;
          state.phase = 'review';
          lockRoundUI();
          if (rr && !(rr.evals && Object.keys(rr.evals).length)) { local.finalWaiting = {}; hostEvaluateRound(); }
        } else if (state.phase === 'review') {
          enterReviewUI(hostReviewItemsFor(me.id));
          state.players.forEach(function (p) { if (p.id !== me.id && !p.bot) hostScheduleAutoAccept(p.id); });
        } else if (state.phase === 'results') enterResultsUI(true);
        else if (state.phase === 'gameover') enterGameOverUI(true);
        else enterLobby();
        saveSession();
      }).catch(function (err) { startError(err && err.message ? err.message : 'Nu s-a putut relua camera.'); state = null; ssSet(SS_SESSION, null); show($('btn-resume'), false); });
    } else {
      room.code = sess.code; state = null; local.answers = sess.answers || {};
      setConnBar('Conexiunea s-a întrerupt. Se încearcă reconectarea...');
      local.reconnectUntil = now() + 600000;
      guestTryReconnect();
    }
  }

  /* ---------- ROUND UI ---------- */
  var fieldInputs = {};
  function buildFields() {
    var form = $('fields'); form.innerHTML = ''; fieldInputs = {};
    CATS.forEach(function (c, i) {
      var row = el('div', 'field-row ' + c.color);
      var lab = el('label'); lab.setAttribute('for', 'f-' + c.id);
      var ico = el('span', 'ico', c.icon); ico.setAttribute('aria-hidden', 'true');
      var lt = el('span', 'lt'); lt.appendChild(ico); lt.appendChild(el('span', null, c.label));
      var om = el('span', 'opp-marks'); om.id = 'om-' + c.id;
      lab.appendChild(lt); lab.appendChild(om);
      var inp = el('input', 'input'); inp.id = 'f-' + c.id; inp.type = 'text'; inp.maxLength = 60;
      inp.setAttribute('autocomplete', 'off'); inp.setAttribute('autocorrect', 'off'); inp.setAttribute('autocapitalize', 'words'); inp.setAttribute('spellcheck', 'false');
      inp.setAttribute('enterkeyhint', i < CATS.length - 1 ? 'next' : 'done');
      inp.dataset.cat = c.id;
      var mark = el('span', 'mark'); mark.id = 'm-' + c.id; mark.setAttribute('aria-hidden', 'true');
      row.appendChild(lab); row.appendChild(inp); row.appendChild(mark); form.appendChild(row);
      fieldInputs[c.id] = inp;
      inp.addEventListener('input', function () { local.answers[c.id] = inp.value; updateMark(c.id); answersChanged(); });
      inp.addEventListener('blur', function () { sendDraftNow(); });
      inp.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); var next = CATS[i + 1]; if (next) fieldInputs[next.id].focus(); else inp.blur(); }
      });
    });
    form.onsubmit = function (e) { e.preventDefault(); };
  }
  function updateMark(catId) {
    var r = currentRound(); var mark = $('m-' + catId); if (!r || !mark) return;
    var v = local.answers[catId] || '';
    if (!E.normalise(v)) { mark.className = 'mark'; mark.textContent = ''; mark.title = ''; return; }
    var ev = E.evaluate(LIB, catId, r.letter, v, sessionAccepted);
    if (ev.status === 'valid') { mark.className = 'mark ok'; mark.textContent = '✓'; mark.title = 'În dicționar'; }
    else if (ev.status === 'wrongLetter') { mark.className = 'mark warn'; mark.textContent = '!'; mark.title = 'Nu începe cu litera ' + r.letter; }
    else { mark.className = 'mark neutral'; mark.textContent = '?'; mark.title = 'Nu e în dicționar, va fi verificat de adversar'; }
  }
  function answersChanged() {
    var n = countFilled(local.answers);
    var mask = maskOf(local.answers);
    var countChanged = mask !== local.mask; local.filled = n; local.mask = mask;
    $('btn-finish').dataset.count = n + '/' + CATS.length;
    $('btn-finish').classList.toggle('ready', n === CATS.length && !local.finished && !local.locked);
    renderSheetLive();
    if (me.isHost) {
      var r = currentRound(); if (r) r.drafts[me.id] = sanitizeAnswers(local.answers);
      if (countChanged) hostBroadcastProgress();
      saveSession();
      return;
    }
    if (countChanged) { sendDraftNow(); return; }
    if (!local.draftTimer) local.draftTimer = setTimeout(sendDraftNow, 3000);
  }
  function sendDraftNow() {
    clearTimeout(local.draftTimer); local.draftTimer = null;
    saveSession();
    if (!me.isHost && state && state.phase === 'round') sendToHost('answersDraft', { roundIndex: state.roundIndex, answers: local.answers });
  }
  function refreshInputs() {
    var off = !local.started || local.locked || local.finished;
    CATS.forEach(function (c) { if (fieldInputs[c.id]) fieldInputs[c.id].disabled = off; });
    $('btn-finish').disabled = off;
  }

  function beginRoundUI(resuming) {
    var r = currentRound(); if (!r) return;
    if (!resuming || local.lastRoundShown !== state.roundIndex) { local.answers = {}; local.finished = false; local.locked = false; }
    local.lastRoundShown = state.roundIndex;
    local.started = false; local.filled = countFilled(local.answers); local.mask = maskOf(local.answers);
    $('btn-finish').dataset.count = local.filled + '/' + CATS.length;
    buildFields();
    CATS.forEach(function (c) { fieldInputs[c.id].value = local.answers[c.id] || ''; updateMark(c.id); });
    $('round-num').textContent = String(state.roundIndex + 1); $('round-total').textContent = String(state.totalRounds);
    $('round-grand').textContent = String(grandTotal(me.id));
    show($('round-banner'), false); $('round-banner').classList.remove('closed');
    $('btn-finish').textContent = local.finished ? 'Ai terminat' : 'Gata!';
    $('btn-finish').classList.remove('ready');
    $('round-letter').removeAttribute('data-ready');
    renderOppStatus();
    var wide = window.matchMedia('(min-width: 980px)').matches;
    show($('round-sheet-wide'), wide); show($('round-sheet-panel'), !wide);
    showScreen('round');
    refreshInputs();
    clearInterval(local.timerInterval); local.lastTickSecond = -1;
    if (now() < local.startAt - 400) startPreRound(r.letter); else setRoundLetter(r.letter, false);
    renderSheetLive();
    local.timerInterval = setInterval(timerTick, 200); timerTick();
    if (r.finishedBy && r.finishedBy.length) { var others = r.finishedBy.filter(function (id) { return id !== me.id; }); if (others.length && local.closeAt) onPlayerFinishedUI(others[0], Math.max(0, local.closeAt - now())); }
  }
  function setRoundLetter(letter, animate) {
    var lb = $('round-letter'); lb.textContent = letter; $('round-letter-text').textContent = letter;
    lb.classList.remove('reveal'); void lb.offsetWidth; if (animate && !reducedMotion) lb.classList.add('reveal');
  }
  /* The letter draw: a spinning tile that lands on the letter shortly before the clock starts. */
  function startPreRound(letter) {
    var pre = $('preround'), tile = $('pre-letter');
    $('pre-round-label').textContent = 'Runda ' + (state.roundIndex + 1) + ' din ' + state.totalRounds;
    $('pre-text').textContent = 'Se trage litera...';
    $('round-letter').textContent = '?'; $('round-letter-text').textContent = '?';
    pre.classList.remove('out'); tile.classList.remove('land'); show(pre, true);
    var pool = E.letterPool(state.settings.hardLetters);
    clearInterval(local.spinTimer); clearTimeout(local.landTimer);
    var land = function () {
      clearInterval(local.spinTimer);
      tile.classList.remove('spin'); tile.textContent = letter;
      if (!reducedMotion) { void tile.offsetWidth; tile.classList.add('land'); }
      $('pre-text').textContent = 'Litera ' + letter + '!';
      setRoundLetter(letter, false);
      renderSheetLive();
      sfx.land(); vibrate(40);
    };
    var landIn = local.startAt - now() - 1300;
    if (reducedMotion || landIn < 150) { land(); return; }
    tile.classList.add('spin'); tile.textContent = pool[randomIndex(pool.length)];
    local.spinTimer = setInterval(function () { tile.textContent = pool[randomIndex(pool.length)]; sfx.spin(); }, 85);
    local.landTimer = setTimeout(land, landIn);
  }
  function hidePreRound() {
    clearInterval(local.spinTimer); clearTimeout(local.landTimer);
    var pre = $('preround'); if (!pre || pre.style.display === 'none') return;
    if (reducedMotion) { show(pre, false); return; }
    pre.classList.add('out'); setTimeout(function () { show(pre, false); pre.classList.remove('out'); }, 240);
  }
  function beginWriting() {
    var r = currentRound(); if (!r) return;
    local.started = true;
    setRoundLetter(r.letter, true);
    hidePreRound();
    refreshInputs();
    renderSheetLive();
    $('round-letter').setAttribute('data-ready', '1');
    sfx.go();
    if (!local.locked && !local.finished) setTimeout(function () {
      for (var i = 0; i < CATS.length; i++) { var inp = fieldInputs[CATS[i].id]; if (inp && !inp.value) { inp.focus({ preventScroll: true }); break; } }
    }, 150);
  }
  function timerTick() {
    if (!state || state.phase !== 'round') { clearInterval(local.timerInterval); return; }
    var t = now();
    if (!local.started && t >= local.startAt) beginWriting();
    var total = state.settings.roundSeconds * 1000;
    var end = local.closeAt ? Math.min(local.closeAt, local.deadline) : local.deadline;
    var ms = clamp(end - t, 0, total);
    $('timer').textContent = fmtTime(ms);
    var urgent = local.started && ms <= 10000 && ms > 0;
    $('ring').classList.toggle('urgent', urgent);
    $('ring-fg').style.strokeDashoffset = String(169.65 * (1 - ms / total));
    var frac = ms / total; var bar = $('timebar');
    $('timebar-fill').style.width = (frac * 100).toFixed(1) + '%';
    bar.classList.toggle('mid', frac <= 0.5 && frac > 0.2 && !urgent); bar.classList.toggle('low', frac <= 0.2 || urgent);
    var sec = Math.ceil(ms / 1000);
    if (urgent && sec !== local.lastTickSecond) { local.lastTickSecond = sec; sfx.tick(); }
    if (ms === 0 && local.started && !local.locked) {
      if (me.isHost) hostCloseRound();
      else { var b = $('round-banner'); b.textContent = 'Timpul a expirat'; b.classList.add('closed'); show(b, true); }
    }
  }
  function renderOppStatus() {
    var box = $('opp-status'); if (!box) return; box.innerHTML = '';
    var r = currentRound();
    var others = otherPlayers();
    var compact = others.length > 2; // with many opponents the chips show only the character and the count
    others.forEach(function (p) {
      var done = r && r.finishedBy && r.finishedBy.indexOf(p.id) >= 0;
      var chip = el('span', 'chip' + (done ? ' done' : '') + (!p.connected ? ' off' : ''));
      chip.title = p.name;
      chip.appendChild(avatarNode(p.id, 'sm'));
      if (!compact) chip.appendChild(el('span', 'cn', p.name));
      var n = r && r.progress ? (r.progress[p.id] || 0) : 0;
      if (!p.connected) chip.appendChild(el('span', 'st', compact ? '⚠' : 'deconectat'));
      else if (done) chip.appendChild(el('span', 'st', compact ? '✓' : 'a terminat ✓'));
      else { var c = el('span', 'cnt', n + '/' + CATS.length); c.setAttribute('aria-label', n + ' din 7 rubrici'); chip.appendChild(c); }
      box.appendChild(chip);
    });
    renderRowMarks();
  }
  /* On each of my rows: one badge per opponent, yellow while that rubric is empty, green with a tick once filled. */
  function renderRowMarks() {
    var r = currentRound();
    CATS.forEach(function (c, i) {
      var box = $('om-' + c.id); if (!box) return;
      var others = otherPlayers();
      box.classList.toggle('many', others.length > 3);
      var keep = {};
      others.forEach(function (p) {
        keep[p.id] = true;
        var b = box.querySelector('[data-pid="' + p.id + '"]');
        if (!b) {
          b = el('span', 'om pc' + (playerIndex(p.id) % 5), p.avatar || '🙂'); b.dataset.pid = p.id;
          box.appendChild(b);
        }
        var on = !!(r && r.masks && ((r.masks[p.id] || 0) >> i) & 1);
        if (on !== b.classList.contains('on')) b.classList.toggle('on', on);
        b.classList.toggle('gone', !p.connected);
        b.title = p.name + (on ? ' a completat ' : ' nu a completat încă ') + c.label;
      });
      Array.prototype.slice.call(box.children).forEach(function (b) { if (!keep[b.dataset.pid]) b.remove(); });
    });
  }
  function onPlayerFinishedUI(pid, closeInMs) {
    renderOppStatus();
    if (pid === me.id) return;
    var b = $('round-banner');
    var secs = Math.max(1, Math.round(closeInMs / 1000));
    b.classList.remove('closed');
    b.textContent = (otherPlayers().length === 1 ? 'Adversarul a terminat!' : playerName(pid) + ' a terminat!') + ' Mai ai ' + secs + ' ' + plural(secs, 'secundă', 'secunde');
    show(b, !local.finished);
    if (!local.finished) { sfx.alarm(); vibrate([60, 40, 60]); }
  }
  function lockRoundUI() {
    local.locked = true;
    refreshInputs();
    clearInterval(local.timerInterval);
    hidePreRound();
    $('ring').classList.remove('urgent');
    $('btn-finish').classList.remove('ready');
    var b = $('round-banner');
    if (!local.finished) { b.textContent = 'Timpul a expirat'; b.classList.add('closed'); show(b, true); }
    sendDraftNow();
  }
  function pressFinish() {
    if (local.finished || local.locked || !local.started) return;
    var empty = CATS.some(function (c) { return !E.normalise(local.answers[c.id] || ''); });
    if (empty) {
      $('confirm-text').textContent = 'Ai câmpuri goale. Termini oricum?';
      var dlg = $('dlg-confirm');
      $('confirm-yes').onclick = function () { closeDialog(dlg); doFinish(); };
      $('confirm-no').onclick = function () { closeDialog(dlg); };
      if (!openDialog(dlg)) { if (window.confirm('Ai câmpuri goale. Termini oricum?')) doFinish(); }
    } else doFinish();
  }
  function doFinish() {
    if (local.finished || local.locked) return;
    local.finished = true; refreshInputs();
    $('btn-finish').textContent = 'Ai terminat'; $('btn-finish').classList.remove('ready');
    show($('round-banner'), false);
    sfx.gata(); vibrate(30);
    if (me.isHost) { var r = currentRound(); if (r) r.drafts[me.id] = sanitizeAnswers(local.answers); hostPlayerFinished(me.id); }
    else { clearTimeout(local.draftTimer); local.draftTimer = null; sendToHost('finish', { roundIndex: state.roundIndex, answers: local.answers }); }
  }

  /* ---------- SCORE SHEET ---------- */
  function sheetTitle(pid) { return pid === me.id ? 'Foaia mea' : playerName(pid); }
  function buildSheetTable(pid, opts) {
    opts = opts || {};
    var wrap = el('div', 'sheet-wrap'); wrap.dataset.player = pid;
    var title = el('div', 'sheet-title');
    var who = el('span', 'who'); who.appendChild(avatarNode(pid, 'sm')); who.appendChild(el('span', null, sheetTitle(pid)));
    title.appendChild(who);
    title.appendChild(el('span', 'gt', 'Total general: ' + grandTotal(pid)));
    wrap.appendChild(title);
    var scroll = el('div', 'sheet-scroll');
    var table = el('table', 'sheet'); table.setAttribute('aria-label', 'Foaia de joc a jucătorului ' + playerName(pid));
    var cg = el('colgroup'); cg.appendChild(el('col', 'c-letter'));
    CATS.forEach(function () { cg.appendChild(el('col', 'c-cat')); });
    cg.appendChild(el('col', 'c-total')); table.appendChild(cg);
    var thead = el('thead'); var trh = el('tr');
    trh.appendChild(el('th', null, 'Litera'));
    CATS.forEach(function (c) { var th = el('th', c.color); th.textContent = c.icon + ' ' + c.label; trh.appendChild(th); });
    trh.appendChild(el('th', null, 'Total'));
    thead.appendChild(trh); table.appendChild(thead);
    var tbody = el('tbody');
    var rounds = state.rounds;
    var animateIndex = typeof opts.animateRound === 'number' ? opts.animateRound : -1;
    var grand = 0;
    rounds.forEach(function (r, idx) {
      var tr = el('tr'); tr.dataset.round = String(idx);
      var scored = !!(r.scores && r.scores[pid]);
      var isCurrent = idx === state.roundIndex && !scored;
      if (isCurrent) tr.classList.add('current');
      var hideLetter = isCurrent && state.phase === 'round' && $('round-letter').textContent === '?';
      tr.appendChild(el('td', null, hideLetter ? '?' : r.letter));
      CATS.forEach(function (c) {
        var td = el('td', 'cell ' + c.color); td.dataset.cat = c.id;
        var word = '';
        if (scored) word = r.scores[pid].cells[c.id].word || '';
        else if (r.answers && r.answers[pid]) word = r.answers[pid][c.id] || '';
        else if (isCurrent && pid === me.id) word = local.answers[c.id] || '';
        td.appendChild(el('span', 'w', word || (scored ? '—' : '')));
        if (scored) {
          var pts = r.scores[pid].cells[c.id].points;
          var ps = el('span', 'pts p' + pts, String(pts));
          if (idx === animateIndex && !reducedMotion) { ps.style.visibility = 'hidden'; td.dataset.animate = '1'; }
          td.appendChild(ps);
          td.dataset.reason = r.scores[pid].cells[c.id].reason || '';
        }
        td.dataset.word = word; td.title = word;
        tr.appendChild(td);
      });
      var tdT = el('td', null, scored ? String(r.scores[pid].total) : '');
      if (scored && idx === animateIndex && !reducedMotion) { tdT.textContent = ''; tdT.dataset.animateTotal = String(r.scores[pid].total); }
      tr.appendChild(tdT);
      if (scored) grand += r.scores[pid].total;
      tbody.appendChild(tr);
    });
    var trg = el('tr', 'grand');
    trg.appendChild(el('td', null, 'Total general'));
    CATS.forEach(function () { trg.appendChild(el('td', null, '')); });
    var tdG = el('td', null, String(grand));
    if (animateIndex >= 0 && rounds[animateIndex] && rounds[animateIndex].scores && rounds[animateIndex].scores[pid] && !reducedMotion) {
      tdG.textContent = String(grand - rounds[animateIndex].scores[pid].total); tdG.dataset.animateGrand = String(grand);
    }
    trg.appendChild(tdG);
    tbody.appendChild(trg);
    table.appendChild(tbody); scroll.appendChild(table); wrap.appendChild(scroll);
    return wrap;
  }
  function animateSheet(wrap, withSound) {
    var cells = Array.prototype.slice.call(wrap.querySelectorAll('td[data-animate]'));
    var totalCell = wrap.querySelector('td[data-animate-total]');
    var grandCell = wrap.querySelector('td[data-animate-grand]');
    var i = 0;
    function nextCell() {
      if (i < cells.length) {
        var td = cells[i]; var ps = td.querySelector('.pts'); ps.style.visibility = ''; td.classList.add('filling');
        if (withSound && ps.textContent !== '0') sfx.ding(i);
        i++;
        setTimeout(nextCell, 220);
      } else if (totalCell) {
        if (withSound) sfx.total();
        countUp(totalCell, 0, +totalCell.dataset.animateTotal, 600, function () {
          if (grandCell) countUp(grandCell, +grandCell.textContent, +grandCell.dataset.animateGrand, 700);
        });
      }
    }
    nextCell();
  }
  function countUp(node, from, to, dur, done) {
    var start = performance.now();
    function step(t) {
      var p = clamp((t - start) / dur, 0, 1); var eased = 1 - Math.pow(1 - p, 3);
      node.textContent = String(Math.round(from + (to - from) * eased));
      if (p < 1) requestAnimationFrame(step); else if (done) done();
    }
    requestAnimationFrame(step);
  }
  var popover = null;
  function closePopover() { if (popover) { popover.remove(); popover = null; } }
  document.addEventListener('click', function (e) {
    var td = e.target.closest && e.target.closest('td.cell');
    closePopover();
    if (!td) return;
    var word = td.dataset.word || ''; var reason = td.dataset.reason || '';
    if (!word && !reason) return;
    popover = el('div', 'cell-popover');
    popover.appendChild(el('div', 'pw', word || '(gol)'));
    if (reason) popover.appendChild(el('div', 'muted small', reason));
    document.body.appendChild(popover);
    var rect = td.getBoundingClientRect();
    var top = rect.bottom + 6; var left = clamp(rect.left, 8, window.innerWidth - popover.offsetWidth - 8);
    if (top + popover.offsetHeight > window.innerHeight - 8) top = rect.top - popover.offsetHeight - 6;
    popover.style.top = top + 'px'; popover.style.left = left + 'px';
    e.stopPropagation();
  });
  /* Renders tabs + one sheet (phones) or all sheets side by side (wide). */
  function renderSheets(container, opts) {
    opts = opts || {};
    container.innerHTML = '';
    if (!state) return;
    var ids = state.players.map(function (p) { return p.id; });
    ids.sort(function (a, b) { return (a === me.id ? 0 : 1) - (b === me.id ? 0 : 1); }); // own sheet first
    var wide = opts.sideBySide && window.matchMedia('(min-width: 900px)').matches;
    if (wide) {
      var grid = el('div', 'sheets side-by-side');
      ids.forEach(function (pid) { grid.appendChild(buildSheetTable(pid, opts)); });
      container.appendChild(grid);
      if (opts.animateRound != null && !reducedMotion) grid.querySelectorAll('.sheet-wrap').forEach(function (w, i) { animateSheet(w, i === 0); });
      return;
    }
    if (!local.sheetTab || ids.indexOf(local.sheetTab) < 0) local.sheetTab = me.id;
    var tabs = el('div', 'tabs'); tabs.setAttribute('role', 'tablist');
    ids.forEach(function (pid) {
      var b = el('button'); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(pid === local.sheetTab));
      b.appendChild(avatarNode(pid, 'sm')); b.appendChild(el('span', null, sheetTitle(pid)));
      b.addEventListener('click', function () { local.sheetTab = pid; renderSheets(container, Object.assign({}, opts, { animateRound: null })); });
      tabs.appendChild(b);
    });
    container.appendChild(tabs);
    var holder = el('div', 'sheets'); var w = buildSheetTable(local.sheetTab, opts); holder.appendChild(w); container.appendChild(holder);
    if (opts.animateRound != null && !reducedMotion) animateSheet(w, true);
  }
  function renderSheetLive() {
    if (!state || state.phase !== 'round') return;
    var wide = window.matchMedia('(min-width: 980px)').matches;
    var target = wide ? $('round-sheet-wide') : $('round-sheet');
    if (!wide && !$('round-sheet-panel').open) return;
    renderSheets(target, {});
  }

  /* ---------- REVIEW UI ---------- */
  function enterReviewUI(items) {
    local.myReviews = {};
    $('review-round-label').textContent = 'Runda ' + (state.roundIndex + 1) + ' din ' + state.totalRounds + ' · Litera ' + currentRound().letter;
    var list = $('review-list'); list.innerHTML = '';
    var pending = items.filter(function (it) { return it.decided == null; });
    if (!items.length) list.appendChild(el('p', 'muted', 'Nu ai nimic de verificat.'));
    var byTarget = {};
    items.forEach(function (it) { (byTarget[it.targetId] = byTarget[it.targetId] || []).push(it); });
    Object.keys(byTarget).forEach(function (tid) {
      var g = el('div', 'review-group');
      var h = el('h3'); h.appendChild(avatarNode(tid, 'sm')); h.appendChild(el('span', null, playerName(tid))); g.appendChild(h);
      byTarget[tid].forEach(function (it) {
        var c = catById(it.cat);
        var row = el('div', 'review-item'); row.dataset.target = it.targetId; row.dataset.cat = it.cat;
        var left = el('div'); left.appendChild(el('div', 'word', it.word)); left.appendChild(el('div', 'cat', c.icon + ' ' + c.label));
        var actions = el('div', 'actions');
        var bA = el('button', 'btn ok', 'Acceptă'); bA.type = 'button'; var bR = el('button', 'btn danger', 'Respinge'); bR.type = 'button';
        bA.addEventListener('click', function () { decide(row, it, true); }); bR.addEventListener('click', function () { decide(row, it, false); });
        actions.appendChild(bA); actions.appendChild(bR);
        row.appendChild(left); row.appendChild(actions);
        if (it.decided != null) markDecided(row, it.decided);
        g.appendChild(row);
      });
      list.appendChild(g);
    });
    show($('btn-accept-all'), pending.length > 0);
    $('btn-accept-all').onclick = function () {
      list.querySelectorAll('.review-item:not(.decided)').forEach(function (row) {
        decide(row, { targetId: row.dataset.target, cat: row.dataset.cat }, true, true);
      });
      flushDecisions();
    };
    show($('review-wait'), pending.length === 0);
    renderSheets($('review-sheet'), {});
    showScreen('review');
  }
  function markDecided(row, accept) {
    row.classList.add('decided', accept ? 'acc' : 'rej');
    row.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
  }
  function decide(row, it, accept, deferFlush) {
    if (row.classList.contains('decided')) return;
    markDecided(row, accept); sfx.pop();
    local.myReviews[it.targetId + ':' + it.cat] = { targetId: it.targetId, cat: it.cat, accept: accept };
    if (!deferFlush) flushDecisions();
  }
  function flushDecisions() {
    var decisions = Object.keys(local.myReviews).map(function (k) { return local.myReviews[k]; });
    if (!decisions.length) return;
    var remaining = $('review-list').querySelectorAll('.review-item:not(.decided)').length;
    if (remaining === 0) { show($('btn-accept-all'), false); show($('review-wait'), true); }
    if (me.isHost) hostApplyDecisions(me.id, decisions);
    else sendToHost('reviewDecision', { roundIndex: state.roundIndex, decisions: decisions });
  }

  /* ---------- RESULTS UI ---------- */
  function standings() {
    var r = currentRound();
    return state.players.map(function (p) {
      return { id: p.id, name: p.name, round: r && r.scores && r.scores[p.id] ? r.scores[p.id].total : 0, grand: grandTotal(p.id) };
    }).sort(function (a, b) { return b.grand - a.grand; });
  }
  function renderTotals(container) {
    container.innerHTML = '';
    var rows = standings();
    var best = rows.length ? rows[0].grand : 0;
    rows.forEach(function (t) {
      var box = el('div', 'total-box' + (t.id === me.id ? ' me' : '') + (best > 0 && t.grand === best ? ' lead' : ''));
      box.appendChild(avatarNode(t.id));
      box.appendChild(el('div', 'name', t.name));
      box.appendChild(el('div', 'round', '+' + t.round));
      box.appendChild(el('div', 'grand', 'Total general: ' + t.grand));
      container.appendChild(box);
    });
  }
  function enterResultsUI(noAnimate) {
    var r = currentRound();
    $('results-round-label').textContent = 'Runda ' + (state.roundIndex + 1) + ' din ' + state.totalRounds + ' · Litera ' + r.letter;
    renderTotals($('results-totals'));
    $('results-note').textContent = r.note || ''; show($('results-note'), !!r.note);
    show($('btn-next-round'), me.isHost); show($('results-wait'), !me.isHost);
    $('btn-next-round').textContent = state.roundIndex + 1 >= state.totalRounds ? 'Vezi rezultatul final' : 'Runda următoare';
    renderSheets($('results-sheet'), { animateRound: noAnimate ? null : state.roundIndex, sideBySide: true });
    showScreen('results');
    if (r.scores && r.scores[me.id]) rememberAcceptedFromRound(r);
    vibrate(30);
  }
  function rememberAcceptedFromRound(r) {
    Object.keys(r.reviews || {}).forEach(function (k) {
      var it = r.reviews[k]; var ev = r.evals && r.evals[it.targetId] && r.evals[it.targetId][it.cat];
      if (ev && ev.status === 'valid') rememberAccepted(it.cat, it.key);
    });
  }

  /* ---------- GAME OVER UI ---------- */
  function computeAwards() {
    var first = {}, unique = {}, bestRound = { v: 0, ids: [], letter: '' };
    state.rounds.forEach(function (r) {
      if (!r.scores) return;
      if (r.finishedBy && r.finishedBy.length) first[r.finishedBy[0]] = (first[r.finishedBy[0]] || 0) + 1;
      Object.keys(r.scores).forEach(function (pid) {
        CATS.forEach(function (c) { if (r.scores[pid].cells[c.id].points >= 10) unique[pid] = (unique[pid] || 0) + 1; });
        var t = r.scores[pid].total;
        if (t > bestRound.v) bestRound = { v: t, ids: [pid], letter: r.letter };
        else if (t === bestRound.v && t > 0 && bestRound.ids.indexOf(pid) < 0) bestRound.ids.push(pid);
      });
    });
    function top(map) {
      var best = 0, ids = [];
      Object.keys(map).forEach(function (pid) { if (map[pid] > best) { best = map[pid]; ids = [pid]; } else if (map[pid] === best) ids.push(pid); });
      return { v: best, ids: ids };
    }
    var out = [];
    var f = top(first);
    if (f.v > 0) out.push({ icon: '⚡', title: 'Fulgerul', text: joinNames(f.ids.map(playerName)) + ': primul la „Gata!” de ' + f.v + ' ' + plural(f.v, 'dată', 'ori') });
    var u = top(unique);
    if (u.v > 0) out.push({ icon: '🦄', title: 'Originalul', text: joinNames(u.ids.map(playerName)) + ': ' + u.v + ' ' + plural(u.v, 'răspuns', 'răspunsuri') + ' pe care nu le-a mai avut nimeni' });
    if (bestRound.v > 0) out.push({ icon: '🚀', title: 'Runda de aur', text: joinNames(bestRound.ids.map(playerName)) + ': ' + bestRound.v + ' puncte la litera ' + bestRound.letter });
    return out;
  }
  function resultText() {
    var rows = standings(); var medals = ['🥇', '🥈', '🥉'];
    var lines = ['Țomapant · ' + state.rounds.length + ' ' + plural(state.rounds.length, 'rundă', 'runde') + ' (' + state.rounds.map(function (r) { return r.letter; }).join(', ') + ')'];
    rows.forEach(function (t, i) { lines.push((medals[i] || '▫️') + ' ' + t.name + ': ' + t.grand + ' puncte'); });
    var link = /^https?:$/.test(location.protocol) ? location.origin + location.pathname : '';
    if (link) lines.push(link);
    return lines.join('\n');
  }
  function enterGameOverUI(quiet) {
    var rows = standings();
    var best = rows.length ? rows[0].grand : 0;
    var winners = rows.filter(function (t) { return t.grand === best; });
    var v = $('verdict'); v.className = 'verdict'; v.innerHTML = '';
    var iWin = winners.some(function (w) { return w.id === me.id; });
    if (winners.length > 1 && iWin) { v.appendChild(document.createTextNode('Egalitate!')); v.classList.add('tie'); }
    else if (iWin) { v.appendChild(document.createTextNode('Ai câștigat!')); v.classList.add('win'); }
    else { v.appendChild(document.createTextNode('Ai pierdut')); v.classList.add('lose'); v.appendChild(el('small', null, 'A câștigat ' + joinNames(winners.map(function (w) { return w.name; })))); }
    // podium: 2nd, 1st, 3rd, then the rest
    var pod = $('podium'); pod.innerHTML = '';
    var order = rows.map(function (t) { return { t: t, place: 1 + rows.filter(function (o) { return o.grand > t.grand; }).length }; });
    var visual = order.length >= 3 ? [order[1], order[0], order[2]].concat(order.slice(3)) : (order.length === 2 ? [order[1], order[0]] : order);
    visual.forEach(function (o) {
      var c = el('div', 'pod p' + Math.min(o.place, 5));
      c.appendChild(avatarNode(o.t.id, 'lg'));
      c.appendChild(el('div', 'nm', o.t.name));
      c.appendChild(el('div', 'sc', String(o.t.grand)));
      c.appendChild(el('div', 'bar', String(o.place)));
      pod.appendChild(c);
    });
    var aw = $('awards'); aw.innerHTML = '';
    computeAwards().forEach(function (a) {
      var row = el('div', 'award'); row.appendChild(el('span', 'ic', a.icon));
      var txt = el('span'); txt.appendChild(el('b', null, a.title)); txt.appendChild(document.createTextNode(a.text)); row.appendChild(txt);
      aw.appendChild(row);
    });
    show($('btn-rematch'), me.isHost); show($('gameover-wait'), !me.isHost);
    renderSheets($('final-sheet'), { sideBySide: true });
    showScreen('gameover');
    var lastRound = state.rounds[state.rounds.length - 1]; if (lastRound) rememberAcceptedFromRound(lastRound);
    if (!quiet) {
      if (iWin) { sfx.win(); if (!reducedMotion) confetti(); } else sfx.lose();
      vibrate(iWin ? [80, 60, 80, 60, 120] : 60);
    }
  }
  function confetti() {
    var cv = $('confetti'); var ctx = cv.getContext('2d'); if (!ctx) return;
    cv.width = window.innerWidth; cv.height = window.innerHeight; show(cv, true);
    var colors = ['#e63946', '#2f6fed', '#23924d', '#dd3f80', '#ffd23f', '#0092ab', '#8250c8'];
    var parts = []; for (var i = 0; i < 150; i++) parts.push({ x: Math.random() * cv.width, y: -20 - Math.random() * cv.height * 0.5, vx: (Math.random() - 0.5) * 2.4, vy: 2 + Math.random() * 3.2, s: 6 + Math.random() * 7, c: colors[i % colors.length], r: Math.random() * Math.PI });
    var start = performance.now();
    function frame(t) {
      ctx.clearRect(0, 0, cv.width, cv.height);
      parts.forEach(function (p) { p.x += p.vx; p.y += p.vy; p.r += 0.06; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.6); ctx.restore(); });
      if (t - start < 3800) requestAnimationFrame(frame); else { ctx.clearRect(0, 0, cv.width, cv.height); show(cv, false); }
    }
    requestAnimationFrame(frame);
  }

  /* ---------- reactions ---------- */
  function buildReactions() {
    document.querySelectorAll('[data-reactions]').forEach(function (box) {
      box.innerHTML = '';
      REACTIONS.forEach(function (emoji) {
        var b = el('button', 'react', emoji); b.type = 'button'; b.setAttribute('aria-label', 'Reacție ' + emoji);
        b.addEventListener('click', function () { sendReaction(emoji); });
        box.appendChild(b);
      });
    });
  }
  function sendReaction(emoji) {
    if (!state || now() - local.lastReaction < 350) return;
    local.lastReaction = now();
    showReaction(me.id, emoji);
    if (me.isHost) broadcast('reaction', { playerId: me.id, emoji: emoji });
    else sendToHost('reaction', { emoji: emoji });
  }
  function showReaction(pid, emoji) {
    if (REACTIONS.indexOf(emoji) < 0) return;
    var layer = $('fx'); if (!layer || layer.childNodes.length > 24) return;
    var f = el('div', 'float'); f.appendChild(el('span', null, emoji));
    var p = playerById(pid); if (p) f.appendChild(el('small', null, p.name));
    f.style.left = (8 + Math.random() * 74) + '%';
    layer.appendChild(f); sfx.pop();
    setTimeout(function () { f.remove(); }, reducedMotion ? 1200 : 2400);
  }

  /* ---------- leaving ---------- */
  function leaveToStart() {
    try { if (room.conn) { var c = room.conn; room.conn = null; c.close(); } } catch (e) { /* ignore */ }
    try { if (room.server) room.server.close(); } catch (e) { /* ignore */ }
    Object.keys(room.conns).forEach(function (k) { try { room.conns[k].close(); } catch (e) { /* ignore */ } });
    Object.keys(local.hostTimers).forEach(function (k) { clearTimeout(local.hostTimers[k]); clearInterval(local.hostTimers[k]); });
    Object.keys(local.reviewAutoTimers).forEach(function (k) { clearTimeout(local.reviewAutoTimers[k]); });
    clearInterval(local.pingTimer); clearInterval(local.timerInterval); clearTimeout(local.reconnectTimer); clearTimeout(local.draftTimer);
    clearInterval(local.spinTimer); clearTimeout(local.landTimer); clearTimeout(local.closeFallbackTimer);
    room = { code: '', server: null, conn: null, conns: {} };
    state = null; me = { name: me.name, id: null, isHost: false, avatar: me.avatar };
    local = freshLocal();
    ssSet(SS_SESSION, null); setConnBar('');
    show($('btn-resume'), false);
    $('btn-create').disabled = false; $('btn-create').textContent = 'Creează o cameră';
    $('btn-join').disabled = false; $('btn-join').textContent = 'Intră într-o cameră';
    showScreen('start');
  }

  /* ---------- wiring ---------- */
  function wire() {
    buildSettingsUI();
    buildReactions();
    initStart();
    $('btn-start').addEventListener('click', function () { if (me.isHost) hostStartGame(); });
    $('btn-add-bot').addEventListener('click', hostAddBot);
    $('btn-copy-code').addEventListener('click', function () { copyText(room.code, 'Codul a fost copiat'); });
    $('lobby-leave').addEventListener('click', leaveToStart);
    $('btn-finish').addEventListener('click', pressFinish);
    $('btn-mute').addEventListener('click', function () { muted = !muted; lsSet(LS_MUTE, muted ? '1' : '0'); updateMuteButton(); if (!muted) sfx.tick(); });
    updateMuteButton();
    $('btn-next-round').addEventListener('click', function () { if (me.isHost) hostNextRound(); });
    $('btn-rematch').addEventListener('click', function () { if (me.isHost) hostRematch(); });
    $('btn-new-game').addEventListener('click', leaveToStart);
    $('btn-share-result').addEventListener('click', function () {
      var text = resultText();
      if (navigator.share) navigator.share({ title: 'Țomapant', text: text }).catch(function () { });
      else copyText(text, 'Rezultatul a fost copiat');
    });
    $('round-sheet-panel').addEventListener('toggle', function () { if ($('round-sheet-panel').open) renderSheetLive(); });
    window.addEventListener('resize', function () { if (state && state.phase === 'round') { var wide = window.matchMedia('(min-width: 980px)').matches; show($('round-sheet-wide'), wide); show($('round-sheet-panel'), !wide); renderSheetLive(); } });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState !== 'visible' || (!state && !room.code)) return;
      if (state) requestWakeLock();
      if (me.isHost) { hostHeartbeat(); return; }
      // guest back from the background: check the link now instead of waiting
      local.lastPong = now(); local.lastBeat = now();
      if (room.conn) sendToHost('ping', { ts: now() });
      else if (room.code) { local.reconnectUntil = now() + 600000; setConnBar('Conexiunea s-a întrerupt. Se încearcă reconectarea...'); guestTryReconnect(); }
    });
    $('conn-bar').addEventListener('click', function () {
      if (me.isHost || room.conn || !room.code) return;
      local.reconnectUntil = now() + 600000; setConnBar('Conexiunea s-a întrerupt. Se încearcă reconectarea...'); guestTryReconnect();
    });
    window.addEventListener('pagehide', function () { saveSession(); });
  }
  wire();

  /* Hidden hooks for automated tests only. */
  window.__tomapantDev = {
    transport: TRANSPORT_KIND,
    getState: function () { return state; },
    getMe: function () { return me; },
    getLocal: function () { return { deadline: local.deadline, closeAt: local.closeAt, startAt: local.startAt, started: local.started, rtt: local.rtt, finished: local.finished, locked: local.locked, answers: local.answers }; },
    disconnect: function () { if (room.conn) room.conn.close(); },
    mute: function (on) { if (room.conn) room.conn._muted = !!on; },
    libraryBuildMs: LIB.__buildMs,
    librarySizes: (function () { var o = {}; CATS.forEach(function (c) { o[c.id] = LIB[c.id] ? LIB[c.id].size : 0; }); return o; })()
  };
})();
