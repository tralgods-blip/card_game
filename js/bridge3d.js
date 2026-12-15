/* Брідж у 3D — налаштування спільного 3D-стола (js/table3d.js) для Бріджа.
 * Скид — 4 останні карти внахлест праворуч; зіграні карти летять з віяла того, хто походив; колода — #deck; комети — напрямок ходу. */
(function () {
  'use strict';
  const E = () => window.Engine;
  window.Bridge3D = Table3D({
    key: 'br.3d',
    label: c => E().RANK_SHORT[c.r], sym: c => E().SUIT_SYM[c.s],
    // скид: 4 останні внахлест праворуч (як у 2D) — видно кут кожної
    table(api, v, want) {
      const s = api.S, T = s.THREE, off = api.CW * 1.35 * .42;
      v.top.forEach((c, k) => {
        const h = api.hash(c.id);
        want.set(c.id, { c, pos: s.PILE.clone().add(new T.Vector3((k - (v.top.length - 1) / 2) * off, .012 + k * .006, (((h >> 4) & 7) - 3.5) * .01)), rot: { x: 0, y: ((h >> 8) % 12 - 6) / 100, z: 0 }, sc: 1.35, kind: 'pile' });
      });
    },
    plays(v, fresh) {
      const m = new Map();
      fresh.forEach(e => { if (e.kind === 'play' && e.cards) e.cards.forEach((c, k) => m.set(c.id, { seat: e.seat, k })); });
      return m;
    },
    round: v => v.round, turn: v => v.turn, dir: v => v.dir === -1 ? -1 : 1,
    over: v => v.phase === 'roundOver' || v.phase === 'matchOver',
    deckCount: v => v.deckCount, canDraw: v => !!v.canDraw,
    deckLabel: () => (document.getElementById('deck-n') || {}).textContent || '',
    deckClick: () => document.getElementById('deck').click(),
  });
})();
