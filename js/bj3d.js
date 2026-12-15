/* Блек Джек у 3D — налаштування спільного 3D-стола (js/table3d.js).
 * Розкладка — як у 2D: кожна карта дилера й гравців лягає на сукно точно туди, де вона в 2D (видно ті самі написи поверх:
 * суми, «ВИГРАШ/ПЕРЕБІР», ставки, імена). Карти злітають із шуза по черзі (той самий порядок і час, що в 2D), закрита карта
 * дилера перевертається на місці; ставки — стоси справжніх фішок. Логіка, кнопки, ставки — з 2D. */
(function () {
  'use strict';
  const E = () => window.BJEngine;
  const COL = { 1: [0xe9e9e9, 0x2a6fd6], 5: [0xc62828, 0xf4f4f4], 10: [0x1d5bd1, 0xf4f4f4], 25: [0x16833a, 0xf4f4f4], 100: [0x1d1d1d, 0xe8c35a], 500: [0x6a1b9a, 0xf4f4f4], 1000: [0xe39b00, 0xfff6d6] };
  const DEN = { c1: 1, c5: 5, c10: 10, c25: 25, c100: 100, c500: 500, c1k: 1000 };
  const rectC = el => { const r = el.getBoundingClientRect(); return r.width ? r : null; };
  // скільки «одиниць сцени» займає ширина карти на екрані в цій точці
  function scaleAt(api, pos, px) {
    const T = api.S.THREE, a = api.screenOf(pos.clone().add(new T.Vector3(-api.CW / 2, 0, 0))), b = api.screenOf(pos.clone().add(new T.Vector3(api.CW / 2, 0, 0)));
    return Math.max(.4, Math.min(2.4, px / Math.max(1, Math.abs(b.x - a.x))));
  }
  function findCard(v, id) {
    for (const c of v.dealer.cards) if (c.id === id) return c;
    for (const p of v.players) for (const h of p.hands) for (const c of h.cards) if (c.id === id) return c;
    return null;
  }
  // фішка: бік у смужку, верх — кільце
  function chipMat(s, d) {
    s.chipMats = s.chipMats || {};
    if (s.chipMats[d]) return s.chipMats[d];
    const T = s.THREE, [c, k] = COL[d] || COL[1], hex = n => '#' + n.toString(16).padStart(6, '0');
    const side = s.canvasTex(256, 32, x => { x.fillStyle = hex(c); x.fillRect(0, 0, 256, 32); x.fillStyle = hex(k); for (let i = 0; i < 8; i++) x.fillRect(i * 32 + 8, 0, 14, 32); });
    const top = s.canvasTex(128, 128, x => {
      x.fillStyle = hex(c); x.beginPath(); x.arc(64, 64, 64, 0, 7); x.fill();
      x.strokeStyle = hex(k); x.lineWidth = 12; x.setLineDash([16, 14]); x.beginPath(); x.arc(64, 64, 56, 0, 7); x.stroke();
      x.setLineDash([]); x.lineWidth = 3; x.beginPath(); x.arc(64, 64, 36, 0, 7); x.stroke();
    });
    return (s.chipMats[d] = [new T.MeshStandardMaterial({ map: side, roughness: .5 }), new T.MeshStandardMaterial({ map: top, roughness: .45 }), new T.MeshStandardMaterial({ map: top, roughness: .45 })]);
  }
  const RAIL = .4;
  const onRail = (s, p) => Math.hypot(p.x / s.RX, p.z / s.RZ) > .9;
  window.BJ3D = Table3D({
    key: 'bj.3d', arena: '#bj-arena', fans: false,
    label: c => E().RANK_LABEL[c.r] || c.r, sym: c => E().SUIT_SYM[c.s],
    table(api, v, want) {
      const s = api.S, T = s.THREE;
      // шуз — на сукні праворуч біля дилера (як за справжнім столом)
      s.DECK = api.oval(s.portrait ? -1.0 : -.5, .74);
      const A = window.BJDebug && BJDebug.App, now = performance.now();
      document.querySelectorAll('#bj-arena [data-cid]').forEach(el => {
        el.getAnimations().forEach(an => { if (an.effect && an.effect.getKeyframes().some(k => k.transform)) an.cancel(); });   // 2D-політ (невидимий) не зсуває місце
        const r = rectC(el); if (!r) return;
        const id = el.dataset.cid, c0 = findCard(v, id), c = c0 && !c0.hidden ? c0 : null;
        const pos = api.ground(r.left + r.width / 2, r.top + r.height / 2);
        const n = +(getComputedStyle(el).getPropertyValue('--n') || 0);
        pos.y = .012 + n * .006;
        if (onRail(s, pos)) pos.y += RAIL;   // на телефоні крайні місця — над бортиком: лежать на ньому, а не під ним
        const rec = A && A.cardAnim && A.cardAnim.get(id);
        want.set(id, { c, pos, rot: { x: 0, y: 0, z: c ? 0 : Math.PI }, sc: scaleAt(api, pos, r.width), kind: 'bj', dim: !!el.closest('.busted'),
          delay: rec ? Math.max(0, rec.t0 + rec.delay - now) : 0 });
      });
    },
    round: v => v.round, turn: () => -1, dir: () => 0, over: () => true,
    deckCount: v => v.shoeLeft || 0,
    deckLabel: () => { const n = document.querySelector('#bj-shoe .sh-n'); return n ? 'шуз ' + n.textContent : ''; },
    // ставки — стоси фішок там, де 2D-стоси
    extra(api, v) {
      const s = api.S, T = s.THREE;
      if (!s.chipGeo) s.chipGeo = new T.CylinderGeometry(.2, .2, .05, 28);
      (s.chips || []).forEach(m => s.scene.remove(m));
      s.chips = [];
      const gen = s.chipGen = (s.chipGen || 0) + 1;
      document.querySelectorAll('#bj-spots .stack').forEach(st => {
        const r = rectC(st); if (!r) return;
        // програна ставка зникає, виграш з’являється — у той самий момент, що й у 2D (--d)
        const d = parseFloat(st.style.getPropertyValue('--d')) || 0, lost = st.classList.contains('lost'), paid = st.classList.contains('paid');
        const op = +getComputedStyle(st).opacity;
        if (lost && op < .5) return;   // уже зникла
        const mine = [];
        const base = api.ground(r.left + r.width / 2, r.bottom - r.width / 2);
        const sc = scaleAt(api, base, r.width) * api.CW / .4 * .9;
        [...st.querySelectorAll('.cchip')].forEach((ch, k) => {
          const d = DEN[[...ch.classList].find(x => DEN[x])] || 1;
          const m = new T.Mesh(s.chipGeo, chipMat(s, d));
          m.scale.set(sc * .5, 1, sc * .5);
          m.position.set(base.x, .03 + k * .052 + (onRail(s, base) ? RAIL : 0), base.z); m.rotation.y = k * .7;
          m.castShadow = true;
          s.scene.add(m); s.chips.push(m); mine.push(m);
        });
        if (paid && op < .5) mine.forEach(m => { m.visible = false; }); else if (paid) return;
        if (lost || paid) setTimeout(() => { if (s.chipGen === gen) mine.forEach(m => { m.visible = paid; }); }, d + (paid ? 300 : 250));
      });
    },
  });
})();
