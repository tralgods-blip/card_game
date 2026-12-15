/* «Розумний» бот. Бачить лише те, що й звичайний гравець (view): свою руку,
 * кількість карт у суперників, стіл. Повертає дію для Engine.act або null. */
(function (root) {
  'use strict';
  const E = root.Engine || require('./engine.js');

  const AVG_CARD = 9; // середня кількість очок однієї невідомої карти

  function suitCounts(cards) {
    const m = { S: 0, C: 0, D: 0, H: 0 };
    cards.forEach(c => { if (c.r !== 'J') m[c.s] += 1 + E.cardPoints(c) / 40; });
    return m;
  }

  function bestSuit(hand) {
    const m = suitCounts(hand);
    let best = E.SUITS[Math.floor(Math.random() * 4)];
    for (const s of E.SUITS) if (m[s] > m[best]) best = s;
    return best;
  }

  // «Брідж» закінчує роздачу: усі додають очки з руки. Вигідно, коли в інших у руках (у середньому) більше, ніж у мене,
  // і не тоді, коли я сам через це програю гру
  function wantBridge(v) {
    const my = E.handPoints(v.hand, v.fx);
    const opp = v.players.map((p, i) => ({ p, i })).filter(x => x.i !== v.seat);
    const me = v.players[v.seat];
    const est = x => x.p.count * AVG_CARD;
    if (me && v.limit && me.total + my >= v.limit && opp.every(x => x.p.total + est(x) < me.total + my)) return false;
    if (my === 0) return true;
    const avg = opp.reduce((a, x) => a + est(x), 0) / Math.max(1, opp.length), minC = Math.min(...opp.map(x => x.p.count));
    return my <= avg * 0.75 || my <= minC * AVG_CARD * 0.8;
  }

  // порядок карт: останньою кладемо ту, на масть якої в руці лишиться найбільше карт
  function orderSet(set, hand) {
    if (set.length < 2) return set;
    const ids = new Set(set.map(c => c.id));
    const m = suitCounts(hand.filter(c => !ids.has(c.id)));
    const rest = set.slice(1);
    let lastIdx = 0;
    rest.forEach((c, i) => { if (m[c.s] > m[rest[lastIdx].s]) lastIdx = i; });
    const last = rest.splice(lastIdx, 1)[0];
    return [set[0], ...rest, last];
  }

  function scoreSet(order, hand, v, threat, hasNonJack) {
    const n = order.length, r = order[0].r, last = order[n - 1];
    const ids = new Set(order.map(c => c.id));
    const rem = hand.filter(c => !ids.has(c.id));
    const W = (root.BOT_W || {});
    let s = order.reduce((a, c) => a + E.cardPoints(c, v.fx), 0) * (W.pts || 2) + 4 * n;   // дорогі карти скидаємо охочіше: у кінці роздачі в мене менше, ніж в інших (дуель з попереднім ботом: програє на ~20% рідше)
    s += 2 * rem.filter(c => c.s === last.s || c.r === 'J').length;
    if (!rem.length && r !== '6') s += 1000;
    switch (r) {
      case '6': s += rem.some(c => c.s === last.s || c.r === '6') ? 3 : -80; break;
      case '7': case '8': case 'A': case 'K': break;
      case 'J': if (hasNonJack && rem.length > 2) s -= 30; break;
    }
    // штрафні (беруть / пропуск — 7, 8, К♠, туз…): чим більше карт підуть іншим, тим краще — у них більше очок
    const fx = E.normFx(v.fx);
    order.forEach(c => {
      const f = E.fxGroup(fx, c.r, c.s);
      if (f.take) s += f.take * ((W.take ?? 4) + (threat ? 6 : 0));
      if (f.skip) s += (W.skip ?? 3) + (threat ? 12 : 0);
    });
    // шанс на «Брідж»
    const runN = v.run && v.run.r === r ? v.run.n + n : n;
    if (runN >= (v.bridgeNeed || 4)) s += wantBridge({ ...v, hand: rem }) ? 40 : 4;
    return s;
  }

  function bestPlay(v) {
    const hand = v.hand;
    const playable = hand.filter(c => v.playable.includes(c.id));
    if (!playable.length) return null;
    const next = v.players[((v.seat + (v.dir || 1)) % v.players.length + v.players.length) % v.players.length];
    const threat = next.count <= 2;
    const hasNonJack = playable.some(c => c.r !== 'J');
    let best = null, bestScore = -Infinity;
    for (const f of playable) {
      const same = hand.filter(c => c.r === f.r && c.id !== f.id);
      const variants = [[f]];
      if (same.length) variants.push([f, ...same]);
      for (const set of variants) {
        const order = orderSet(set, hand);
        const sc = scoreSet(order, hand, v, threat, hasNonJack) + Math.random() * 0.5;
        if (sc > bestScore) { bestScore = sc; best = order; }
      }
    }
    return best.map(c => c.id);
  }

  function decide(v) {
    if (v.turn !== v.seat) return null;
    const next = v.players[((v.seat + (v.dir || 1)) % v.players.length + v.players.length) % v.players.length];
    switch (v.phase) {
      case 'suit': return { type: 'suit', suit: bestSuit(v.hand) };
      // штраф одному — тому, хто майже вийшов або веде (найменше очок); інакше — по колу
      case 'eight': {
        const tot = v.players.filter((_, i) => i !== v.seat).map(p => p.total);
        return { type: 'eight', mode: next.count <= 3 || next.total <= Math.min(...tot) ? 'one' : 'spread' };
      }
      case 'bridge': return { type: 'bridge', call: wantBridge(v) };
      case 'play':
      case 'cover': {
        const ids = bestPlay(v);
        if (ids) return { type: 'play', cards: ids };
        if (v.canPass) return { type: 'pass' };
        return v.canDraw ? { type: 'draw' } : null;
      }
    }
    return null;
  }

  const Bot = { decide };
  if (typeof module !== 'undefined' && module.exports) module.exports = Bot;
  else root.Bot = Bot;
})(typeof window !== 'undefined' ? window : globalThis);
