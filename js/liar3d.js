/* Брехун у 3D — налаштування спільного 3D-стола (js/table3d.js).
 * Ліворуч — «карта столу» лицем догори; посередині — стос: усе покладене за раунд — брусок сорочкою, останній хід — віялом сорочкою зверху
 * (летить з віяла того, хто поклав), при перевірці карти перевертаються на місці й світяться: зелене — правда, червоне — брехня.
 * Номер вибору (1–3) — під картою, як у 2D. Револьвер — звичайна 2D-сцена поверх. */
(function () {
  'use strict';
  const E = () => window.LiarEngine;
  const SHOW = { K: { r: 'K', s: 'H' }, Q: { r: 'Q', s: 'S' }, A: { r: 'A', s: 'D' } };
  window.Liar3D = Table3D({
    key: 'lr.3d', tag: '.ord',
    label: c => c.r === 'X' ? '★' : E().RANK_SHORT[c.r] || c.r, sym: c => c.r === 'X' ? '★' : E().SUIT_SYM[c.s],
    glow: { truth: 0x3ddc84, lie: 0xff5a48 },
    spots: (p, T) => ({ DECK: new T.Vector3(p ? -1.9 : -3.2, 0, p ? -2.6 : -1.3), PILE: new T.Vector3(0, 0, p ? -1.6 : -1.2) }),
    table(api, v, want) {
      const s = api.S, T = s.THREE, CW = api.CW;
      const tc = SHOW[v.table];
      if (tc) want.set('table:' + v.round + v.table, { c: { ...tc, id: 'table' }, pos: s.DECK.clone().setY(.012), rot: { x: 0, y: .05, z: 0 }, sc: 1.5, kind: 'pile' });
      const r = v.phase === 'reveal' ? v.reveal : null;
      if (r) {
        r.cards.forEach((c, k) => {
          const pos = s.PILE.clone().add(new T.Vector3((k - (r.cards.length - 1) / 2) * CW * 1.45, .06, 0));
          const ok = E().isTrue(c, v.table);
          want.set(c.id, { c, pos, rot: { x: 0, y: 0, z: 0 }, sc: 1.35, kind: 'pile', glow: ok ? 'truth' : 'lie', from: { pos: pos.clone(), rot: { x: 0, y: 0, z: Math.PI }, sc: 1.35 } });
        });
      } else if (v.last) {
        for (let k = 0; k < v.last.n; k++) {
          const pos = s.PILE.clone().add(new T.Vector3((k - (v.last.n - 1) / 2) * CW * .55, .06 + k * .006, 0));
          want.set(`last:${v.round}:${v.last.seat}:${v.pileCount}:${k}`, { c: null, pos, rot: { x: 0, y: (k - (v.last.n - 1) / 2) * .12, z: Math.PI }, sc: 1.3, kind: 'pile' });
        }
      }
    },
    // останній хід — щойно покладені сорочкою: летять з віяла того, хто поклав
    plays(v, fresh) {
      const m = new Map();
      fresh.forEach(e => { if (e.kind === 'play' && v.last && e.seat === v.last.seat) for (let k = 0; k < v.last.n; k++) m.set(`last:${v.round}:${v.last.seat}:${v.pileCount}:${k}`, { seat: e.seat, k }); });
      return m;
    },
    round: v => v.round, turn: v => v.turn, dir: v => v.phase === 'play' ? 1 : 0,
    over: v => v.phase !== 'play',
    deckCount: () => 0,
    // під останнім ходом — усе раніше покладене за раунд: брусок сорочкою
    extra(api, v) {
      const s = api.S, T = s.THREE, r = v.phase === 'reveal' ? v.reveal : null;
      const under = Math.max(0, v.pileCount - (r ? r.cards.length : v.last ? v.last.n : 0));
      if (s.underN !== under) {
        s.underN = under;
        if (s.under) s.scene.remove(s.under);
        s.under = null;
        if (under) {
          const h = Math.max(.01, Math.min(.25, under * .008)), side = new T.MeshStandardMaterial({ color: 0xece8de, roughness: .8 });
          s.under = new T.Mesh(new T.BoxGeometry(api.CW * 1.25, h, api.CH * 1.25), [side, side, new T.MeshStandardMaterial({ map: s.backTex, color: 0xb8b5ae, roughness: .65 }), side, side, side]);
          s.under.castShadow = s.under.receiveShadow = true; s.under.rotation.y = .2;
          s.scene.add(s.under);
        }
      }
      if (s.under) s.under.position.copy(s.PILE).add(new T.Vector3(0, s.under.geometry.parameters.height / 2, -.35));
      // підпис під картою столу (у 2D — «Карта столу: королі»)
      let lb = s.over.querySelector('.b3-tc');
      if (!lb) { lb = document.createElement('div'); lb.className = 'b3-tc'; s.over.append(lb); }
      const p = api.screenOf(s.DECK.clone().add(new T.Vector3(0, 0, api.CH * .85)));
      lb.innerHTML = `Карта столу: <b>${E().RANK_PLURAL[v.table] || ''}</b>`; lb.style.left = p.x + 'px'; lb.style.top = p.y + 'px';
    },
  });
})();
