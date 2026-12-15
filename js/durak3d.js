/* Дурень у 3D — налаштування спільного 3D-стола (js/table3d.js).
 * Ліворуч прикуп (брусок) з козирем під ним упоперек, праворуч бито (брусок сорочкою), посередині — поле бою парами:
 * карта атаки, на ній зі зсувом — та, що б'є. Карти, які можна побити вибраною, світяться зеленим — клік по ній б'є (як у 2D).
 * Зіграні карти летять з віяла того, хто походив; «бито» — злітає в бито, «беру» — у віяло того, хто взяв. */
(function () {
  'use strict';
  const E = () => window.DurakEngine;
  const fieldSpot = p => p ? { x: 0, z: -1.0 } : { x: 0, z: -1.05 };
  let lastFresh = [];
  window.Durak3D = Table3D({
    key: 'dk.3d',
    label: c => E().RANK_SHORT[c.r] || c.r, sym: c => E().SUIT_SYM[c.s],
    glow: { throw: 0x3ddc84, beat: 0xffd54a, tr: 0x6ea0ff, target: 0x3ddc84 },
    // стан моєї карти — з класів 2D-руки (як у 2D: зелене — походити/підкинути, жовте — побити, синє — перевести)
    state(el) {
      const cl = el.classList, sel = cl.contains('sel'), ok = cl.contains('ok');
      return { sel, ok, dim: el.parentElement && el.parentElement.classList.contains('idle'),
        glow: sel ? 'sel' : !ok ? 'none' : cl.contains('k-beat') ? 'beat' : cl.contains('k-tr') ? 'tr' : 'throw' };
    },
    spots: (p, T) => ({ DECK: new T.Vector3(p ? -2.15 : -2.9, 0, p ? -2.95 : -1.75), PILE: new T.Vector3(p ? 2.15 : 2.9, 0, p ? -2.95 : -1.75) }),
    table(api, v, want) {
      const s = api.S, T = s.THREE, b = v.bout, CW = api.CW, CH = api.CH;
      // козир — під прикупом упоперек, видно половину
      if (v.talon > 0 && v.trumpCard) want.set(v.trumpCard.id, { c: v.trumpCard, pos: s.DECK.clone().add(new T.Vector3(CW * .55, .004, 0)), rot: { x: 0, y: Math.PI / 2, z: 0 }, sc: 1.15, kind: 'pile' });
      if (!b || !b.table.length) return;
      const n = b.table.length, cols = Math.min(n, s.portrait ? 3 : 6), rows = Math.ceil(n / cols);
      const sc = n > 6 ? 1.0 : 1.2, gx = CW * sc * 1.32, gz = CH * sc * 1.18, f = fieldSpot(s.portrait);
      b.table.forEach((p, k) => {
        const r = Math.floor(k / cols), c = k % cols, inRow = r < rows - 1 ? cols : n - cols * (rows - 1);
        const base = new T.Vector3(f.x + (c - (inRow - 1) / 2) * gx, .012, f.z + (r - (rows - 1) / 2) * gz);
        const h = api.hash(p.a.id), pair = document.querySelector(`#field .pair[data-k="${k}"]`), tgt = !!pair && pair.classList.contains('target');
        want.set(p.a.id, { c: p.a, pos: base, rot: { x: 0, y: ((h >> 6) % 10 - 5) / 120, z: 0 }, sc, kind: 'pile', glow: tgt ? 'target' : 'none', click: tgt ? pair : null });
        if (p.d) want.set(p.d.id, { c: p.d, pos: base.clone().add(new T.Vector3(CW * sc * .2, .03, CH * sc * .16)), rot: { x: 0, y: -.16 + ((h >> 3) % 8 - 4) / 120, z: 0 }, sc, kind: 'pile' });
      });
    },
    plays(v, fresh) {
      lastFresh = fresh;
      const m = new Map();
      fresh.forEach(e => { if (e.card && ['open', 'throw', 'beat', 'transfer', 'show'].includes(e.kind)) m.set(e.card.id, { seat: e.seat, k: 0 }); });
      return m;
    },
    // карта зникла з поля: бито — у бито, «беру» — у віяло того, хто взяв (якщо взяв я — вона й так з'явиться в моїй руці)
    exit(api, v, id) {
      const s = api.S, T = s.THREE;
      for (const e of lastFresh) {
        if (!e.cards || !e.cards.some(c => c.id === id)) continue;
        if (e.kind === 'bito') return { pos: s.PILE.clone().setY(.3), rot: { x: 0, y: Math.random() - .5, z: Math.PI }, sc: 1.1, ms: 700, arc: .7, delay: 250 };
        if (e.kind === 'took' && e.seat !== v.seat) { const a = api.fanAngle(e.seat); if (a != null) return { pos: api.oval(a, .76).setY(.3), rot: { x: 0, y: 0, z: Math.PI }, sc: .7, ms: 650, arc: .6, delay: 250 }; }
      }
      return null;
    },
    round: v => v.party, over: v => v.phase !== 'play',
    turn: v => v.wait && v.wait.seats && v.wait.seats.length ? v.wait.seats[0] : -1,
    dir: () => 0,
    deckCount: v => v.talon, canDraw: () => false,
    deckLabel: () => { const n = document.querySelector('#talon .tl-n'); return n ? n.textContent : ''; },
    // бито — брусок сорочкою вгору, висота за кількістю
    extra(api, v) {
      const s = api.S, T = s.THREE;
      if (s.bitoN !== v.discard) {
        s.bitoN = v.discard;
        if (s.bito) s.scene.remove(s.bito);
        s.bito = null;
        if (v.discard) {
          const h = Math.max(.01, Math.min(.3, v.discard * .005)), side = new T.MeshStandardMaterial({ color: 0xece8de, roughness: .8 });
          s.bito = new T.Mesh(new T.BoxGeometry(api.CW * 1.1, h, api.CH * 1.1), [side, side, new T.MeshStandardMaterial({ map: s.backTex, color: 0xb8b5ae, roughness: .65 }), side, side, side]);
          s.bito.castShadow = s.bito.receiveShadow = true; s.bito.rotation.y = -.35;
          s.scene.add(s.bito);
        }
      }
      if (s.bito) s.bito.position.copy(s.PILE).setY(s.bito.geometry.parameters.height / 2);
    },
  });
})();
