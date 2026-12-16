/* «Мафія» — боти на Gemini (через наш Cloudflare Worker /ai: ключ Google лежить лише там, у секреті GEMINI_KEY).
 * Кожен бот бачить лише свій view (роль, своїх, свої перевірки) і чат, який бачив би гравець на його місці.
 * MafiaAI.ask(v, chat, kind) → Promise<{ say, target, check }> (target/check — номери місць 0..n-1, -1 = пропуск, null = нічого).
 * Черга: не частіше ніж раз на 1,1 с, до 2 запитів одночасно; 429/помилка → пауза й відмова (гра бере простого бота). */
(function () {
  'use strict';
  const E = window.MafiaEngine;
  const RN = E.ROLE_NAME;
  const isM = r => r === 'mafia' || r === 'don';
  const ROLE_TXT = {
    citizen: 'Мирний житель: нічної дії нема. Вдень шукаєш мафію за поведінкою в чаті й голосуваннями.',
    mafia: 'Мафія: знаєш своїх. Вночі разом з ними обираєте, кого вбити. Вдень удаєш мирного, відводиш підозру від своїх, не палиш їх.',
    don: 'Дон мафії: голосуєш з мафією, кого вбити, і щоночі перевіряєш одного — чи він комісар. Вдень удаєш мирного.',
    sheriff: 'Комісар: щоночі перевіряєш одного гравця — мафія він чи ні. Вдень вирішуй, коли відкритись і назвати мафію (відкриєшся — мафія може вбити).',
    doctor: 'Лікар: щоночі лікуєш одного (можна себе), не того самого дві ночі поспіль. Рятуй тих, кого мафія ймовірно вб’є.',
    lover: 'Коханка (за місто): щоночі йдеш до одного — його нічна дія зривається, а вдень у нього алібі (не голосує, за нього не голосують). Ходи до підозрілих.',
    maniac: 'Маніяк: сам за себе, щоночі вбиваєш одного. Виграєш, коли лишишся один на один. Вдень удаєш мирного.',
  };
  const SYS = `Ти граєш у настільну гру «Мафія» з друзями в онлайн-чаті як звичайний гравець (не ведучий і не помічник).
Правила: мирні (мирний, комісар, лікар, коханка) проти мафії (мафія, дон) і маніяка. Вночі мафія вбиває, вдень усі обговорюють і голосують, кого вигнати.
Місто виграє, коли нема мафії й маніяка; мафія — коли проти неї лишився лише один гравець; маніяк — коли лишився один на один.
Пиши українською, коротко й живо, як людина в чаті (до 140 символів, без лапок, без емодзі-спаму). Ніколи не кажи, що ти ШІ чи бот.
Свою роль розкривай лише якщо це вигідно твоїй команді; мафія й маніяк брешуть, що вони мирні. Не повторюй дослівно чужі й свої попередні повідомлення.
Звертайся до гравців на ім’я. Відповідай ЛИШЕ JSON-об’єктом без пояснень.`;

  const num = i => i + 1;
  function stateText(v, chat) {
    const P = v.players, me = v.seat, p = P[me];
    const L = [];
    L.push(`Ти — ${p.name} (№${num(me)}). Твоя роль: ${RN[v.myRole]}. ${ROLE_TXT[v.myRole]}`);
    const allies = P.map((x, i) => i).filter(i => i !== me && P[i].ally);
    if (allies.length) L.push(`Твої спільники (мафія): ${allies.map(i => `№${num(i)} ${P[i].name}${P[i].alive ? '' : ' (вибув)'}`).join(', ')}.`);
    const notes = (v.notes || []).map(n => {
      const nm = `№${num(n.target)} ${P[n.target].name}`;
      return n.res === 'mafia' ? `ніч ${n.day}: ${nm} — МАФІЯ` : n.res === 'town' ? `ніч ${n.day}: ${nm} — не мафія` : n.res === 'sheriff' ? `ніч ${n.day}: ${nm} — КОМІСАР` : n.res === 'no' ? `ніч ${n.day}: ${nm} — не комісар` : n.res === 'saved' ? `ніч ${n.day}: ти врятував ${nm}` : n.res === 'visit' ? `ніч ${n.day}: ти була в ${nm}` : '';
    }).filter(Boolean);
    if (notes.length) L.push(`Твої таємні знання: ${notes.join('; ')}.`);
    if (v.myRole === 'doctor' && v.lastHeal >= 0) L.push(`Минулої ночі ти лікував №${num(v.lastHeal)} — цієї ночі його не можна.`);
    L.push(`Живі: ${P.map((x, i) => x.alive ? `№${num(i)} ${x.name}${i === me ? ' (ти)' : ''}` : '').filter(Boolean).join(', ')}.`);
    const dead = P.map((x, i) => !x.alive ? `№${num(i)} ${x.name} (${x.death && x.death.how === 'exile' ? 'вигнали вдень' : x.left ? 'вийшов' : 'вбитий вночі'}${x.role ? ', був: ' + RN[x.role].toLowerCase() : ''})` : '').filter(Boolean);
    if (dead.length) L.push(`Вибули: ${dead.join(', ')}.`);
    (v.hist || []).slice(-4).forEach(h => {
      const vs = Object.entries(h.votes).map(([w, t]) => `${P[w].name}→${+t < 0 ? 'пропуск' : P[t].name}`).join(', ');
      L.push(`Голосування, день ${h.day}${h.round === 'revote' ? ' (переголосування)' : ''}: ${vs || 'ніхто'}${h.exiled != null ? `; вигнали ${P[h.exiled].name}` : ''}.`);
    });
    if (v.alibi >= 0 && v.phase !== 'night') L.push(`Сьогодні алібі в №${num(v.alibi)} ${P[v.alibi].name}: він не голосує, за нього не голосують.`);
    if (v.phase === 'day' || v.phase === 'revote') {
      const cur = Object.entries(v.votes || {}).map(([w, t]) => `${P[w].name}→${+t < 0 ? 'пропуск' : P[t].name}`);
      L.push(`Зараз день ${v.day}. Поточні голоси: ${cur.join(', ') || 'ще ніхто'}.`);
    } else if (v.phase === 'night') {
      const cur = Object.entries(v.votes || {}).map(([w, t]) => `${P[w].name}→${P[t].name}`);
      L.push(`Зараз ніч ${v.day}.${cur.length ? ' Голоси мафії: ' + cur.join(', ') + '.' : ''}`);
    }
    const msgs = (chat || []).slice(-40).map(m => `${m.team != null ? '[чат мафії] ' : ''}${m.name}: ${m.text}`);
    L.push(msgs.length ? `Чат (останнє):\n${msgs.join('\n')}` : 'Чат поки порожній.');
    return L.join('\n');
  }
  const list = a => a.map(num).join(', ');
  function taskText(v, kind) {
    const c = v.can || {}, r = v.myRole;
    if (kind === 'night') {
      if (c.kill) return `Ніч. Обери жертву: target — номер з [${list(c.kill)}]. Узгоджуйся зі спільниками (краще всім за одного — при нічиїй ніхто не гине).`
        + (c.check ? ` Також check — номер з [${list(c.check)}], кого перевірити на комісара.` : '')
        + ' say — коротке повідомлення спільникам у таємний чат мафії (можна "").\nФормат: {"target": N' + (c.check ? ', "check": N' : '') + ', "say": "..."}';
      const what = { sheriff: 'кого перевірити', doctor: 'кого лікувати', lover: 'до кого піти', maniac: 'кого вбити' }[r];
      return `Ніч. Обери, ${what}: target — номер з [${list(c.act || [])}].\nФормат: {"target": N}`;
    }
    if (kind === 'vote') {
      return `Час голосувати${v.phase === 'revote' ? ' (переголосування між лідерами)' : ''}: target — номер з [${list(c.vote || [])}], або -1 щоб пропустити. say — коротка репліка в чат (можна "").\nФормат: {"target": N, "say": "..."}`;
    }
    if (kind === 'last') return 'Тебе вигнали. Скажи останнє слово в чат (до 140 символів).\nФормат: {"say": "..."}';
    if (kind === 'reply') return `Тобі щойно написали або про тебе говорять. Відповідай у чат міста. Якщо вже впевнений — можеш проголосувати: target — номер з [${list(c.vote || [])}], -1 пропуск, або null.\nФормат: {"say": "...", "target": N або null}`;
    return `День ${v.day}, обговорення. Напиши одне повідомлення в чат міста: підозри, аргументи, реакція на сказане. Якщо вже впевнений — можеш одразу проголосувати: target — номер з [${list(c.vote || [])}], або null, щоб поки не голосувати.\nФормат: {"say": "...", "target": N або null}`;
  }

  // ---------- черга запитів ----------
  const Q = [];
  let running = 0, lastAt = 0, coolUntil = 0, fails = 0;
  const stat = { ok: 0, err: 0, last: '' };
  function pump() {
    if (!Q.length || running >= 2) return;
    const wait = Math.max(lastAt + 1100 - Date.now(), 0);
    if (wait) { setTimeout(pump, wait); return; }
    const job = Q.shift();
    running++; lastAt = Date.now();
    call(job.body).then(job.ok, job.no).finally(() => { running--; pump(); });
    pump();
  }
  function call(body) {
    if (Date.now() < coolUntil) return Promise.reject(new Error('cool'));
    const url = window.Account && Account.apiUrl;
    if (!url) return Promise.reject(new Error('noapi'));
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000);
    return fetch(url.replace(/\/$/, '') + '/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal })
      .then(r => r.json()).then(r => {
        if (!r || !r.ok) { const e = new Error((r && r.err) || 'bad'); throw e; }
        fails = 0; stat.ok++;
        return r.text;
      }).catch(e => {
        stat.err++; stat.last = e.message; fails++;
        if (/limit|429|cool/.test(e.message)) coolUntil = Date.now() + 30000;
        else if (fails >= 3) coolUntil = Date.now() + 60000;
        if (e.message === 'nokey') coolUntil = Date.now() + 600000;
        throw e;
      }).finally(() => clearTimeout(t));
  }
  function parse(text) {
    const m = String(text || '').match(/\{[\s\S]*\}/);
    if (!m) throw new Error('json');
    return JSON.parse(m[0]);
  }
  const toSeat = (x, n) => x === -1 || x === '-1' ? -1 : (x == null || x === '' || isNaN(+x)) ? null : (+x >= 1 && +x <= n ? +x - 1 : null);

  function ask(v, chat, kind) {
    if (!ready()) return Promise.reject(new Error('off'));
    if (Q.length > 12) return Promise.reject(new Error('busy'));
    const body = { login: Account.login, key: Account.key, sys: SYS, prompt: stateText(v, chat) + '\n\n' + taskText(v, kind) };
    return new Promise((ok, no) => { Q.push({ body, ok, no }); pump(); }).then(text => {
      const o = parse(text), n = v.players.length;
      let say = typeof o.say === 'string' ? o.say.replace(/\s+/g, ' ').trim().replace(/^["«]|["»]$/g, '').slice(0, 200) : '';
      return { say, target: toSeat(o.target, n), check: toSeat(o.check, n) };
    });
  }
  // пробний запит повз чергу — для кнопки «Перевірити ШІ»
  function ping() {
    const url = window.Account && Account.apiUrl;
    if (!url) return Promise.resolve({ ok: false, why: 'ШІ працює лише на сайті (github.io) — локально сервера акаунтів нема.' });
    if (!Account.ok) return Promise.resolve({ ok: false, why: 'Спершу увійдіть в акаунт.' });
    const t0 = Date.now(), ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 25000);
    const body = { login: Account.login, key: Account.key, sys: 'Ти гравець у «Мафію». Відповідай лише JSON.', prompt: 'Привітайся з гравцями одним коротким реченням українською. Формат: {"say": "..."}' };
    return fetch(url.replace(/\/$/, '') + '/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal })
      .then(r => r.json().catch(() => ({ err: 'http' + r.status })))
      .then(r => {
        if (r && r.ok) { coolUntil = 0; fails = 0; let say = ''; try { say = parse(r.text).say || r.text; } catch (e) { say = r.text; } return { ok: true, ms: Date.now() - t0, say: String(say).slice(0, 120), model: r.model || '' }; }
        const e = r && r.err;
        const why = e === 'nokey' ? 'Worker новий, але в ньому нема секрету GEMINI_KEY (Settings → Variables and Secrets).'
          : e === 'limit' ? 'Ліміт запитів вичерпано (Google або 40/хв) — спробуйте за хвилину.'
          : e === 'ai' ? `Google відповів помилкою${r.status ? ' ' + r.status : ''}${r.msg ? ': ' + r.msg : ''}. ${r.status === 400 || r.status === 403 ? 'Перевірте ключ.' : r.status === 404 ? 'Нема такої моделі — задайте GEMINI_MODEL.' : r.status === 503 || r.status === 500 ? 'Google перевантажений — спробуйте ще раз за хвилину (у грі тим часом грають прості боти).' : ''}`
          : e === 'pin' ? 'Сервер не прийняв акаунт — перезайдіть.'
          : e === 'bad' || /^http4/.test(e || '') ? 'Worker ще старий (без /ai) — вставте новий код worker/accounts-worker.js і Deploy.'
          : 'Немає зв’язку з сервером (' + (e || 'net') + ').';
        return { ok: false, why };
      }, () => ({ ok: false, why: 'Немає зв’язку з сервером або він не відповів за 25 с.' }))
      .finally(() => clearTimeout(tm));
  }
  const ready = () => !!(window.Account && Account.ok && Account.apiUrl && Account.server !== false) && Date.now() >= coolUntil;
  window.MafiaAI = { ask, ping, ready, stat, stateText, taskText, get cooling() { return Date.now() < coolUntil; } };
})();
