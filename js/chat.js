/* Чат кімнати — спільний для всіх ігор. Повідомлення йдуть через хоста (він же зберігає історію в стані кімнати);
 * тут — кнопка 💬, вікно з історією (нові знизу) і хмаринка біля того, хто написав.
 * Гра підключає: Chat.init({ send(text), active(), view(), myName() }) і Chat.receive(list, quiet) на повідомлення {t:'chat'}. */
(function () {
  'use strict';
  const MAX = 80, LEN = 200;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hhmm = t => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  let cfg = null, list = [], ids = new Set(), unread = 0, unreadTeam = 0, isOpen = false, btn = null, panel = null, teamMode = false;
  // командний чат (Дурень на пару): cfg.team() → { i, n, c } моєї команди або null; cfg.teamInfo(t) → { n, c }
  const myTeam = () => (cfg && cfg.team && cfg.team()) || null;
  const tInfo = t => (cfg && cfg.teamInfo && cfg.teamInfo(t)) || { n: 'Команда', c: '#7fd1a0' };

  function build() {
    if (btn) return;
    btn = document.createElement('button');
    btn.id = 'chat-btn'; btn.className = 'btn small icon'; btn.title = 'Чат';
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.6A8 8 0 1 1 21 12z" fill="currentColor" fill-opacity=".15"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01" stroke-width="2.6"/></svg><b class="chat-badge hidden"></b>';
    btn.onclick = e => { e.stopPropagation(); toggle(); };
    panel = document.createElement('div');
    panel.id = 'chat-panel'; panel.className = 'hidden';
    panel.innerHTML = `<div class="chat-head"><b>💬 Чат кімнати</b><button class="btn small" data-chat-close title="Закрити">✕</button></div>
      <div class="chat-list"></div>
      <div class="chat-mode hidden"><button type="button" data-mode="all" class="on">💬 Усім</button><button type="button" data-mode="team">🤝 Команді</button></div>
      <form class="chat-form"><input class="chat-in" maxlength="${LEN}" placeholder="Повідомлення…" autocomplete="off" enterkeyhint="send"><button class="btn primary small" type="submit">➤</button></form>`;
    panel.querySelector('[data-chat-close]').onclick = () => toggle(false);
    panel.querySelectorAll('.chat-mode button').forEach(b => { b.onclick = () => { teamMode = b.dataset.mode === 'team'; modeUi(); panel.querySelector('.chat-in').focus(); }; });
    panel.querySelector('form').onsubmit = e => {
      e.preventDefault();
      const inp = panel.querySelector('.chat-in'), t = inp.value.replace(/\s+/g, ' ').trim().slice(0, LEN);
      if (!t || !cfg) return;
      cfg.send(t, !!(teamMode && myTeam()));
      inp.value = '';
    };
    panel.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') toggle(false); });
    document.body.append(panel);
    place();
    setInterval(place, 400);
  }
  // у грі — у верхньому рядку поруч зі звуком; у лобі — окремою круглою кнопкою
  function place() {
    if (!btn) return;
    const on = !!(cfg && cfg.active());
    btn.classList.toggle('hidden', !on);
    if (isOpen && !!myTeam() !== !panel.querySelector('.chat-mode').classList.contains('hidden')) modeUi();
    if (!on && isOpen) toggle(false);
    const inGame = document.body.classList.contains('in-game'), snd = document.getElementById('btn-sound');
    if (inGame && snd && snd.offsetParent) { if (btn.nextSibling !== snd) snd.parentNode.insertBefore(btn, snd); btn.classList.remove('chat-float'); }
    else { if (btn.parentNode !== document.body) document.body.append(btn); btn.classList.add('chat-float'); }
  }
  function modeUi() {
    if (!panel) return;
    const t = myTeam(), box = panel.querySelector('.chat-mode'), inp = panel.querySelector('.chat-in');
    if (!t) teamMode = false;
    box.classList.toggle('hidden', !t);
    if (t) { box.style.setProperty('--tc', t.c); box.querySelector('[data-mode="team"]').textContent = '🤝 ' + t.n; }
    box.querySelectorAll('button').forEach(b => b.classList.toggle('on', (b.dataset.mode === 'team') === teamMode));
    panel.classList.toggle('team-mode', teamMode);
    panel.style.setProperty('--tc', t ? t.c : '');
    inp.placeholder = teamMode ? 'Лише своїй команді…' : 'Повідомлення…';
  }
  function toggle(v) {
    isOpen = v === undefined ? !isOpen : v;
    panel.classList.toggle('hidden', !isOpen);
    if (isOpen) { unread = 0; unreadTeam = 0; badge(); modeUi(); renderList(); setTimeout(() => { if (matchMedia('(pointer: fine)').matches) panel.querySelector('.chat-in').focus(); }, 30); }
  }
  function badge() {
    const b = btn && btn.querySelector('.chat-badge'); if (!b) return;
    b.textContent = unread > 9 ? '9+' : unread; b.classList.toggle('hidden', !unread);
    // є непрочитане від команди — лічильник і кнопка кольору команди
    const t = myTeam();
    b.classList.toggle('team', !!unreadTeam && !!t); btn.classList.toggle('team-new', !!unreadTeam && !!t);
    if (t) { b.style.setProperty('--tc', t.c); btn.style.setProperty('--tc', t.c); }
  }
  function renderList() {
    const box = panel.querySelector('.chat-list'), me = cfg && cfg.myName ? cfg.myName() : '';
    box.innerHTML = list.length ? list.map(m => {
      const tm = m.team != null ? tInfo(m.team) : null;
      return `<div class="chat-m${m.name === me ? ' mine' : ''}${tm ? ' team' : ''}"${tm ? ` style="--tc:${tm.c}"` : ''}><span class="chat-who">${tm ? '🤝 ' : ''}${esc(m.name)} <i>${hhmm(m.ts)}${tm ? ' · ' + esc(tm.n) : ''}</i></span><span class="chat-t">${esc(m.text)}</span></div>`;
    }).join('')
      : '<div class="muted small chat-empty">Тут поки тихо. Напишіть першим 🙂</div>';
    box.scrollTop = box.scrollHeight;
  }
  // елемент гравця на столі за іменем (усі ігри: .opp / .spot / .pk-seat; я — мої карти внизу)
  function seatEl(name) {
    const v = cfg && cfg.view && cfg.view();
    if (v && v.players) {
      const i = v.players.findIndex(p => p && p.name === name);
      if (i >= 0) {
        const el = document.querySelector(`.pk-seat[data-seat="${i}"] .sp-plate, .opp[data-seat="${i}"], .spot[data-seat="${i}"]`);
        if (el && el.offsetParent) return el;
        if (i === v.seat) { const m = document.querySelector('#hand, #me-line, #me'); if (m && m.offsetParent) return m; }
      }
    }
    const li = [...document.querySelectorAll('#l-seats li')].find(x => { const n = x.querySelector('.nm'); return n && n.textContent.trim().startsWith(name); });
    return li && li.offsetParent ? li : null;
  }
  function bubble(m) {
    const el = seatEl(m.name);
    const r = (el || btn).getBoundingClientRect();
    if (!r.width) return;
    const b = document.createElement('div');
    b.className = 'chat-say' + (el ? '' : ' at-btn') + (m.team != null ? ' team' : '');
    if (m.team != null) b.style.setProperty('--tc', tInfo(m.team).c);
    b.innerHTML = (m.team != null ? '🤝 ' : '') + (el ? '' : `<b>${esc(m.name)}:</b> `) + esc(cfg && cfg.fullBubbles || m.text.length <= 90 ? m.text : m.text.slice(0, 88) + '…');
    if (cfg && cfg.fullBubbles) b.classList.add('full');
    document.body.appendChild(b);
    const w = b.offsetWidth, x = Math.max(w / 2 + 6, Math.min(innerWidth - w / 2 - 6, r.left + r.width / 2));
    const below = r.top < b.offsetHeight + 16;
    b.classList.toggle('below', below);
    b.style.left = x + 'px';
    b.style.top = (below ? r.bottom + 10 : r.top - 8) + 'px';
    b.style.setProperty('--ax', (r.left + r.width / 2 - x) + 'px');
    const ms = cfg && cfg.fullBubbles ? Math.min(14000, 3000 + m.text.length * 55) + 3000 : Math.min(7000, 3000 + m.text.length * 45);
    b.animate([{ opacity: 0, transform: `translate(-50%, ${below ? '0' : '-100%'}) scale(.5)` }, { opacity: 1, transform: `translate(-50%, ${below ? '0' : '-100%'}) scale(1.05)`, offset: .06 },
      { opacity: 1, transform: `translate(-50%, ${below ? '0' : '-100%'}) scale(1)`, offset: .9 }, { opacity: 0, transform: `translate(-50%, ${below ? '0' : '-100%'}) scale(.96)` }],
      { duration: ms, easing: 'ease-out', fill: 'forwards' }).finished.then(() => b.remove(), () => b.remove());
  }
  let actx = null;
  function tick() {
    if (localStorage.getItem('bridge.sound') === '0') return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      actx = actx || new AC();
      const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(1046, t); o.frequency.exponentialRampToValueAtTime(1568, t + .08);
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.12, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + .18);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + .2);
    } catch (e) { /* */ }
  }

  window.Chat = {
    init(c) { cfg = c; build(); },
    // нові повідомлення від хоста; quiet — історія при підключенні (без хмаринок і звуку)
    receive(arr, quiet) {
      if (!Array.isArray(arr)) return;
      const me = cfg && cfg.myName ? cfg.myName() : '';
      const fresh = arr.filter(m => m && m.id && !ids.has(m.id));
      if (!fresh.length) return;
      fresh.forEach(m => { ids.add(m.id); list.push(m); });
      list.sort((a, b) => a.ts - b.ts);
      if (list.length > MAX) list = list.slice(-MAX);
      if (isOpen) renderList();
      if (quiet) return;
      fresh.forEach(m => {
        bubble(m);
        if (m.name !== me) { if (!isOpen) { unread++; if (m.team != null) unreadTeam++; } tick(); }
      });
      badge();
    },
    reset() { list = []; ids = new Set(); unread = 0; unreadTeam = 0; teamMode = false; badge(); if (panel) { renderList(); toggle(false); } },
    get history() { return list.slice(); },
    LEN,
  };
  // для хоста: перевірка й створення повідомлення (однаково в усіх іграх)
  const rate = {};
  window.Chat.make = (name, text, team) => {
    text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, LEN);
    if (!text || !name) return null;
    const now = Date.now(), r = (rate[name] || []).filter(t => now - t < 10000);
    if (r.length >= 6) return null;   // не більше 6 повідомлень за 10 с
    r.push(now); rate[name] = r;
    const m = { id: Math.random().toString(36).slice(2, 10) + now.toString(36), name, text, ts: now };
    if (team != null && team >= 0) m.team = team;
    return m;
  };
})();
