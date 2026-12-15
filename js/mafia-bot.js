/* «Мафія» — боти. Бачать лише свій view (як людина): роль, своїх (якщо мафія), свої перевірки, історію голосувань.
 * decide(v) → дія або null; say(v, kind) → фраза для чату (або null). */
(function () {
  'use strict';
  const E = window.MafiaEngine;
  const pick = a => a.length ? a[Math.floor(Math.random() * a.length)] : -1;
  const isM = r => r === 'mafia' || r === 'don';

  // підозра до кожного: хто голосував проти мирних (за відкритими ролями), хто захищав мафію; комісар знає точно
  function suspicion(v) {
    const s = {}, P = v.players;
    P.forEach((p, i) => { s[i] = Math.random() * 1.2; });
    (v.hist || []).forEach(h => {
      const ex = h.exiled;
      Object.entries(h.votes).forEach(([who, t]) => {
        if (t < 0) { s[who] += .3; return; }
        const r = P[t] && P[t].role;
        if (r && !isM(r) && r !== 'maniac') s[who] += 1.3;   // гнав мирного
        if (r && isM(r)) s[who] -= 1.5;
        if (ex != null && ex === +t && P[t].role && !isM(P[t].role)) s[who] += .5;
      });
    });
    (v.notes || []).forEach(n => { if (n.res === 'mafia') s[n.target] += 100; if (n.res === 'town') s[n.target] -= 100; });
    return s;
  }
  function bestOf(list, score) { let b = -1, bs = -Infinity; list.forEach(k => { if (score[k] > bs) { bs = score[k]; b = k; } }); return b; }

  function decide(v) {
    const c = v.can || {}, me = v.seat, role = v.myRole;
    if (v.phase === 'night') {
      // мафія: за кого вже більше голосів своїх — туди ж (щоб не було нічиєї); інакше — найнебезпечніший (знайдений комісар, «чесні» голоси)
      if (c.kill && v.votes[me] == null) {
        const tl = {};
        Object.values(v.votes).forEach(t => { tl[t] = (tl[t] || 0) + 1; });
        const lead = Object.keys(tl).map(Number).filter(t => c.kill.includes(t)).sort((a, b) => tl[b] - tl[a])[0];
        if (lead != null && Math.random() < .9) return { type: 'vote', target: lead };
        const sh = (v.notes || []).find(n => n.res === 'sheriff' && c.kill.includes(n.target));
        if (sh) return { type: 'vote', target: sh.target };
        // мирних, що голосували проти мафії, прибираємо першими
        const s = {}; c.kill.forEach(k => { s[k] = Math.random(); });
        (v.hist || []).forEach(h => Object.entries(h.votes).forEach(([who, t]) => { if (s[who] != null && v.players[t] && v.players[t].ally) s[who] += 1; }));
        return { type: 'vote', target: bestOf(c.kill, s) };
      }
      if (c.check && v.myCheck < 0) {
        const done = new Set((v.notes || []).map(n => n.target));
        const t = pick(c.check.filter(k => !done.has(k)));
        return { type: 'check', target: t >= 0 ? t : pick(c.check) };
      }
      if (c.act && v.myAct < 0) {
        if (role === 'sheriff') {
          const done = new Set((v.notes || []).map(n => n.target)), s = suspicion(v);
          const left = c.act.filter(k => !done.has(k));
          return { type: 'night', target: left.length ? bestOf(left, s) : pick(c.act) };
        }
        if (role === 'doctor') {
          // лікує того, хто «засвітився» (комісар, що відкрився) або себе частіше за інших
          const t = Math.random() < .35 && c.act.includes(me) ? me : pick(c.act);
          return { type: 'night', target: t };
        }
        if (role === 'lover') { const s = suspicion(v); return { type: 'night', target: Math.random() < .6 ? bestOf(c.act, s) : pick(c.act) }; }
        if (role === 'maniac') return { type: 'night', target: pick(c.act) };
      }
      return null;
    }
    if ((v.phase === 'day' || v.phase === 'revote') && c.vote && v.votes[me] == null) {
      const s = suspicion(v);
      if (isM(role)) {
        // мафія: за мирного, на якого вже тиснуть (рідко — за свого, щоб не палитись)
        const tl = {}; Object.values(v.votes).forEach(t => { if (t >= 0) tl[t] = (tl[t] || 0) + 1; });
        const town = c.vote.filter(k => !v.players[k].ally);
        const lead = town.sort((a, b) => (tl[b] || 0) - (tl[a] || 0))[0];
        if (lead != null && tl[lead] && Math.random() < .75) return { type: 'vote', target: lead };
        return { type: 'vote', target: town.length ? pick(town) : pick(c.vote) };
      }
      const t = bestOf(c.vote, s);
      if (s[t] < .9 && Math.random() < .25) return { type: 'vote', target: -1 };   // нема підозр — інколи пропускає
      // мирні часто підхоплюють лідера голосування
      const tl = {}; Object.values(v.votes).forEach(x => { if (x >= 0) tl[x] = (tl[x] || 0) + 1; });
      const lead = c.vote.sort((a, b) => (tl[b] || 0) - (tl[a] || 0))[0];
      if (s[t] < 50 && lead != null && (tl[lead] || 0) >= 2 && Math.random() < .45) return { type: 'vote', target: lead };
      return { type: 'vote', target: t };
    }
    return null;
  }

  const nm = (v, i) => v.players[i] ? v.players[i].name : '…';
  // фраза в чат: kind = 'day' (обговорення), 'mafia' (вночі своїм), 'last' (останнє слово)
  function say(v, kind) {
    const me = v.seat, role = v.myRole;
    if (kind === 'last') return pick(['Ви помиляєтесь… я був ' + (isM(role) ? 'мирним, чесно' : 'мирним') + '.', 'Ну й гаразд. Шукайте далі.', 'Пам’ятайте, хто за мене голосував!', 'Я ще повернусь… привидом.']) || null;
    if (kind === 'mafia') {
      const t = v.votes[me];
      return t != null && t >= 0 ? pick([`Беремо ${nm(v, t)}?`, `Я за ${nm(v, t)}.`, `${nm(v, t)} — забагато знає.`, `Голосую за ${nm(v, t)}, давайте разом.`]) : null;
    }
    const s = suspicion(v), others = v.players.map((p, i) => i).filter(i => i !== me && v.players[i].alive);
    if (!others.length) return null;
    if (role === 'sheriff') {
      const hit = (v.notes || []).find(n => n.res === 'mafia' && v.players[n.target].alive);
      if (hit && Math.random() < .7) return pick([`Я комісар. ${nm(v, hit.target)} — мафія, перевірив уночі!`, `Відкриваюсь: я комісар. ${nm(v, hit.target)} — мафія.`]);
    }
    let t;
    if (isM(role)) { const town = others.filter(k => !v.players[k].ally); t = pick(town.length ? town : others); }
    else t = bestOf(others, s);
    return pick([
      `${nm(v, t)} поводиться дивно.`, `Мені не подобається, як голосував ${nm(v, t)}.`, `Я мирний. Дивіться на ${nm(v, t)}.`,
      `Хто вчора гнав мирного? ${nm(v, t)}, поясни.`, `Пропоную ${nm(v, t)}.`, `${nm(v, t)} занадто тихий…`, 'Я мирний, клянусь.', 'Давайте без поспіху, подумаймо.',
    ]);
  }

  window.MafiaBot = { decide, say, suspicion };
})();
