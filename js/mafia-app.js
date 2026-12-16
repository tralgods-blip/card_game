/* «Мафія» — інтерфейс + хост/гравець (як «Брехун»: хост тримає гру MafiaEngine, керує ботами й фазами, кожному шле лише його view).
 * Стиль «Нуар»: ніч / ранкова газета / день; досьє-фото гравців навколо стола; чат міста й прихований чат мафії; ведучий голосом. */
(function () {
  'use strict';
  const E = window.MafiaEngine, Bot = window.MafiaBot, Net = window.Net;
  const $ = s => document.querySelector(s);

  const LS_HOST = 'mafia.host.v1', LS_CLIENT = 'mafia.client.v1', LS_NAME = 'bridge.name', LS_OPTS = 'mafia.opts.v1', LS_NARR = 'mafia.narr', GAME = 'mafia';
  const BOT_NAMES = ['Остап', 'Марта', 'Тарас', 'Ліна', 'Богдан', 'Ярина', 'Назар', 'Олеся', 'Степан', 'Зоряна', 'Данило', 'Соломія', 'Мирон', 'Ірина'];
  const NICK_COLORS = ['#ff6b5b', '#ffd166', '#c39bff', '#7ef29d', '#ff9ff3', '#ffb86b', '#6ee7e7', '#d4f07a', '#a0c4ff', '#f7a6c8', '#9be7c4', '#e6c07b', '#ff8fab', '#b8f2e6', '#ffc6a5'];
  const MAF_TEAM = 0;
  const ICON = { sheriff: '🔍', doctor: '💉', lover: '💋', maniac: '🔪', mafia: '🔫', don: '🔫' };

  const App = { role: null, code: null, lobby: null, view: null, client: null, netState: '', chan: 'town', mode: 'kill', sys: [] };
  const H = { net: null, seats: [], specs: [], game: null, opts: null, reopenTimer: null, tries: 0, fresh: false, plan: null };

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const cleanName = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 16);
  const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const isM = r => r === 'mafia' || r === 'don';
  function loadJSON(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  let toastTimer = null;
  function toast(msg, ms) {
    const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), ms || 2800);
  }
  function show(id) { ['start', 'lobby', 'game'].forEach(s => $('#' + s).classList.toggle('hidden', s !== id)); document.body.classList.toggle('in-game', id === 'game'); }
  Account.isBusy = () => !!App.role;
  const colorOf = i => NICK_COLORS[i % NICK_COLORS.length];
  const nameOf = (v, i) => {
    if (i == null || i < 0 || !v.players[i]) return '<b>?</b>';
    return i === v.seat ? `<b class="me-nick">${esc(v.players[i].name)}</b>` : `<b class="nick" style="color:${colorOf(i)}">${esc(v.players[i].name)}</b>`;
  };
  const plainName = (v, i) => v.players[i] ? v.players[i].name : '?';
  const hashStr = s => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h); };
  const roleCls = r => isM(r) ? 'r-maf' : r === 'maniac' ? 'r-man' : 'r-town';
  const fmtT = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

  // силуети для фото (власні SVG)
  document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    <symbol id="sil-m" viewBox="0 0 100 120"><path d="M8 120 C10 92 28 82 50 82 C72 82 90 92 92 120 Z" fill="#1c1712"/><path d="M42 80 L50 98 L58 80 Z" fill="#d9cdb4"/><path d="M48 84 L50 104 L52 84 Z" fill="#7a1a12"/>
      <ellipse cx="50" cy="58" rx="16" ry="19" fill="#1c1712"/><ellipse cx="50" cy="40" rx="31" ry="6.5" fill="#120e0a"/><path d="M33 40 C33 22 38 16 50 16 C62 16 67 22 67 40 Z" fill="#120e0a"/><rect x="33" y="33" width="34" height="5" fill="#3a2a1a"/></symbol>
    <symbol id="sil-w" viewBox="0 0 100 120"><path d="M10 120 C14 94 30 84 50 84 C70 84 86 94 90 120 Z" fill="#1c1712"/><path d="M30 70 C26 50 32 30 50 30 C68 30 74 50 70 70 C66 80 34 80 30 70 Z" fill="#120e0a"/>
      <ellipse cx="50" cy="58" rx="14" ry="17" fill="#1c1712"/><ellipse cx="44" cy="30" rx="27" ry="6" fill="#120e0a" transform="rotate(-10 44 30)"/><path d="M30 30 C31 18 40 13 50 14 C60 15 64 22 63 28 Z" fill="#120e0a"/><circle cx="58" cy="24" r="4" fill="#7a1a12"/></symbol>
    <symbol id="sil-c" viewBox="0 0 100 120"><path d="M8 120 C10 92 28 82 50 82 C72 82 90 92 92 120 Z" fill="#231c15"/><path d="M40 82 L50 94 L60 82 Z" fill="#cfc3a8"/>
      <ellipse cx="50" cy="58" rx="16" ry="19" fill="#1c1712"/><ellipse cx="48" cy="40" rx="22" ry="5" fill="#120e0a"/><path d="M30 42 C29 28 40 22 52 23 C63 24 69 31 68 40 Z" fill="#120e0a"/></symbol></defs></svg>`);
  const silOf = name => ['sil-m', 'sil-w', 'sil-c'][hashStr(name) % 3];

  // ---------- звук і ведучий ----------
  App.sound = localStorage.getItem('bridge.sound') !== '0';
  App.narr = localStorage.getItem(LS_NARR) !== '0';
  let actx = null;
  function audio() { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; if (!actx) actx = new AC(); if (actx.state === 'suspended') actx.resume(); return actx; }
  addEventListener('pointerdown', () => { if (App.sound) audio(); }, { once: true });
  function tone(f, d, len, type, vol) {
    const a = audio(); if (!a) return;
    const t = a.currentTime, o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(vol || 0.25, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + len);
    o.connect(g).connect(a.destination); o.start(t + d); o.stop(t + d + len + 0.05);
  }
  const sfx = {
    night() { if (!App.sound) return; tone(196, 0, 1.2, 'triangle', .18); tone(146.8, .35, 1.6, 'triangle', .16); },
    morning() { if (!App.sound) return; [392, 523.3, 659.3].forEach((f, k) => tone(f, k * .14, .7, 'triangle', .15)); },
    vote() { if (navigator.vibrate) try { navigator.vibrate(25); } catch (e) { /* */ } if (!App.sound) return; tone(1200, 0, .06, 'square', .05); },
    death() { if (!App.sound) return; tone(110, 0, .9, 'sine', .4); tone(82, .05, 1.1, 'sawtooth', .06); },
    ding() { if (navigator.vibrate) try { navigator.vibrate(100); } catch (e) { /* */ } if (!App.sound) return; tone(880, 0, .5); tone(1318.5, .12, .5); },
    fanfare() { if (!App.sound) return; [[523.3, 0], [659.3, .14], [784, .28], [1046.5, .42]].forEach(([f, d]) => tone(f, d, .5, 'triangle', .25)); },
  };
  let ukVoice = null;
  function pickVoice() { try { const vs = speechSynthesis.getVoices(); ukVoice = vs.find(x => /^uk/i.test(x.lang)) || vs.find(x => /^ru/i.test(x.lang) && false) || null; } catch (e) { /* */ } }
  if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
  function say(text) {
    if (!App.narr || !('speechSynthesis' in window) || document.hidden) return;
    try { const u = new SpeechSynthesisUtterance(text); u.lang = 'uk-UA'; if (ukVoice) u.voice = ukVoice; u.rate = .92; u.pitch = .75; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { /* */ }
  }
  function renderSoundBtn() {
    const b = $('#btn-sound');
    b.innerHTML = App.sound
      ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/></svg>'
      : '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4z" fill="currentColor"/><path d="m22 9-6 6"/><path d="m16 9 6 6"/></svg>';
    b.classList.toggle('off', !App.sound);
    $('#btn-narr').classList.toggle('off', !App.narr);
    const bp = $('#btn-priv'); bp.textContent = App.priv ? '🙈' : '👁'; bp.classList.toggle('on', App.priv);
    bp.title = App.priv ? 'Режим «Поруч» увімкнено: роль і нічні дії сховані від сусіда. Натисніть — вимкнути' : 'Граєте поруч? Увімкніть — роль і нічні дії сховаються від сусіда';
    $('#btn-narr').title = App.narr ? 'Ведучий читає вголос — вимкнути' : 'Ведучий мовчить — увімкнути';
  }
  let wakeLock = null;
  async function keepAwake(on) {
    try {
      if (on && !wakeLock && 'wakeLock' in navigator && document.visibilityState === 'visible') { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); }
      else if (!on && wakeLock) { const w = wakeLock; wakeLock = null; await w.release(); }
    } catch (e) { /* */ }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && App.view) keepAwake(true); });

  // =====================================================================
  //                               ХОСТ
  // =====================================================================
  const meIdx = () => H.seats.findIndex(s => s.kind === 'host');
  const isBotSeat = s => s.kind === 'bot';
  const autoSeat = i => { const s = H.seats[i]; return s && (isBotSeat(s) || (s.kind === 'human' && !s.online)); };
  const botsOnly = () => { const g = H.game; return !!g && g.players.every((p, i) => (H.seats[i] && H.seats[i].kind === 'bot') || !p.alive); };
  const sp = ms => botsOnly() ? ms / 3 : ms;
  function loadOpts() { const o = loadJSON(LS_OPTS) || {}; return { ...E.DEF_OPTS, ...o }; }

  // хто бачить прихований чат мафії: живі мафіозі, вибулі (бачать усе), усі після кінця гри
  function seesMafia(k) {
    const g = H.game; if (!g || k < 0 || !g.players[k]) return false;
    const p = g.players[k];
    return isM(p.role) || !p.alive || g.phase === 'matchOver';
  }
  // хто може писати й куди
  function canTalk(k, team) {
    const g = H.game;
    if (!g || g.phase === 'matchOver') return !team;
    const p = k >= 0 ? g.players[k] : null;
    if (!p || !p.alive) return false;
    if (team) return isM(p.role) && g.phase === 'night';
    if (g.phase === 'night') return false;
    if (g.phase === 'last') return k === g.exiled;
    return true;
  }
  const chatFor = k => (H.chat || []).filter(m => m.team == null || seesMafia(k));
  function hostChat(name, text, team, seat) {
    const tm = team ? MAF_TEAM : -1;
    if (H.game && !canTalk(seat, !!team)) return;
    const m = Chat.make(name, text, tm);
    if (!m) return;
    H.chat = (H.chat || []).concat(m).slice(-120);
    const msg = { t: 'chat', list: [m] };
    H.seats.forEach((x, k) => { if (m.team != null && !seesMafia(k)) return; if (x.conn) send(x.conn, msg); M().each(k, c => send(c, msg)); });
    if (m.team == null) (H.specs || []).forEach(x => send(x.conn, msg));
    if (m.team == null || seesMafia(meIdx())) onChat([m]);
    hostSave();
    if (m.team == null && H.game) aiReact(seat, text);
  }

  function hostCreate(name) {
    H.chat = []; Chat.reset(); App.sys = [];
    App.code = Net.makeCode();
    H.seats = [{ token: Account.roomToken(App.code), name, kind: 'host', online: true, login: Account.login }];
    H.origHost = H.seats[0].token;
    H.game = null; H.opts = loadOpts(); H.failover = false;
    hostOpen(true);
  }
  function hostResume(saved) {
    App.code = saved.code;
    H.chat = saved.chat || []; Chat.reset(); App.sys = [];
    H.seats = saved.seats.map(s => ({ ...s, conn: null, online: s.kind !== 'human' }));
    const game = saved.game && saved.game.phase !== 'matchOver' ? saved.game : null;
    if (!game) H.seats = H.seats.filter(s => s.kind !== 'human' && s.kind !== 'gone');
    const hs = H.seats.find(s => s.kind === 'host');
    if (hs && Account.ok) { hs.token = Account.roomToken(App.code); hs.login = Account.login; }
    H.origHost = saved.origHost || (hs && hs.token);
    H.game = game; H.opts = { ...loadOpts(), ...(saved.opts || {}) };
    H.failover = false; H.resumeLeft = game ? leftFrom(saved) : null;
    onChat(chatFor(meIdx()), true); App.chatCode = App.code;
    hostOpen(false);
  }
  function hostOpen(fresh) {
    App.role = 'host'; App.backup = null;
    document.body.classList.add('is-host');
    H.fresh = fresh; H.tries = 0; H.phaseKey = null;
    App.netState = 'Підключення до сервера…';
    startHostPeer();
    hostChanged();
  }
  function startHostPeer() {
    clearTimeout(H.reopenTimer); H.reopenTimer = null;
    if (H.net) H.net.close();
    const reopen = ms => { if (H.reopenTimer || App.role !== 'host') return; H.reopenTimer = setTimeout(() => { H.reopenTimer = null; if (App.role === 'host') startHostPeer(); }, ms); };
    H.net = Net.host(App.code, {
      onOpen() { H.tries = 0; App.netState = 'Кімната відкрита — друзі можуть підключатися'; renderAll(); },
      onData: hostOnData,
      onClose: hostOnClose,
      onError(e) {
        if (e.type === 'unavailable-id') {
          if (H.fresh && !H.seats.some(s => s.kind === 'human')) {
            App.code = Net.makeCode();
            const hs = H.seats[meIdx()];
            if (hs && Account.ok) { hs.token = Account.roomToken(App.code); H.origHost = hs.token; }
            hostChanged(); reopen(100); return;
          }
          H.tries++;
          if (H.tries >= (H.failover ? 7 : 3)) { hostYield(); return; }
          App.netState = 'Код кімнати ще зайнятий попереднім підключенням — повторюю…'; renderAll();
          reopen(Math.min(15000, 2500 * H.tries)); return;
        }
        if (e.type === 'peer-unavailable') return;
        App.netState = 'Проблема з мережею (' + e.type + '), повторюю…'; renderAll(); reopen(4000);
      },
    });
  }
  function uniqName(name, exceptIdx) { let n = name, k = 2; while (H.seats.some((s, i) => i !== exceptIdx && s.name === n)) n = name.slice(0, 13) + ' ' + k++; return n; }
  const M = () => H.mirror || (H.mirror = Mirror(H, send));
  function send(conn, d) { try { if (conn && conn.open) conn.send(d); } catch (e) { /* */ } }

  function hostOnData(conn, d) {
    if (!d || typeof d !== 'object') return;
    if (d.t === 'hello') {
      const token = String(d.token || '').slice(0, 64), name = cleanName(d.name) || 'Гравець', login = Account.normLogin(d.login);
      if (!token) return;
      const hist = k => setTimeout(() => send(conn, { t: 'chat', list: k >= 0 ? chatFor(k) : (H.chat || []).filter(m => m.team == null), quiet: true }), 400);
      if (login && (H.seats.some(s => s.login === login && s.token !== token) || H.specs.some(x => x.login === login && x.token !== token))) {
        send(conn, { t: 'err', msg: `Логін «${login}» у цій кімнаті вже зайнятий іншим гравцем. Увійдіть під своїм логіном.`, fatal: true });
        setTimeout(() => conn.close(), 800); return;
      }
      if (M().hello(conn, token, d.dev)) { hist(M().seatOf(conn)); hostChanged(); return; }
      const i = H.seats.findIndex(s => s.kind === 'human' && s.token === token);
      if (i >= 0) {
        const s = H.seats[i];
        if (s.conn && s.conn !== conn) try { s.conn.close(); } catch (e) { /* */ }
        s.conn = conn; s.online = true;
        if (!H.game) s.name = uniqName(name, i);
        hist(i); hostChanged();
        if (token === H.origHost && meTok() !== H.origHost) {
          toast(`${s.name} повернувся — віддаю йому хост назад`, 4000);
          setTimeout(() => { const k = H.seats.findIndex(x => x.token === token); if (k >= 0 && App.role === 'host' && !H.moving) hostTransfer(k); }, 1500);
        }
        return;
      }
      if (H.game) {
        const sp0 = H.specs.find(x => x.token === token);
        if (sp0) sp0.conn = conn;
        else {
          if (H.specs.length + H.seats.length >= 20) { send(conn, { t: 'err', msg: 'Кімната заповнена.', fatal: true }); setTimeout(() => conn.close(), 800); return; }
          H.specs.push({ token, name, conn, login });
          toast(`${name} дивиться гру — зіграє з наступної`, 4000);
        }
        hist(-1); hostChanged(); return;
      }
      if (H.seats.length >= E.MAX_PLAYERS) { send(conn, { t: 'err', msg: 'Кімната заповнена (максимум 15).', fatal: true }); setTimeout(() => conn.close(), 800); return; }
      H.seats.push({ token, name: uniqName(name), kind: 'human', conn, online: true, login, dev: d.dev });
      toast(`${name} приєднується`);
      hist(H.seats.length - 1); hostChanged(); return;
    }
    let i = H.seats.findIndex(s => s.conn === conn);
    if (i < 0) i = M().seatOf(conn);
    if (d.t === 'chat') {
      const sp0 = (H.specs || []).find(x => x.conn === conn);
      if (i < 0 && !sp0) return;
      if (i < 0 && H.game && H.game.phase !== 'matchOver') return;   // глядачі мовчать, поки йде гра
      hostChat(i >= 0 ? H.seats[i].name : sp0.name, d.text, !!d.team, i);
      return;
    }
    if (i >= 0 && d.t === 'act') hostAct(i, d.a);
  }
  function hostOnClose(conn) {
    if (M().drop(conn)) return;
    const si = H.specs.findIndex(x => x.conn === conn);
    if (si >= 0) { H.specs.splice(si, 1); hostChanged(); return; }
    const i = H.seats.findIndex(s => s.conn === conn);
    if (i < 0) return;
    if (M().promote(i)) { hostChanged(); return; }
    const s = H.seats[i];
    s.conn = null; s.online = false;
    if (!H.game) { H.seats.splice(i, 1); toast(`${s.name} вийшов`); }
    else toast(`${s.name} відключився — поки його нема, за нього грає бот`, 4000);
    hostChanged();
  }
  function hostAct(i, a) {
    if (!H.game || H.moving) return;
    if (H.paused) { const m = 'Гра на паузі'; if (H.seats[i] && H.seats[i].kind === 'host') toast(m); else send(H.seats[i] && H.seats[i].conn, { t: 'err', msg: m }); return; }
    const err = E.act(H.game, i, a);
    if (err) { if (H.seats[i] && H.seats[i].kind === 'host') toast(err); else send(H.seats[i] && H.seats[i].conn, { t: 'err', msg: err }); return; }
    hostChanged();
  }

  // ---------- фази: таймер, ранній кінець, план ботів ----------
  const phaseKeyOf = g => g.phase + ':' + g.day + ':' + (g.phase === 'revote' ? 'r' : '') + (g.phase === 'last' ? g.exiled : '');
  function syncPhase() {
    const g = H.game;
    if (!g || g.phase === 'matchOver') { clearTimeout(H.phaseTimer); H.phaseKey = null; H.deadline = 0; H.plan = null; return; }
    if (H.paused) return;
    const key = phaseKeyOf(g);
    if (key !== H.phaseKey) {
      H.phaseKey = key; H.early = false;
      const ms = H.resumeLeft || sp(E.phaseMs(g)); H.resumeLeft = null;
      armPhase(ms);
      H.plan = makePlan(g, ms);
    }
    // усі вже зробили своє — не чекаємо кінця часу
    if (!H.early) {
      const done = g.phase === 'night' ? !E.nightPending(g).length : E.allVoted(g);
      if (done && (g.phase === 'night' || g.phase === 'day' || g.phase === 'revote')) {
        const wait = sp(g.phase === 'night' ? 2500 : 6000);
        if (H.deadline - Date.now() > wait) { H.early = true; armPhase(wait); }
      }
    }
  }
  function armPhase(ms) {
    clearTimeout(H.phaseTimer);
    H.deadline = Date.now() + ms;
    const key = H.phaseKey;
    H.phaseTimer = setTimeout(() => {
      const g = H.game;
      if (!g || H.paused || H.moving || H.phaseKey !== key) return;
      E.endPhase(g);
      hostChanged();
    }, ms);
  }
  // коли який бот діє/говорить у цій фазі (мс від початку)
  function makePlan(g, ms) {
    const now = Date.now(), at = {}, talk = {};
    const r = (a, b) => now + ms * (a + Math.random() * (b - a));
    g.players.forEach((p, i) => {
      if (!p.alive) return;
      const bot = H.seats[i] && isBotSeat(H.seats[i]);
      if (g.phase === 'night') at[i] = bot ? now + Math.min(ms * .6, sp(2500 + Math.random() * 9000)) : r(.85, .9);
      else if (g.phase === 'day') { at[i] = bot ? r(.4, .85) : r(.9, .95); if (bot) talk[i] = H.opts && H.opts.ai ? [r(.03, .2), r(.25, .5), ...(Math.random() < .6 ? [r(.55, .75)] : [])] : [r(.04, .3), ...(Math.random() < .5 ? [r(.35, .7)] : [])]; }
      else if (g.phase === 'revote') at[i] = bot ? r(.2, .7) : r(.85, .9);
      else if (g.phase === 'last' && i === g.exiled && bot) talk[i] = [r(.15, .4)];
    });
    return { at, talk, said: {} };
  }
  // ---------- боти на Gemini ----------
  const aiOn = () => !!(H.opts && H.opts.ai) && window.MafiaAI && MafiaAI.ready();
  const aiSeat = i => isBotSeat(H.seats[i] || {}) && aiOn();
  // ШІ-бот: запит → застосувати, якщо фаза та сама; інакше (помилка/ліміт) — простий бот
  function aiTurn(i, kind, fallback) {
    const g = H.game, P = H.plan;
    if (!g || !P) return;
    P.busy = P.busy || {};
    if (P.busy[i]) return;
    P.busy[i] = 1;
    const key = H.phaseKey, v = E.view(g, i), name = g.players[i].name;
    const still = () => H.game === g && H.phaseKey === key && g.players[i].alive && !H.paused && !H.moving;
    MafiaAI.ask(v, chatFor(i), kind).then(res => {
      P.busy[i] = 0;
      if (!still()) return;
      let changed = false;
      const c = E.canFor(g, i);
      if (kind === 'night') {
        if (c.kill && res.target != null && res.target >= 0) changed = !E.act(g, i, { type: 'vote', target: res.target }) || changed;
        if (c.check && res.check != null && res.check >= 0) changed = !E.act(g, i, { type: 'check', target: res.check }) || changed;
        if (c.act && res.target != null && res.target >= 0) changed = !E.act(g, i, { type: 'night', target: res.target }) || changed;
        if (res.say && c.kill) hostChat(name, res.say, true, i);
        if (E.nightPending(g).includes(i)) fallback();   // ШІ обрав недозволене — доробить простий бот
      } else {
        if (res.say) hostChat(name, res.say, false, i);
        if ((g.phase === 'day' || g.phase === 'revote') && c.vote && res.target != null && g.dayVotes[i] == null) {
          if (E.act(g, i, { type: 'vote', target: res.target }) && kind === 'vote') fallback(); else changed = true;
        } else if (kind === 'vote' && c.vote && g.dayVotes[i] == null) fallback();
      }
      if (changed) hostChanged();
    }, () => { P.busy[i] = 0; if (still()) fallback(); });
  }
  // хтось написав у чат міста — ШІ-боти, яких згадали (або випадковий), відповідають
  function aiReact(fromSeat, text) {
    const g = H.game, P = H.plan;
    if (!g || !P || g.phase !== 'day' || !aiOn()) return;
    const now = Date.now();
    P.reply = P.reply || {};
    const low = String(text).toLowerCase();
    const bots = g.players.map((p, i) => i).filter(i => i !== fromSeat && g.players[i].alive && isBotSeat(H.seats[i]));
    let who = bots.filter(i => { const n = g.players[i].name.toLowerCase(); return low.includes(n.slice(0, Math.max(3, n.length - 2))) || low.includes('№' + (i + 1)); });
    if (!who.length && !(H.seats[fromSeat] && isBotSeat(H.seats[fromSeat])) && Math.random() < .35 && now - (P.lastRand || 0) > 15000) { P.lastRand = now; who = [bots[Math.floor(Math.random() * bots.length)]].filter(x => x != null); }
    who.slice(0, 2).forEach(i => { if (now - (P.reply[i] || 0) < 30000) return; P.reply[i] = now; setTimeout(() => aiTurn(i, 'reply', () => {}), 1500 + Math.random() * 3500); });
  }
  function botTick() {
    const g = H.game, P = H.plan;
    if (App.role !== 'host' || !g || !P || H.paused || H.moving || g.phase === 'matchOver') return;
    const now = Date.now();
    let changed = false;
    g.players.forEach((p, i) => {
      if (!p.alive || !autoSeat(i)) return;
      const bot = isBotSeat(H.seats[i]);
      if (P.at[i] && now >= P.at[i]) {
        const need = g.phase === 'night' ? E.nightPending(g).includes(i) : (g.phase === 'day' || g.phase === 'revote') && g.dayVotes[i] == null && E.canFor(g, i).vote;
        if (need && isBotSeat(H.seats[i]) && aiOn() && !(P.aiTried && P.aiTried[i])) {
          (P.aiTried = P.aiTried || {})[i] = 1;
          P.at[i] = 0;
          const simple = () => { if (P === H.plan) P.at[i] = Date.now(); };   // не вийшло — наступний botTick зробить простий бот
          aiTurn(i, g.phase === 'night' ? 'night' : 'vote', simple);
          return;
        }
        if (need) {
          const a = Bot.decide(E.view(g, i));
          if (a && !E.act(g, i, a)) {
            changed = true;
            if (g.phase === 'night' && a.type === 'vote' && bot && Math.random() < .55) { const v = E.view(g, i), t = Bot.say(v, 'mafia'); if (t) setTimeout(() => hostChat(p.name, t, true, i), 600 + Math.random() * 1500); }
          } else if (!a) P.at[i] = 0;
          if (g.phase === 'night') { const v = E.view(g, i); if (E.nightPending(g).includes(i) && Bot.decide(v)) P.at[i] = now + 900; else P.at[i] = 0; }
          else P.at[i] = 0;
        } else P.at[i] = 0;
      }
      if (bot && P.talk[i]) P.talk[i].forEach((t, k) => {
        const key = i + ':' + k;
        if (now >= t && !P.said[key]) {
          P.said[key] = 1;
          const simple = () => { const line = Bot.say(E.view(g, i), g.phase === 'last' ? 'last' : 'day'); if (line) hostChat(p.name, line, false, i); };
          if (aiOn()) aiTurn(i, g.phase === 'last' ? 'last' : 'talk', simple); else simple();
        }
      });
    });
    if (changed) hostChanged();
  }
  setInterval(botTick, 600);

  function hostSave() {
    if (App.role !== 'host' || H.moving) return;
    RoomTime.touch(GAME, App.code, !!H.game);
    try { const st = hostState(); localStorage.setItem(LS_HOST, JSON.stringify(st)); RoomSync.push(GAME, App.code, 'host', st); } catch (e) { /* */ }
  }
  function lobbyPayload() { return { code: App.code, opts: H.opts, seats: H.seats.map(s => ({ name: s.name, kind: s.kind, online: s.kind !== 'human' || !!s.online })) }; }
  function gameView(i) {
    const v = E.view(H.game, i);
    v.left = H.deadline ? Math.max(0, H.deadline - Date.now()) : null;
    if (H.paused) { v.paused = true; v.left = H.pausedLeft; v.can = {}; }
    v.seats = H.seats.map(s => ({ kind: s.kind, online: s.kind !== 'human' || !!s.online }));
    v.specs = H.specs.map(x => x.name);
    return v;
  }
  function hostChanged() {
    syncPhase();
    hostSave();
    if (H.game) {
      H.seats.forEach((s, i) => { if (s.kind === 'human' && s.conn) send(s.conn, { t: 'view', v: gameView(i) }); M().each(i, c => send(c, { t: 'view', v: gameView(i) })); });
      H.specs.forEach(x => send(x.conn, { t: 'view', v: gameView(-1) }));
      setView(gameView(meIdx()));
    } else {
      const L = lobbyPayload();
      H.seats.forEach((s, i) => { if (s.kind === 'human' && s.conn) send(s.conn, { t: 'lobby', lobby: { ...L, me: i } }); M().each(i, c => send(c, { t: 'lobby', lobby: { ...L, me: i } })); });
      App.lobby = { ...L, me: meIdx() }; App.view = null;
    }
    sendBackup();
    renderAll();
  }

  // ---------- запасна копія, передача хоста ----------
  const meTok = () => { const x = H.seats[meIdx()]; return x ? x.token : ''; };
  function hostState() { return { chat: (H.chat || []).slice(-120), code: App.code, game: H.game, opts: H.opts, ts: Date.now(), seats: H.seats.map(({ conn, ...x }) => x), origHost: H.origHost || '', phaseKey: H.phaseKey, deadline: H.deadline || 0, pausedLeft: H.paused ? H.pausedLeft : null }; }
  // скільки лишилось від фази, що йшла до оновлення сторінки / передачі (а не повний час заново)
  function leftFrom(st) {
    const g = st.game;
    if (!g || !st.phaseKey || st.phaseKey !== phaseKeyOf(g)) return null;
    if (st.pausedLeft) return st.pausedLeft;
    if (!st.deadline) return null;
    return Math.min(E.phaseMs(g), Math.max(4000, st.deadline - Date.now()));
  }
  function successorIdx() {
    const n = H.seats.length, mi = meIdx();
    for (let k = 1; k < n; k++) { const i = (mi + k) % n, x = H.seats[i]; if (x.kind === 'human' && x.conn && x.online) return i; }
    return -1;
  }
  function sendBackup() {
    if (H.backupT) return;
    H.backupT = setTimeout(() => {
      H.backupT = null;
      if (App.role !== 'host' || H.moving) return;
      const i = successorIdx(), x = i >= 0 ? H.seats[i] : null;
      if (H.succConn && (!x || H.succConn !== x.conn)) send(H.succConn, { t: 'backup', state: null });
      H.succConn = x ? x.conn : null;
      if (x) send(x.conn, { t: 'backup', state: hostState() });
    }, 400);
  }
  function hostYield() {
    const st = hostState(), me = H.seats[meIdx()], name = me ? me.name : (cleanName(Account.name) || 'Гравець');
    stopHost(); H.seats = [];
    App.hostFallback = st;
    toast('Гру вже веде інший гравець — підключаюсь до нього…', 4000);
    clientJoin(st.code, name, true);
  }
  function hostTransfer(i) {
    const t = H.seats[i];
    if (H.moving) return;
    if (!t || t.kind !== 'human' || !t.conn || !t.online) { toast('Передати хост можна лише гравцю, який зараз на зв’язку'); return; }
    const mi = meIdx(), me = H.seats[mi], myToken = Account.roomToken(App.code) || rid();
    const seats = H.seats.map((x, k) => { const { conn, ...y } = x; if (k === mi) return { ...y, kind: 'human', token: myToken }; if (k === i) return { ...y, kind: 'host' }; return y; });
    H.moving = true;
    clearTimeout(H.phaseTimer);
    send(t.conn, { t: 'take-host', state: { code: App.code, game: H.game, opts: H.opts, chat: H.chat, seats, origHost: t.token, left: H.deadline ? Math.max(3000, H.deadline - Date.now()) : null } });
    H.seats.forEach((x, k) => { if (x.conn && k !== i) send(x.conn, { t: 'host-moving', name: t.name }); });
    H.specs.forEach(x => send(x.conn, { t: 'host-moving', name: t.name }));
    M().all(c => send(c, { t: 'host-moving', name: t.name }));
    const code = App.code, name = me.name;
    localStorage.removeItem(LS_HOST);
    localStorage.setItem(LS_CLIENT, JSON.stringify({ code, name, token: myToken, ts: Date.now() }));
    RoomSync.push(GAME, code, 'client', { name }, { now: true, demote: true });
    $('#modal-info').classList.add('hidden');
    toast(`Хост тепер — ${t.name}. Перепідключаюсь як гравець…`, 4000);
    setTimeout(() => { stopHost(); H.seats = []; H.moving = false; clientJoin(code, name, true); }, 900);
  }
  function hostTakeover(st, failover) {
    if (App.client) App.client.close();
    App.client = null;
    App.code = st.code; App.chatCode = st.code;
    H.chat = st.chat || []; H.game = st.game || null; H.opts = { ...loadOpts(), ...(st.opts || {}) };
    H.paused = false; H.pausedLeft = null; H.resumeLeft = st.left || leftFrom(st); H.phaseKey = null;
    H.seats = st.seats.map(x => ({ ...x, conn: null, online: x.kind !== 'human' }));
    H.origHost = st.origHost || meTok();
    H.failover = !!failover; H.moving = false; H.specs = [];
    App.backup = null;
    localStorage.removeItem(LS_CLIENT);
    if (!failover) toast('Тепер ви хост — кнопка «Гравці» вгорі', 4000);
    hostOpen(false);
  }
  function clientFailover() {
    const st = App.backup && App.backup.state, myTok = App.token;
    if (!st || !st.seats || !st.seats.some(x => x.token === myTok)) { App.backup = null; return; }
    const old = st.seats.find(x => x.kind === 'host');
    const seats = st.seats.map(x => x.kind === 'host' ? { ...x, kind: 'human' } : x.token === myTok ? { ...x, kind: 'host' } : x);
    App.backup = null;
    hostTakeover({ ...st, seats }, true);
    toast(`${old ? old.name : 'Хост'} відключився — гру тепер ведете ви. Коли повернеться, хост перейде до нього.`, 6000);
  }
  function hostAddBot() {
    if (H.game || H.seats.length >= E.MAX_PLAYERS) return;
    const used = new Set(H.seats.map(s => s.name));
    const name = BOT_NAMES.find(n => !used.has(n)) || uniqName('Бот');
    H.seats.push({ token: 'bot-' + rid(), name, kind: 'bot', online: true });
    hostChanged();
  }
  // «Перевірити ШІ»: один пробний запит через worker → що саме не так, людською мовою
  function aiTest() {
    App.aiSt = { text: '⏳ Питаю Gemini…', cls: '' }; renderAll();
    MafiaAI.ping().then(r => {
      App.aiSt = r.ok ? { text: `✓ ШІ працює (${r.ms} мс${r.model ? ', ' + esc(r.model) : ''}). Відповідь: «${esc(r.say)}»`, cls: 'ok' } : { text: '✗ ' + esc(r.why), cls: 'bad' };
      renderAll();
    });
  }
  function hostSetOpt(k, val) {
    if (H.game) return;
    H.opts = { ...H.opts, [k]: val };
    try { localStorage.setItem(LS_OPTS, JSON.stringify(H.opts)); } catch (e) { /* */ }
    hostChanged();
  }
  function hostStart() {
    if (H.seats.length < E.MIN_PLAYERS) { toast(`Потрібно щонайменше ${E.MIN_PLAYERS} гравці — додайте ботів`); return; }
    H.specs.forEach(x => { if (H.seats.length < E.MAX_PLAYERS) H.seats.push({ token: x.token, name: uniqName(x.name), kind: 'human', conn: x.conn, online: true, login: x.login }); });
    H.specs = [];
    H.chat = [];   // нова гра — чистий чат і журнал
    H.game = E.newMatch(H.seats.map(s => ({ name: s.name, isBot: s.kind === 'bot' })), H.opts);
    H.phaseKey = null;
    hostChanged();
  }
  function hostTogglePause() {
    if (!H.game) return;
    if (!H.paused) {
      H.paused = true;
      H.pausedLeft = H.deadline ? Math.max(5000, H.deadline - Date.now()) : null;
      clearTimeout(H.phaseTimer); H.deadline = 0;
      toast('⏸ Гру поставлено на паузу');
    } else {
      H.paused = false; H.resumeLeft = H.pausedLeft; H.pausedLeft = null; H.phaseKey = null;
      toast('▶ Гру продовжено');
    }
    hostChanged();
  }
  function hostToLobby() {
    H.paused = false; H.pausedLeft = H.resumeLeft = null;
    clearTimeout(H.phaseTimer);
    H.game = null; H.plan = null; H.phaseKey = null;
    H.seats = H.seats.filter(s => s.kind !== 'gone' && (s.kind !== 'human' || s.online));
    hostChanged();
  }
  function hostKick(i) {
    const s = H.seats[i];
    if (!s || s.kind === 'host') return;
    M().kick(i);
    if (s.conn) { send(s.conn, { t: 'kicked' }); setTimeout(() => { try { s.conn.close(); } catch (e) { /* */ } }, 300); }
    if (H.game) { E.removePlayer(H.game, i); s.kind = 'gone'; s.conn = null; s.online = false; }
    else H.seats.splice(i, 1);
    hostChanged();
  }
  function stopHost() {
    clearTimeout(H.backupT); H.backupT = null; H.succConn = null;
    clearTimeout(H.phaseTimer); clearTimeout(H.reopenTimer);
    H.phaseKey = null; H.deadline = 0; H.plan = null;
    H.paused = false; H.pausedLeft = H.resumeLeft = null;
    H.seats.forEach(s => { if (s.conn) try { s.conn.close(); } catch (e) { /* */ } });
    H.specs.forEach(x => { try { x.conn.close(); } catch (e) { /* */ } });
    M().clear();
    H.specs = [];
    if (H.net) H.net.close();
    H.net = null; H.game = null;
  }

  // =====================================================================
  //                              ГРАВЕЦЬ
  // =====================================================================
  const devId = () => { let d = localStorage.getItem('bridge.dev'); if (!d) { d = rid(); localStorage.setItem('bridge.dev', d); } return d; };
  function clientJoin(code, name, keepView) {
    if (App.chatCode !== code) { Chat.reset(); App.sys = []; App.chatCode = code; }
    App.role = 'client'; App.code = code; App.lobby = null; if (!keepView) App.view = null;
    document.body.classList.remove('is-host');
    const saved = loadJSON(LS_CLIENT);
    const token = Account.roomToken(code) || (saved && saved.code === code && saved.token ? saved.token : rid());
    App.token = token; App.hostLostAt = 0;
    localStorage.setItem(LS_CLIENT, JSON.stringify({ code, name, token, ts: Date.now() }));
    RoomSync.push(GAME, code, 'client', { name }, { now: true });
    App.netState = 'Підключення…';
    if (App.client) App.client.close();
    App.client = Net.join(code, {
      onOpen() { App.hostLostAt = 0; App.hostFallback = null; App.netState = 'Підключено до хоста'; App.client.send({ t: 'hello', name, token, login: Account.login, dev: devId() }); renderAll(); },
      onData: clientOnData,
      onLost() { App.hostLostAt = Date.now(); App.netState = 'Зв’язок з хостом втрачено — перепідключаюсь…'; toast(App.netState); renderAll(); },
      onError(e) {
        if (e.type === 'peer-unavailable' && App.hostFallback) { const st = App.hostFallback; App.hostFallback = null; if (App.client) App.client.close(); App.client = null; hostResume(st); return; }
        if (e.type === 'ice-timeout') { App.netState = 'Кімнату знайдено, але з’єднатися з хостом напряму не вдається — спробуйте іншу мережу (Wi-Fi ↔ мобільний). Повторюю…'; renderAll(); return; }
        App.netState = e.type === 'peer-unavailable' ? `Кімнату ${code} не знайдено. Перевірте код або чи відкрита гра в хоста. Повторюю…` : 'Проблема з мережею (' + e.type + '), повторюю…';
        renderAll();
      },
    });
    history.replaceState(null, '', location.pathname + '?room=' + code);
    renderAll();
  }
  function clientOnData(d) {
    if (!d || typeof d !== 'object') return;
    if (d.t === 'lobby') { App.lobby = d.lobby; App.view = null; renderAll(); }
    else if (d.t === 'view') { RoomTime.touch(GAME, App.code, true); setView(d.v); renderAll(); }
    else if (d.t === 'err') { toast(d.msg, 4000); if (d.fatal) leave(); }
    else if (d.t === 'kicked') { toast('Хост прибрав вас з гри', 4000); localStorage.removeItem(LS_CLIENT); leave(); }
    else if (d.t === 'take-host' && d.state) hostTakeover(d.state);
    else if (d.t === 'host-moving') toast(`Хоста передано: ${d.name}. Перепідключення…`, 4000);
    else if (d.t === 'chat') onChat(d.list, d.quiet);
    else if (d.t === 'backup') App.backup = d.state ? { state: d.state, ts: Date.now() } : null;
  }
  function act(a) {
    if (App.role === 'host') hostAct(meIdx(), a);
    else if (App.client && !App.client.send({ t: 'act', a })) toast('Немає зв’язку з хостом');
  }
  function sendChat(text, team) {
    if (App.role === 'host') { const x = H.seats[meIdx()]; hostChat(x ? x.name : (cleanName(Account.name) || 'Хост'), text, team, meIdx()); }
    else if (!App.client || !App.client.send({ t: 'chat', text, team: !!team })) toast('Немає зв’язку з хостом');
  }
  function leave() {
    if (App.role === 'host') { hostSave(); RoomSync.flush(); stopHost(); }
    if (App.client) App.client.close();
    App.client = null; App.role = null; App.view = null; App.lobby = null;
    App.backup = null; App.hostFallback = null; App.hostLostAt = 0;
    App.pick = null; App.seenVotes = new Set();
    $('#modal-phase').classList.add('hidden'); $('#modal-info').classList.add('hidden');
    document.body.classList.remove('is-host', 'mf-night', 'mf-day');
    history.replaceState(null, '', location.pathname);
    try { speechSynthesis.cancel(); } catch (e) { /* */ }
    keepAwake(false);
    renderAll();
  }
  function setView(v) {
    // нова гра (інший match) — чат, системні рядки й журнал з нуля
    if (v && v.match && App.matchId !== v.match) {
      if (App.matchId) { Chat.reset(); App.sys = []; App.seenVotes = new Set(); App.pick = null; App.phaseSeen = null; App.endKey = null; App.paperKey = null; if (App.infoKind === 'log') $('#modal-info').classList.add('hidden'); }
      App.matchId = v.match;
    }
    App.view = v;
    App.deadline = v && v.left != null && !v.paused ? Date.now() + v.left : 0;
    keepAwake(true);
  }

  // =====================================================================
  //                                ЧАТ
  // =====================================================================
  function onChat(list, quiet) {
    if (App.priv) { const t = list.filter(m => m.team != null); if (t.length) Chat.receive(t, true); list = list.filter(m => m.team == null); }
    Chat.receive(list, quiet); renderChat();
  }
  function myCanTalk(team) {
    const v = App.view;
    if (!v || v.phase === 'matchOver') return !team;
    const p = v.seat >= 0 ? v.players[v.seat] : null;
    if (!p || !p.alive) return false;
    if (team) return isM(v.myRole) && v.phase === 'night';
    if (v.phase === 'night') return false;
    if (v.phase === 'last') return v.seat === v.exiled;
    return true;
  }
  function sys(text) { App.sys.push({ ts: Date.now(), text, sys: true }); if (App.sys.length > 60) App.sys = App.sys.slice(-60); }
  function renderChat() {
    const v = App.view, box = $('#msgs');
    if (!v || !box) return;
    // чат мафії — лише вночі (і лише для живої мафії); вдень усі пишуть у чат міста
    const hideMaf = masked() && v.phase !== 'matchOver';
    const maf = isM(v.myRole) && v.players[v.seat] && v.players[v.seat].alive && v.phase === 'night' && !hideMaf;
    App.chan = maf ? 'maf' : 'town';
    const side = $('#side');
    side.classList.toggle('maf', maf);
    $('#chat-h').innerHTML = maf ? '<span>ЧАТ МАФІЇ · 🔒</span>' : '<span>ЧАТ МІСТА</span>';
    const names = new Map(v.players.map((p, i) => [p.name, i]));
    const items = Chat.history.filter(m => !(hideMaf && m.team != null)).map(m => ({ ...m })).concat(App.sys).sort((a, b) => a.ts - b.ts).slice(-150);
    const at = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    box.innerHTML = items.map(m => {
      if (m.sys) return `<div class="msg sys">${m.text}</div>`;
      const i = names.has(m.name) ? names.get(m.name) : -1;
      const t = new Date(m.ts), hh = String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0');
      return `<div class="msg${m.team != null ? ' maf' : ''}"><b style="color:${i >= 0 ? (i === v.seat ? '#ff8b7a' : colorOf(i)) : 'var(--gold)'}">${esc(m.name)}:</b> ${esc(m.text)}<i class="t">${hh}</i></div>`;
    }).join('');
    if (at || App.chatJump) box.scrollTop = box.scrollHeight;
    App.chatJump = false;
    const inp = $('#chat-in'), can = myCanTalk(App.chan === 'maf') && !(hideMaf && v.phase === 'night');
    inp.disabled = !can;
    inp.placeholder = can ? (App.chan === 'maf' ? 'Лише своїм…' : 'Написати місту…')
      : v.phase === 'night' && v.players[v.seat] && v.players[v.seat].alive ? 'Ніч — місто спить' : v.phase === 'last' ? 'Останнє слово — лише вигнаному' : v.seat < 0 ? 'Глядачі мовчать' : 'Ви вибули — лише дивитесь';
  }

  // =====================================================================
  //                              МАЛЮВАННЯ
  // =====================================================================
  function renderAll() {
    Account.live(GAME, App.role && App.code ? { role: App.role, code: App.code } : null);
    renderSoundBtn();
    if (!App.view) { $('#modal-phase').classList.add('hidden'); App.phaseSeen = null; App.endKey = null; }
    if (!App.role) { show('start'); renderResume(); return; }
    if (App.view) { show('game'); renderGame(App.view); return; }
    show('lobby'); renderLobby(App.lobby);
  }
  function renderResume() {
    const box = $('#resume'); box.innerHTML = '';
    const h0 = loadJSON(LS_HOST), c = loadJSON(LS_CLIENT), h = (h0 && RoomSync.fresher(GAME, h0.code, h0.ts)) || h0;
    const showC = c && c.code && (!h || h.code !== c.code) && !RoomSync.hasHost(GAME, c.code);
    const rows = [];
    if (h && h.code) rows.push({ code: h.code, ts: h.ts || 0, text: `<b>Продовжити як хост</b> — кімната ${esc(h.code)}${h.game ? ` <span class="muted">(день ${h.game.day})</span>` : ''}` + RoomTime.html(GAME, h.code, h.ts || 0), go: () => { if (!Account.ok) return Account.open(() => hostResume(h)); hostResume(h); }, del: () => { localStorage.removeItem(LS_HOST); RoomSync.drop(GAME, h.code); } });
    if (showC) rows.push({ code: c.code, ts: c.ts || 0, text: `<b>Повернутися</b> в кімнату ${esc(c.code)}` + RoomTime.html(GAME, c.code, c.ts || 0), go: () => { const j = () => clientJoin(c.code, cleanName($('#in-name').value) || c.name); if (!Account.ok) return Account.open(j); j(); }, del: () => { localStorage.removeItem(LS_CLIENT); RoomSync.drop(GAME, c.code); } });
    rows.push(...RoomSync.rows(GAME, [h && h.code, showC && c.code].filter(Boolean), {
      host: st => { if (!Account.ok) return Account.open(() => hostResume(st)); hostResume(st); },
      client: (code, nm) => { const j = () => clientJoin(code, cleanName($('#in-name').value) || nm || cleanName(Account.name) || 'Гравець'); if (!Account.ok) return Account.open(j); j(); },
    }));
    if (!App.syncAt || Date.now() - App.syncAt > 15000) {
      App.syncAt = Date.now();
      RoomSync.pull(GAME, () => {
        RoomSync.reconcile(GAME, [h0 && h0.code && { code: h0.code, role: 'host', data: h0 }, c && c.code && { code: c.code, role: 'client', data: { name: c.name } }], code => {
          if (h0 && h0.code === code) localStorage.removeItem(LS_HOST);
          if (c && c.code === code) localStorage.removeItem(LS_CLIENT);
        });
        if (!App.role) renderResume();
      });
    }
    rows.sort((a, b) => b.ts - a.ts).forEach(r => {
      const row = document.createElement('div'); row.className = 'resume-row';
      const b = document.createElement('button'); b.className = 'btn rr-main'; b.innerHTML = r.text; b.onclick = r.go;
      const x = document.createElement('button'); x.className = 'btn rr-x'; x.textContent = '✕'; x.title = 'Видалити кімнату'; x.onclick = () => { r.del(); renderResume(); };
      row.append(b, x); box.append(row);
    });
    box.classList.toggle('hidden', !rows.length);
  }

  const ROLE_ORDER = ['mafia', 'don', 'sheriff', 'doctor', 'lover', 'maniac'];
  function rolesLine(cnt) {
    return ['mafia', 'don', 'sheriff', 'doctor', 'lover', 'maniac', 'citizen'].filter(k => cnt[k]).map(k => `${E.ROLE_NAME[k]}${cnt[k] > 1 ? ' ×' + cnt[k] : ''}`).join(' · ');
  }
  function renderLobby(L) {
    const host = App.role === 'host';
    $('#l-code').textContent = App.code || '·····';
    $('#l-net').textContent = App.netState;
    const seats = L ? L.seats : [];
    $('#l-count').textContent = seats.length ? `(${seats.length}/${E.MAX_PLAYERS})` : '';
    $('#l-seats').innerHTML = seats.length ? seats.map((s, i) => [s, i]).sort((a, b) => (a[0].kind === 'bot') - (b[0].kind === 'bot') || (b[0].kind === 'host') - (a[0].kind === 'host') || a[1] - b[1]).map(([s, i]) => `
      <li class="${s.online ? '' : 'off'}"><span class="ico">${s.kind === 'host' ? '👑' : s.kind === 'bot' ? '🤖' : '👤'}</span>
        <span class="nm">${esc(s.name)}${L.me === i ? ' <span class="muted">(ви)</span>' : ''}${s.kind === 'bot' ? ' <span class="muted small">бот</span>' : ''}</span>
        ${host && s.kind === 'human' && s.online ? `<button class="btn small x" data-tohost="${i}" title="Передати хост">👑</button>` : ''}
        ${host && s.kind !== 'host' ? `<button class="btn small x" data-rm="${i}" title="Прибрати">✕</button>` : ''}</li>`).join('') : '<li class="muted">Чекаємо на зв’язок з хостом…</li>';
    $('#btn-addbot').disabled = seats.length >= E.MAX_PLAYERS;
    const o = (L && L.opts) || E.DEF_OPTS, n = Math.max(E.MIN_PLAYERS, seats.length);
    const cnt = E.fitRoles(n, o.roles);
    const seg = (k, vals, lbl) => `<span class="mo-seg">${vals.map(x => `<button type="button" data-opt="${k}" data-val="${x}" class="${o[k] === x ? 'on' : ''}" ${host ? '' : 'disabled'}>${lbl(x)}</button>`).join('')}</span>`;
    $('#l-opts').innerHTML = `<div class="mo">
      <div class="mo-row"><span>Ролі${seats.length < E.MIN_PLAYERS ? ` <span class="muted small">(на ${n})</span>` : ''}</span><span class="mo-seg"><button type="button" data-roles="auto" class="${o.roles ? '' : 'on'}" ${host ? '' : 'disabled'}>Авто</button><button type="button" data-roles="manual" class="${o.roles ? 'on' : ''}" ${host ? '' : 'disabled'}>Вручну</button></span></div>
      ${o.roles && host ? `<div class="mo-roles">${ROLE_ORDER.map(k => `<span class="mo-role">${E.ROLE_NAME[k]} <button type="button" data-rc="${k}" data-d="-1">−</button><b>${cnt[k]}</b><button type="button" data-rc="${k}" data-d="1">+</button></span>`).join('')}<span class="mo-role">Мирні <b>${cnt.citizen}</b></span></div>` : `<div class="muted small">${rolesLine(cnt)}</div>`}
      <div class="mo-row"><span>Обговорення вдень</span>${seg('dayMin', [2, 3, 4, 5], x => x + ' хв')}</div>
      <div class="mo-row"><span>Ніч</span>${seg('nightSec', [30, 45, 60, 90], x => x + ' с')}</div>
      <div class="mo-row"><span>Боти</span>${seg('ai', [true, false], x => x ? '🧠 ШІ (Gemini)' : 'прості')}</div>
      ${o.ai ? `<div class="mo-row"><span class="small ai-st ${App.aiSt ? App.aiSt.cls : ''}">${App.aiSt ? App.aiSt.text : 'ШІ ще не перевіряли'}</span>${host ? '<button type="button" class="btn small" data-aitest>Перевірити ШІ</button>' : ''}</div>` : ''}
      <div class="mo-row"><span>Роль вибулого</span>${seg('showRoles', [true, false], x => x ? 'відкривати' : 'не казати')}</div>
    </div>`;
    $('#btn-start').disabled = seats.length < E.MIN_PLAYERS;
    $('#btn-start').title = seats.length < E.MIN_PLAYERS ? `Потрібно щонайменше ${E.MIN_PLAYERS} гравці — додайте ботів` : '';
  }

  // ---------- гра ----------
  const DESC = {
    citizen: 'Вночі спите. Вдень шукайте мафію в чаті й голосуйте.',
    mafia: 'Вночі разом зі своїми голосуєте, кого вбити. Свої підсвічені червоним, у вас прихований чат.',
    don: 'Голосуєте з мафією, а ще щоночі перевіряєте одного: чи не комісар він (кнопка «Перевірка»).',
    sheriff: 'Щоночі перевіряйте одного гравця — дізнаєтесь, мафія він чи ні.',
    doctor: 'Щоночі лікуйте одного (можна себе). Того самого — не дві ночі поспіль.',
    lover: 'Щоночі приходьте до когось: його нічна дія зірветься, а вдень у нього алібі.',
    maniac: 'Ви самі за себе. Щоночі вбивайте одного. Виграєте, лишившись один на один.',
  };
  const NIGHT_LINE = { citizen: 'Місто спить…', mafia: 'Прокидається мафія', don: 'Прокидається мафія', sheriff: 'Комісар виходить на справу', doctor: 'Лікар на чергуванні', lover: 'Коханка йде в гості', maniac: 'Маніяк виходить на полювання' };
  const touch = matchMedia('(pointer: coarse)').matches;
  // режим «Сидимо поруч»: з першого погляду на екран не видно ні ролі, ні своїх, ні нічних дій — усі екрани однакові.
  // Карта ролі лежить сорочкою; торкнутись її — «підглянути» на 8 с.
  App.priv = localStorage.getItem('mafia.priv') !== '0';
  App.peekUntil = 0;
  const masked = () => App.priv && Date.now() >= App.peekUntil;
  function maskView(v) {
    if (!masked() || v.phase === 'matchOver' || v.seat < 0) return v;
    const night = v.phase === 'night', me = v.players[v.seat];
    const others = v.players.map((p, i) => i).filter(i => i !== v.seat && v.players[i].alive);
    return {
      ...v, masked: true, picked: maskedPick(v),
      players: v.players.map(p => ({ ...p, role: !p.alive && v.opts.showRoles ? p.role : null, ally: false })),
      votes: night ? {} : v.votes, myAct: -1, myCheck: -1, acted: null, notes: [],
      can: night ? (me && me.alive ? { act: others } : {}) : v.can,
    };
  }
  // що підсвічено в замаскованій ночі: свій локальний вибір або справжній нічний хід
  function maskedPick(v) {
    if (v.phase !== 'night') return -1;
    if (App.pick && App.pick.key === v.day) return App.pick.seat;
    const me = v.seat, real = v.votes && v.votes[me] != null ? v.votes[me] : v.myAct >= 0 ? v.myAct : -1;
    return real;
  }
  function peek(on) {
    clearTimeout(App.peekT);
    App.peekUntil = on ? Date.now() + 8000 : 0;
    if (on) App.peekT = setTimeout(() => { App.peekUntil = 0; if (App.view) renderGame(App.view); }, 8050);
    if (App.view) renderGame(App.view);
  }

  function phaseTitle(v) {
    if (v.phase === 'night') return `НІЧ ${v.day}`;
    if (v.phase === 'morning') return `РАНОК ${v.day}`;
    if (v.phase === 'day') return `ДЕНЬ ${v.day} · ОБГОВОРЕННЯ`;
    if (v.phase === 'revote') return `ДЕНЬ ${v.day} · ПЕРЕГОЛОСУВАННЯ`;
    if (v.phase === 'last') return `ДЕНЬ ${v.day} · ОСТАННЄ СЛОВО`;
    return 'КІНЕЦЬ ГРИ';
  }
  function centerLines(v) {
    const me = v.seat >= 0 ? v.players[v.seat] : null, alive = me && me.alive, c = v.can || {};
    const tap = touch ? 'Торкніться фото — вибір, ще раз — зняти' : 'ЛКМ по фото — вибір · ПКМ — зняти';
    if (v.paused) return ['Пауза', App.role === 'host' ? '«Гравці» → ▶ Продовжити гру' : 'Чекаємо, поки хост продовжить'];
    if (v.phase === 'matchOver') return [v.result ? { town: 'Перемогло місто', mafia: 'Перемогла мафія', maniac: 'Переміг маніяк' }[v.result.winner] : 'Гру завершено', ''];
    if (v.phase === 'morning') return ['Місто прокидається', ''];
    if (v.phase === 'night' && v.masked) return ['Місто спить…', `${touch ? 'Торкніться' : 'Натисніть'} свою карту внизу, щоб підглянути роль і зробити хід (8 с). Прикрийте екран від сусіда`];
    if (v.phase === 'night') {
      if (!alive) return [me ? 'Ви вибули' : 'Ніч', me ? 'Ролі всіх відкриті — дивіться, хто кого обирає' : 'Глядачі бачать лише сплячих'];
      const r = v.myRole, line = NIGHT_LINE[r] || 'Місто спить…';
      if (r === 'don' && App.mode === 'check') return [line, v.myCheck >= 0 ? `Перевіряєте ${esc(plainName(v, v.myCheck))}. Вийти з перевірки — кнопка «Перевірка»` : 'Оберіть, кого перевірити: чи не комісар він'];
      if (c.kill) { const mine = v.votes[v.seat]; return [line, mine != null ? `Ваш голос: ${esc(plainName(v, mine))}. ${tap}` : `Оберіть жертву разом зі своїми. ${tap}`]; }
      if (c.act) {
        const what = { sheriff: 'Кого перевірити?', doctor: 'Кого лікувати?', lover: 'До кого підете?', maniac: 'Кого вбити?' }[r];
        return [line, v.myAct >= 0 ? `Обрано: ${esc(plainName(v, v.myAct))}. Можна змінити до кінця ночі` : `${what} ${tap}`];
      }
      return [line, 'Чекайте ранку…'];
    }
    if (v.phase === 'day' || v.phase === 'revote') {
      const voters = v.players.filter((p, i) => p.alive && i !== v.alibi).length, nv = Object.keys(v.votes).length, skip = Object.values(v.votes).filter(t => t < 0).length;
      const stat = `Проголосували ${nv} з ${voters}${skip ? ` · пропустили ${skip}` : ''}`;
      const head = v.phase === 'revote' ? `Хто піде: ${v.cands.map(k => esc(plainName(v, k))).join(' чи ')}?` : 'Кого виганяємо?';
      if (!alive) return [head, stat];
      if (v.seat === v.alibi) return [head, `У вас алібі — сьогодні ви не голосуєте. ${stat}`];
      return [head, `${touch ? 'Торкніться фото — голос' : 'ЛКМ по фото — голос · ПКМ — зняти'}. ${stat}`];
    }
    if (v.phase === 'last') return [`Останнє слово — ${esc(plainName(v, v.exiled))}`, v.seat === v.exiled ? 'Вас вигнали. Напишіть останнє слово в чат' : 'Слухаємо…'];
    return ['', ''];
  }

  // фото гравців — великою сіткою посередині: підбираємо кількість стовпців, за якої картки найбільші
  function layoutPlayers(v) {
    const room = $('#room'), box = $('#players'), N = v.players.length;
    const W = room.clientWidth - 24, H = room.clientHeight - $('#center').offsetHeight - 24;
    const phone = innerWidth <= 700, extra = phone ? 54 : 60;   // підпис + кружечки голосів над фото
    let best = 60, bc = N;
    for (let c = 1; c <= N; c++) {
      const rows = Math.ceil(N / c);
      const byW = (W - (c - 1) * (phone ? 8 : 18)) / c - (phone ? 10 : 22);
      const byH = ((H - (rows - 1) * (phone ? 6 : 10)) / rows - extra) / 1.2;
      const cw = Math.min(byW, byH, phone ? 120 : 190);
      if (cw > best) { best = cw; bc = c; }
    }
    box.style.setProperty('--cw', Math.max(42, Math.floor(best)) + 'px');
    box.style.setProperty('--cols', bc);
  }
  function renderPlayers(v) {
    layoutPlayers(v);
    const night = v.phase === 'night', me = v.seat, c = v.can || {};
    const myP = me >= 0 ? v.players[me] : null, iAlive = myP && myP.alive;
    const votes = {}; Object.entries(v.votes || {}).forEach(([w, t]) => { (votes[t] = votes[t] || []).push(+w); });
    const notes = {};
    (v.notes || []).forEach(n => { notes[n.target] = n; });
    const clickable = i => {
      if (!iAlive || v.paused) return false;
      if (night) return (App.mode === 'check' && c.check ? c.check : c.kill || c.act || []).includes(i);
      return !!c.vote && c.vote.includes(i);
    };
    const seen = App.seenVotes || new Set(), seenNow = new Set();   // кружечки «вискакують» лише нові, а не при кожній перемальовці
    $('#players').innerHTML = v.players.map((p, i) => {
      const cls = ['pl'];
      if (i === me) cls.push('self');
      if (!p.alive) cls.push('dead');
      if (night && (iAlive || v.masked) && i !== me && !p.ally && p.alive) cls.push('sleep');
      else if (night && me < 0 && p.alive) cls.push('sleep');
      if (night && v.masked && v.picked === i) cls.push('picked');
      if (p.ally && p.alive) cls.push('ally');
      if (clickable(i)) cls.push('can');
      const vs = votes[i] || [];
      if (vs.length) cls.push(night ? 'target' : 'nominee');
      if (v.phase === 'revote' && v.cands && v.cands.includes(i)) cls.push('cand');
      if (v.phase === 'last' && v.exiled === i) cls.push('spot');
      if (v.seats && v.seats[i] && !v.seats[i].online) cls.push('off');
      const r = p.role, shown = r && (i !== me || true);
      const sub = !p.alive ? (p.left ? 'вийшов' : p.death && p.death.how === 'exile' ? 'вигнали' : 'вбитий') + (r ? ` · ${E.ROLE_NAME[r].toLowerCase()}` : '')
        : i === me ? 'ви' : p.ally ? E.ROLE_NAME[r].toLowerCase() : (myP && !myP.alive && r) || (v.phase === 'matchOver' && r) ? E.ROLE_NAME[r].toLowerCase() : '';
      let mark = '';
      if (night && i === v.myAct && ICON[v.myRole]) mark = ICON[v.myRole];
      if (night && i === v.myCheck) mark = '🎩';
      if (night && v.acted && !iAlive) { /* вибулі бачать нічні дії */ Object.entries(v.acted).forEach(([w, t]) => { if (+t === i && v.players[w] && ICON[v.players[w].role]) mark += ICON[v.players[w].role]; }); }
      let tag = '';
      const n = notes[i];
      if (n && p.alive || n && !p.alive && n.res !== 'visit') {
        if (n.res === 'mafia') tag = '<span class="tag maf">мафія</span>';
        else if (n.res === 'town') tag = '<span class="tag town">не мафія</span>';
        else if (n.res === 'sheriff') tag = '<span class="tag sher">комісар!</span>';
      }
      if (v.alibi === i && p.alive && v.phase !== 'night') tag += '<span class="tag alibi">💋 алібі</span>';
      const circles = vs.map(w => { const k = (v.phase === 'night' ? 'n' : 'd') + v.day + ':' + w + '>' + i, fresh = !seen.has(k); seenNow.add(k); return `<i class="${w === me ? 'mine' : ''}${fresh ? ' new' : ''}" style="--c:${colorOf(w)}" title="${esc(plainName(v, w))}"></i>`; }).join('');
    App.seenVotes = seenNow;
      return `<div class="${cls.join(' ')}" data-seat="${i}" style="--r:${(hashStr(p.name) % 7) - 3}deg">
        <span class="pl-anchor opp" data-seat="${i}"></span>
        <div class="ph-frame"><span class="clip"></span><svg class="sil" viewBox="0 0 100 120"><use href="#${silOf(p.name)}"/></svg><span class="num">№${i + 1}</span>
          ${!p.alive ? `<span class="stamp">${p.death && p.death.how === 'exile' ? 'ВИГНАНО' : p.left ? 'ВИЙШОВ' : 'ЛІКВІДОВАНО'}</span>` : ''}
          <div class="votes">${circles}</div>${mark ? `<span class="mark">${mark}</span>` : ''}${tag}</div>
        <div class="nm">${p.isBot ? '🤖 ' : ''}${esc(p.name)}<small class="${r && (sub && sub !== 'ви') ? roleCls(r) : ''}">${sub}</small></div>
      </div>`;
    }).join('');
  }

  function paperHTML(v) {
    const m = v.morning || { deaths: [] }, P = v.players;
    const names = m.deaths.map(k => P[k].name);
    const head = !names.length ? 'Ніч минула спокійно' : names.length === 1 ? `Цієї ночі вбито ${names[0]}` : `Цієї ночі вбито ${names.slice(0, -1).join(', ')} і ${names[names.length - 1]}`;
    const sub = m.saved ? 'Лікар устиг: жертву замаху врятовано.' : m.missed ? 'Кажуть, мафія не змогла домовитись.' : names.length ? 'Поліція знайшла капелюх і записку без підпису.' : 'Жодного пострілу — місто здивоване.';
    const roleTxt = k => P[k].role ? `${P[k].name} був${/а$|я$/.test(P[k].name) ? 'а' : ''} — ${E.ROLE_NAME[P[k].role].toLowerCase()}.` : `Ким був${/а$|я$/.test(P[k].name) ? 'а' : ''} ${P[k].name} — таємниця.`;
    const al = v.alibi >= 0 && P[v.alibi] ? `<p>Свідки бачили, що ${esc(P[v.alibi].name)} провів ніч не вдома — сьогодні в нього <b>алібі</b>: не голосує, і за нього не голосують.</p>` : '';
    const k0 = m.deaths[0];
    return `<div class="mast">ВЕЧІРНЄ МІСТО</div><div class="dl"><span>№ ${v.day} · Ранок ${v.day}-го дня</span><span>Ціна — 2 копійки</span></div>
      <h1>${esc(head)}</h1><div class="sub">${esc(sub)}</div>
      <div class="row${k0 == null ? ' nopic' : ''}">${k0 != null ? `<div class="pic"><svg viewBox="0 0 100 120"><use href="#${silOf(P[k0].name)}"/></svg><span class="stamp">ЛІКВІДОВАНО</span></div>` : ''}
        <div class="cols">${m.deaths.map(k => `<p>${esc(roleTxt(k))}</p>`).join('')}
          <p>${names.length ? 'Сусіди кажуть, що вночі чули кроки під вікнами й тихий джаз з бару навпроти.' : 'Мешканці виходять на вулиці й підозріло переглядаються.'}</p>${al}
          <p>Сьогодні — збори на площі. Живих лишилось ${P.filter(p => p.alive).length}.</p></div></div>`;
  }

  function renderMe(v) {
    const me = v.seat, p = me >= 0 ? v.players[me] : null, r = v.myRole;
    const role = $('#role');
    role.classList.toggle('none', !r);
    if (r && App.roleShown !== r) { App.roleShown = r; $('#role-f').innerHTML = MafiaCards.svg(r); }
    const cap = $('#who');
    cap.textContent = !r ? '' : p && !p.alive ? `Вибули · ${E.ROLE_NAME[r].toLowerCase()}` : E.ROLE_NAME[r];
    cap.className = 'role-cap' + (p && !p.alive ? ' dead' : isM(r) ? ' maf' : '');
    if (App.priv) role.classList.toggle('hide', masked());
    role.title = !r ? '' : App.priv ? (masked() ? 'Натисніть — підглянути роль (8 с)' : `${E.ROLE_NAME[r]}: ${DESC[r]}\nНатисніть — сховати`) : `${E.ROLE_NAME[r]}: ${DESC[r]}\nНатисніть — сховати / показати роль`;
    // кнопки
    const c = v.can || {}, a = [];
    if (v.phase === 'night' && c.check && !masked()) a.push(`<button class="btn ${App.mode === 'check' ? 'on' : ''}" data-a="mode">🔍 Перевірка${v.myCheck >= 0 ? ' ✓' : ''}</button>`);
    if ((v.phase === 'day' || v.phase === 'revote') && c.vote) a.push(v.votes[me] === -1 ? '<button class="btn" data-a="unvote">Скасувати пропуск</button>' : '<button class="btn" data-a="skip">Пропустити</button>');
    if (v.phase === 'matchOver') a.push('<button class="btn" data-a="end">Підсумок</button>');
    $('#actions').innerHTML = a.join('');
  }

  function renderGame(v) {
    const night = v.phase === 'night';
    document.body.classList.toggle('mf-night', night);
    document.body.classList.toggle('mf-day', !night);
    if (!night || !v.can || !v.can.check) App.mode = 'kill';
    $('#g-code').textContent = App.code;
    $('#g-round').textContent = `${night ? 'Ніч' : 'День'} ${v.day} · живих ${v.players.filter(p => p.alive).length} з ${v.players.length}`;
    const mv = maskView(v);
    document.body.classList.toggle('mf-masked', !!mv.masked);
    const [t2, hint] = centerLines(mv);
    $('#c1').textContent = phaseTitle(v); $('#c2').innerHTML = t2; $('#hint').innerHTML = hint;
    renderPlayers(mv);
    const paper = $('#paper');
    if (v.phase === 'morning' && v.morning && !App.paperHide) { if (paper.classList.contains('hidden') || App.paperKey !== v.day) { paper.innerHTML = paperHTML(v); paper.classList.remove('hidden'); App.paperKey = v.day; } }
    else paper.classList.add('hidden');
    renderMe(v);
    phaseEffects(v);
    renderChat();
    tickTimer();
    renderEnd(v);
  }
  // на зміну фази: ведучий, звук, системний рядок у чаті
  function phaseEffects(v) {
    const key = v.phase + ':' + v.day + ':' + (v.phase === 'revote' ? 'r' : '') + (v.phase === 'last' ? v.exiled : '');
    if (App.phaseSeen === key) return;
    const first = App.phaseSeen == null;
    App.phaseSeen = key; App.paperHide = false; App.chatJump = true;
    const P = v.players;
    if (v.phase === 'night') {
      const mafia = isM(v.myRole) && P[v.seat] && P[v.seat].alive;
      if (mafia) App.chan = 'maf';
      sys(`🌙 Ніч ${v.day}. Місто засинає.`);
      if (!first) { sfx.night(); say(v.day === 1 ? 'Місто засинає. Прокидається мафія. Мафія знайомиться і обирає жертву.' : 'Місто засинає. Прокидається мафія.'); }
      else say('Місто засинає. Прокидається мафія.');
    } else if (v.phase === 'morning') {
      App.chan = 'town';
      const m = v.morning || { deaths: [] }, names = m.deaths.map(k => P[k].name);
      sys(`☀ Ранок ${v.day}. ${names.length ? 'Вбито: ' + names.map(esc).join(', ') + '.' : 'Ніхто не загинув.'}`);
      if (!first) { sfx.morning(); if (names.length) setTimeout(() => sfx.death(), 900); }
      say(`Місто прокидається. ${names.length ? 'Цієї ночі вбито ' + names.join(' і ') + '.' : 'Цієї ночі ніхто не загинув.'}${m.saved ? ' Лікар врятував жертву.' : ''}`);
    } else if (v.phase === 'day') {
      sys(`🗣 День ${v.day}: обговорення й голосування.`);
      say('Час обговорення. Голосуйте, кого вигнати з міста.');
    } else if (v.phase === 'revote') {
      sys(`⚖ Голоси розділились. Переголосування: ${v.cands.map(k => esc(P[k].name)).join(' чи ')}.`);
      say('Голоси розділились. Переголосування між ' + v.cands.map(k => P[k].name).join(' і ') + '.');
    } else if (v.phase === 'last') {
      sys(`🚪 Місто вирішило: ${esc(P[v.exiled].name)} іде. Останнє слово.`);
      say('Місто вирішило. Останнє слово має ' + P[v.exiled].name + '.');
      if (!first) sfx.death();
    } else if (v.phase === 'matchOver' && v.result) {
      const w = v.result.winner;
      sys(`🏁 ${{ town: 'Перемогло місто!', mafia: 'Перемогла мафія!', maniac: 'Переміг маніяк!' }[w]}`);
      say({ town: 'Мафію знищено. Перемогло місто.', mafia: 'Місто впало. Перемогла мафія.', maniac: 'Місто спорожніло. Переміг маніяк.' }[w]);
      if (!first) sfx.fanfare();
    }
    // мій вихід уночі — коротке нагадування (раз за ніч)
    if (v.phase === 'night' && !first && v.seat >= 0 && v.players[v.seat].alive && (App.priv || (v.can && (v.can.kill || v.can.act)))) setTimeout(() => sfx.ding(), 1400);
  }
  function tickTimer() {
    const v = App.view, el = $('#g-timer');
    if (!el) return;
    const live = v && App.deadline && v.phase !== 'matchOver' && !v.paused;
    const left = live ? Math.max(0, App.deadline - Date.now()) : 0;
    el.classList.toggle('hidden', !live);
    el.classList.toggle('warn', live && left < 10000);
    if (live) el.textContent = '⏱ ' + fmtT(left);
  }
  setInterval(tickTimer, 500);

  function feedHTML(e, v) {
    const who = i => nameOf(v, i);
    const rn = r => r ? ` <span class="${roleCls(r)}">(${E.ROLE_NAME[r].toLowerCase()})</span>` : '';
    switch (e.kind) {
      case 'start': return `Гра почалась: ${e.n} гравців — ${rolesLine(e.counts)}.`;
      case 'night': return `<div class="lg-n">🌙 Ніч ${e.day}</div>`;
      case 'morning': return `☀ Ранок ${e.day}: ${e.deaths.length ? 'вбито ' + e.deaths.map(d => who(d.seat) + rn(d.role)).join(', ') : 'ніхто не загинув'}${e.saved ? ' · лікар врятував' : ''}${e.alibi >= 0 ? ` · алібі в ${who(e.alibi)}` : ''}`;
      case 'day': return `🗣 День ${e.day}: обговорення`;
      case 'revote': return `⚖ Нічия — переголосування: ${e.cands.map(who).join(', ')}`;
      case 'exile': return `🚪 Вигнали ${who(e.seat)} (${e.votes} гол.)`;
      case 'exiled': return `${who(e.seat)} іде з міста${rn(e.role)}`;
      case 'noexile': return 'Ніхто не набрав більшості — ніхто не йде';
      case 'left': return `${who(e.seat)} виходить з гри${rn(e.role)}`;
      case 'end': return `🏁 ${{ town: 'Перемогло місто', mafia: 'Перемогла мафія', maniac: 'Переміг маніяк' }[e.winner]}`;
      default: return '';
    }
  }
  function renderEnd(v) {
    const m = $('#modal-phase');
    if (v.phase !== 'matchOver' || !v.result) { m.classList.add('hidden'); return; }
    const key = App.code + ':' + v.seq;
    if (App.endKey === key && m.classList.contains('hidden') && App.endClosed) return;
    if (App.endKey !== key) { App.endKey = key; App.endClosed = false; }
    const w = v.result.winner, P = v.players, host = App.role === 'host';
    const mine = v.seat >= 0 && v.result.winners.includes(v.seat);
    m.querySelector('.modal').innerHTML = `<button class="btn small close" data-endclose>✕</button>
      <div class="end-head ${w}">${{ town: 'Перемогло місто', mafia: 'Перемогла мафія', maniac: 'Переміг маніяк' }[w]}</div>
      <div class="end-sub">${v.seat >= 0 ? (mine ? 'Ви перемогли! 🎉' : 'Цього разу не пощастило') : ''} · днів: ${v.day}</div>
      <div class="end-grid">${P.map((p, i) => `<div class="end-p${v.result.winners.includes(i) ? ' win' : ''}${p.alive ? '' : ' dead'}"><div class="end-role">${MafiaCards.svg(p.role)}</div>${nameOf(v, i)}<div class="how">${p.alive ? 'живий' : p.left ? 'вийшов' : p.death.how === 'exile' ? `вигнали, день ${p.death.day}` : `вбитий, ніч ${p.death.day}`}</div></div>`).join('')}</div>
      <div class="row end-row">${host ? '<button class="btn primary" data-host="lobby">Нова гра</button>' : '<span class="muted">Чекаємо на хоста…</span>'}<button class="btn" data-open="log">Журнал</button></div>`;
    m.querySelector('.modal').classList.add('wide');
    m.classList.remove('hidden');
  }

  // ---------- вікна ----------
  function rulesHTML() {
    const t = document.createElement('div');
    t.innerHTML = $('#rules-tpl').innerHTML;
    t.querySelector('#rule-roles').innerHTML = E.ROLES.map(r => `<div title="${E.ROLE_NAME[r]}">${MafiaCards.svg(r)}</div>`).join('');
    const rows = [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map(n => { const c = E.autoRoles(n); return `<tr><td>${n}</td><td>${c.mafia + c.don}${c.don ? ' (з них дон)' : ''}</td><td>${c.sheriff}</td><td>${c.doctor || '—'}</td><td>${c.lover || '—'}</td><td>${c.maniac || '—'}</td><td>${n - c.mafia - c.don - c.sheriff - c.doctor - c.lover - c.maniac}</td></tr>`; }).join('');
    t.querySelector('#rule-table').innerHTML = '<tr><th>Гравців</th><th>Мафія</th><th>Комісар</th><th>Лікар</th><th>Коханка</th><th>Маніяк</th><th>Мирні</th></tr>' + rows;
    return t.innerHTML;
  }
  function openInfo(kind) {
    App.infoKind = kind;
    const box = $('#modal-info'), m = box.querySelector('.modal');
    let html = '<button class="btn small close" data-close>✕</button>';
    const v = App.view;
    if (kind === 'rules') html += rulesHTML();
    else if (kind === 'deck') html += '<h2>Ролі</h2><div class="deck-grid">' + E.ROLES.map(r => `<div title="${E.ROLE_NAME[r]}">${MafiaCards.svg(r)}</div>`).join('') + '</div><p class="muted small">Свої малюнки ролей можна буде додати пізніше.</p>';
    else if (kind === 'log' && v) html += '<h2>Журнал</h2><div class="log">' + (v.feed || []).map(e => `<div>${feedHTML(e, v)}</div>`).join('') + '</div>';
    else if (kind === 'menu') {
      html += `<h2>Меню</h2><div class="choice">
        <button class="btn" data-acct><b>👤 Акаунт: ${esc(Account.login || '—')}</b>Логін і PIN — один на всі ігри.</button>
        <button class="btn" data-open="rules"><b>Правила гри</b>Ролі, ніч і день, хто перемагає.</button>
        <button class="btn" data-open="deck"><b>Ролі</b>Усі карти ролей.</button>
        ${App.role === 'host' && H.game ? '<button class="btn" data-host="lobby"><b>Завершити гру</b>Повернутися в лобі.</button>' : ''}
        <button class="btn" data-leave><b>Вийти з кімнати</b>${App.role === 'host' ? 'Гра збережеться — можна продовжити.' : 'Можна повернутися з головного екрана.'}</button>
        <button class="btn" data-home><b>Інші ігри</b>Меню ігор.</button></div>`;
    } else if (kind === 'players' && App.role === 'host') {
      html += '<h2>Гравці</h2><div class="plist">' + H.seats.map((s, i) => [s, i]).sort((a, b) => (a[0].kind === 'bot') - (b[0].kind === 'bot') || (b[0].kind === 'host') - (a[0].kind === 'host') || a[1] - b[1]).map(([s, i]) => {
        const p = H.game && H.game.players[i];
        return `<div class="pl-row"><span>${s.kind === 'host' ? '👑' : s.kind === 'bot' ? '🤖' : s.kind === 'gone' ? '🚪' : '👤'} <b>${esc(s.name)}</b>
          <span class="muted small">${s.kind === 'human' ? (s.online ? 'онлайн' : 'офлайн — грає бот') : s.kind === 'bot' ? 'бот' : s.kind === 'gone' ? 'вийшов' : 'хост (ви)'}${p ? (p.alive ? '' : ' · вибув') : ''}</span></span>
          <span class="pl-btns">${s.kind !== 'host' && s.kind !== 'gone' ? `<button class="btn small danger" data-kick="${i}">Кікнути</button>` : ''}
          ${s.kind === 'human' ? `<button class="btn small" data-tohost="${i}" ${s.online ? '' : 'disabled'}>Передати хост</button>` : ''}</span></div>`;
      }).join('') + '</div>' + (H.specs.length ? `<p class="muted small">Дивляться: ${H.specs.map(x => esc(x.name)).join(', ')}</p>` : '')
        + (H.game && H.game.phase !== 'matchOver' ? `<div class="row"><button class="btn ${H.paused ? 'primary' : ''}" data-host="pause">${H.paused ? '▶ Продовжити гру' : '⏸ Пауза'}</button></div>` : '');
    } else return;
    m.innerHTML = html;
    m.classList.toggle('wide', kind === 'rules' || kind === 'log' || kind === 'deck');
    box.classList.remove('hidden');
  }

  // ---------- клік по фото ----------
  function clickSeat(i, right) {
    const v = App.view;
    if (!v || v.paused) return;
    const c = v.can || {}, me = v.seat;
    if (v.phase === 'night' && masked() && me >= 0 && v.players[me].alive) {
      if (i === me || !v.players[i].alive) return;
      const same = maskedPick(v) === i;
      App.pick = right || same ? { key: v.day, seat: -1 } : { key: v.day, seat: i };
      if (App.pick.seat < 0) {
        if (c.kill && v.votes[me] != null) act({ type: 'unvote' });
        else if (c.act && v.myAct >= 0) act({ type: 'cancel', what: 'act' });
      } else {
        sfx.vote();
        if (c.kill && c.kill.includes(i)) act({ type: 'vote', target: i });
        else if (c.act && c.act.includes(i)) act({ type: 'night', target: i });
      }
      renderGame(v);
      return;
    }
    if (v.phase === 'night') {
      App.pick = null;   // справжній хід (підглянули) — підсвітка далі за ним
      if (App.mode === 'check' && c.check) {
        if (right || v.myCheck === i) { if (v.myCheck === i) act({ type: 'cancel', what: 'check' }); return; }
        if (c.check.includes(i)) { act({ type: 'check', target: i }); sfx.vote(); }
        return;
      }
      if (c.kill) {
        if (right || v.votes[me] === i) { if (v.votes[me] === i) act({ type: 'unvote' }); return; }
        if (c.kill.includes(i)) { act({ type: 'vote', target: i }); sfx.vote(); }
        else if (v.players[i] && v.players[i].ally) toast('Це свій');
        return;
      }
      if (c.act) {
        if (right || v.myAct === i) { if (v.myAct === i) act({ type: 'cancel', what: 'act' }); return; }
        if (c.act.includes(i)) { act({ type: 'night', target: i }); sfx.vote(); }
        else if (v.myRole === 'doctor' && i === v.lastHeal) toast('Одного й того самого не можна лікувати дві ночі поспіль');
        return;
      }
      return;
    }
    if (v.phase === 'day' || v.phase === 'revote') {
      if (!c.vote) { if (!right && v.seat === v.alibi) toast('У вас алібі — сьогодні ви не голосуєте'); return; }
      if (right || v.votes[me] === i) { if (v.votes[me] === i) act({ type: 'unvote' }); return; }
      if (c.vote.includes(i)) { act({ type: 'vote', target: i }); sfx.vote(); }
      else if (i === v.alibi) toast('У цього гравця алібі — за нього сьогодні не голосують');
    }
  }

  // =====================================================================
  //                                 ПОДІЇ
  // =====================================================================
  function init() {
    const live = Account.live(GAME);
    const inName = $('#in-name');
    inName.value = localStorage.getItem(LS_NAME) || '';
    const q = new URLSearchParams(location.search), room = Net.normCode(q.get('room'));
    if (room) $('#in-code').value = room;
    const needName = after => {
      if (!Account.ok) { Account.open(after); return null; }
      const n = cleanName(inName.value) || cleanName(Account.name);
      if (!n) { toast('Вкажіть ім’я в грі у вікні акаунта'); Account.open(after); return null; }
      localStorage.setItem(LS_NAME, n); return n;
    };
    $('#btn-create').onclick = () => { const n = needName(() => $('#btn-create').click()); if (n) hostCreate(n); };
    $('#btn-join').onclick = () => {
      const n = needName(() => $('#btn-join').click()), c = Net.normCode($('#in-code').value);
      if (!n) return;
      if (c.length < 4) { toast('Введіть код кімнати'); return; }
      clientJoin(c, n);
    };
    $('#btn-addbot').onclick = hostAddBot;
    $('#btn-start').onclick = hostStart;
    $('#btn-leave').onclick = leave;
    $('#btn-home').onclick = () => { leave(); location.href = 'index.html?menu'; };
    $('#btn-copy').onclick = () => {
      const url = location.origin + location.pathname + '?room=' + App.code;
      (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => toast('Посилання скопійовано'), () => toast(url, 6000));
    };
    $('#l-seats').onclick = e => {
      if (App.role !== 'host') return;
      const t = e.target.closest('[data-tohost]'); if (t) { hostTransfer(+t.dataset.tohost); return; }
      const b = e.target.closest('[data-rm]'); if (b) hostKick(+b.dataset.rm);
    };
    $('#l-opts').onclick = e => {
      if (App.role !== 'host') return;
      if (e.target.closest('[data-aitest]')) { aiTest(); return; }
      const b = e.target.closest('[data-opt]');
      if (b) { const k = b.dataset.opt, raw = b.dataset.val; hostSetOpt(k, k === 'showRoles' || k === 'ai' ? raw === 'true' : +raw); return; }
      const r = e.target.closest('[data-roles]');
      if (r) { hostSetOpt('roles', r.dataset.roles === 'auto' ? null : E.fitRoles(Math.max(E.MIN_PLAYERS, H.seats.length), H.opts.roles)); return; }
      const rc = e.target.closest('[data-rc]');
      if (rc) {
        const n = Math.max(E.MIN_PLAYERS, H.seats.length), cur = E.fitRoles(n, H.opts.roles), k = rc.dataset.rc;
        const want = { ...cur, [k]: Math.max(0, cur[k] + +rc.dataset.d) };
        delete want.citizen;
        const got = E.fitRoles(n, want);
        if (got[k] === cur[k]) toast(+rc.dataset.d > 0 ? 'Більше не можна: має лишитись хоч один мирний, а мафії — менше половини' : 'Менше не можна');
        hostSetOpt('roles', got);
      }
    };
    setInterval(() => { if (App.role === 'client' && App.backup && App.hostLostAt && Date.now() - App.hostLostAt > 20000) clientFailover(); }, 2000);
    $('#btn-menu').onclick = () => openInfo('menu');
    $('#btn-sound').onclick = () => { App.sound = !App.sound; localStorage.setItem('bridge.sound', App.sound ? '1' : '0'); if (App.sound) sfx.ding(); renderSoundBtn(); };
    $('#btn-narr').onclick = () => { App.narr = !App.narr; localStorage.setItem(LS_NARR, App.narr ? '1' : '0'); if (!App.narr) try { speechSynthesis.cancel(); } catch (e) { /* */ } else say('Ведучий з вами.'); renderSoundBtn(); };
    $('#role').onclick = () => { if (App.priv) peek(masked()); else $('#role').classList.toggle('hide'); };
    $('#btn-priv').onclick = () => {
      App.priv = !App.priv; localStorage.setItem('mafia.priv', App.priv ? '1' : '0');
      App.peekUntil = 0; $('#role').classList.remove('hide');
      toast(App.priv ? '🙈 Режим «Поруч»: роль і нічні дії сховані, торкніться карти, щоб підглянути' : '👁 Режим «Поруч» вимкнено: усе видно одразу', 4000);
      renderSoundBtn(); if (App.view) renderGame(App.view);
    };
    $('#paper').onclick = () => { App.paperHide = true; $('#paper').classList.add('hidden'); };
    $('#players').addEventListener('click', e => { const p = e.target.closest('.pl'); if (p) clickSeat(+p.dataset.seat, false); });
    $('#players').addEventListener('contextmenu', e => { const p = e.target.closest('.pl'); if (!p) return; e.preventDefault(); clickSeat(+p.dataset.seat, true); });
    $('#actions').onclick = e => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      const k = b.dataset.a;
      if (k === 'mode') { App.mode = App.mode === 'check' ? 'kill' : 'check'; renderGame(App.view); }
      else if (k === 'skip') { act({ type: 'vote', target: -1 }); sfx.vote(); }
      else if (k === 'unvote') act({ type: 'unvote' });
      else if (k === 'end') { App.endClosed = false; App.endKey = null; renderEnd(App.view); }
    };
    $('#side').addEventListener('click', e => { const b = e.target.closest('[data-chan]'); if (b) { App.chan = b.dataset.chan; App.chatJump = true; renderChat(); $('#chat-in').focus(); } });
    $('#chat-form').onsubmit = e => {
      e.preventDefault();
      const inp = $('#chat-in'), t = inp.value.replace(/\s+/g, ' ').trim().slice(0, 200);
      if (!t) return;
      sendChat(t, App.chan === 'maf');
      inp.value = '';
    };
    $('#chat-in').addEventListener('keydown', e => e.stopPropagation());
    addEventListener('resize', () => { if (App.view) renderGame(App.view); });
    document.addEventListener('click', e => {
      const o = e.target.closest('[data-open]'); if (o) { openInfo(o.dataset.open); return; }
      const h = e.target.closest('[data-host]');
      if (e.target.closest('[data-home]')) { leave(); location.href = 'index.html?menu'; return; }
      if (h && App.role === 'host' && h.dataset.host === 'lobby') { $('#modal-info').classList.add('hidden'); $('#modal-phase').classList.add('hidden'); hostToLobby(); return; }
      if (h && App.role === 'host' && h.dataset.host === 'pause') { hostTogglePause(); if (H.paused) openInfo('players'); else $('#modal-info').classList.add('hidden'); return; }
      if (e.target.closest('[data-leave]')) { $('#modal-info').classList.add('hidden'); leave(); }
      if (e.target.closest('[data-acct]')) { $('#modal-info').classList.add('hidden'); Account.open(); }
      if (e.target.closest('[data-endclose]')) { App.endClosed = true; $('#modal-phase').classList.add('hidden'); }
    });
    $('#modal-info').addEventListener('click', e => {
      if (e.target.id === 'modal-info' || e.target.closest('[data-close]')) { $('#modal-info').classList.add('hidden'); return; }
      const k = e.target.closest('[data-kick]');
      if (k && App.role === 'host') { if (k.dataset.sure) { hostKick(+k.dataset.kick); openInfo('players'); } else { k.dataset.sure = '1'; k.textContent = 'Точно?'; } return; }
      const th = e.target.closest('[data-tohost]');
      if (th && App.role === 'host') hostTransfer(+th.dataset.tohost);
    });
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      const mi = $('#modal-info');
      if (!mi.classList.contains('hidden')) mi.classList.add('hidden'); else if (App.role) openInfo('menu');
    });
    renderAll();
    const nm = cleanName(inName.value) || cleanName(Account.name);
    if (live && live.code && Account.ok) {
      const h = loadJSON(LS_HOST);
      if (live.role === 'host' && h && h.code === live.code) hostResume(h);
      else if (live.role === 'client') clientJoin(live.code, nm || 'Гравець');
    } else if (room && nm && Account.ok) {
      const h = loadJSON(LS_HOST);
      if (h && h.code === room) hostResume(h); else clientJoin(room, nm);
    }
  }

  // плаваючий чат (js/chat.js) — лише в лобі; у грі чат — праворуч (на телефоні — знизу)
  Chat.init({
    send: text => sendChat(text, false),
    active: () => !!App.role && !App.view,
    view: () => App.view,
    myName: () => { const v = App.view, L = App.lobby; if (v && v.seat >= 0 && v.players[v.seat]) return v.players[v.seat].name; return L && L.seats && L.seats[L.me] ? L.seats[L.me].name : ''; },
    teamInfo: () => ({ n: 'Мафія', c: '#e0473a' }),
    fullBubbles: true,   // у хмаринці — увесь текст, і тримається на 3 с довше
  });

  window.MafiaDebug = { App, H, E, act, hostTransfer, clientFailover, hostResume, clientJoin, hostCreate, hostAddBot, hostStart, hostChanged, hostKick, hostToLobby, hostTogglePause, hostSetOpt, openInfo, leave, botTick };
  init();
})();
