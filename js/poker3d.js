/* Холдем у 3D — інший спосіб намалювати той самий стіл (three.js). Логіка, мережа, кнопки, статус — звичайні з poker-app.js;
 * цей файл лише малює view (E.view для мого місця) сценою поверх #pk-arena. Вмикається кнопкою «3D» у панелі (localStorage 'pk.3d').
 * Poker3D.render(v, { deadline, turnMs }) — після кожної перемальовки 2D. three.js вантажиться лише при першому ввімкненні. */
(function () {
  'use strict';
  const THREE_URL = 'https://unpkg.com/three@0.170.0/build/three.module.js';
  const KEY = 'pk.3d';
  const NICK = ['#7fd3ff', '#ffd166', '#c39bff', '#7ef29d', '#ff9ff3', '#ffb86b', '#6ee7e7', '#d4f07a', '#a0c4ff', '#f7a6c8'];
  const E = window.PokerEngine;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = n => Math.round(n).toLocaleString('uk-UA');
  let on = false, S = null, loading = null, lastV = null, lastX = {}, wantAnim = false;
  try { on = localStorage.getItem(KEY) === '1'; } catch (e) { /* */ }

  // ---------- сцена (будується раз, при першому ввімкненні) ----------
  function build(THREE) {
    const arena = document.getElementById('pk-arena');
    const canvas = document.createElement('canvas');
    canvas.id = 'pk3d';
    const over = document.createElement('div');
    over.id = 'pk3d-ui';
    arena.append(canvas, over);
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    const ANISO = renderer.capabilities.getMaxAnisotropy();
    scene.add(new THREE.HemisphereLight(0xcfe8ff, 0x1a0f05, 0.55));
    const lamp = new THREE.SpotLight(0xfff1d6, 190, 30, Math.PI / 4.2, 0.55, 1.6);
    lamp.position.set(0, 11, 1.5); lamp.target.position.set(0, 0, 0.3);
    lamp.castShadow = true; lamp.shadow.mapSize.set(2048, 2048); lamp.shadow.bias = -0.0004; lamp.shadow.radius = 6;
    scene.add(lamp, lamp.target);
    const rim = new THREE.DirectionalLight(0x88b0ff, 0.35); rim.position.set(-8, 6, -6); scene.add(rim);

    const s = { THREE, arena, canvas, over, renderer, scene, camera, ANISO, table: null, RX: 6.2, RZ: 3.5, portrait: null,
      cards: new Map(), bets: new Map(), fx: [], allinSeen: new Set(), gainSeen: new Set(), pot: { g: null, amount: 0, paid: false }, tweens: [], plates: [], seen: 0, coveredWas: null, W: 0, H: 0 };
    S = s;
    s.canvasTex = (w, h, draw) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      draw(c.getContext('2d'), w, h);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO;
      return t;
    };
    makeCardsKit(s);
    makeChipsKit(s);
    makeTurnGlow(s);
    new ResizeObserver(() => resize()).observe(arena);
    resize();
    requestAnimationFrame(frame);
    return s;
  }

  // стіл: овал сукна + бортик; на телефоні вертикально — витягнутий углиб
  function buildTable(s) {
    const { THREE } = s;
    if (s.table) { s.scene.remove(s.table); }
    const g = new THREE.Group(), RX = s.RX, RZ = s.RZ;
    // еліпс із точок, без повторення першої в кінці (absellipse давав нульовий відрізок — на бортику праворуч була щілина)
    const ell = k => { const pts = []; for (let i = 0; i < 160; i++) { const a = i / 160 * Math.PI * 2; pts.push(new THREE.Vector2(RX * k * Math.cos(a), RZ * k * Math.sin(a))); } return new THREE.Shape(pts); };
    const feltTex = s.canvasTex(2048, Math.round(2048 * RZ / RX), (x, w, h) => {
      const gr = x.createRadialGradient(w / 2, h * .45, 50, w / 2, h / 2, Math.max(w, h) * .55);
      gr.addColorStop(0, '#1f8a55'); gr.addColorStop(.6, '#156b40'); gr.addColorStop(1, '#0b4027');
      x.fillStyle = gr; x.fillRect(0, 0, w, h);
      const img = x.getImageData(0, 0, w, h), d = img.data;
      for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - .5) * 14; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
      x.putImageData(img, 0, 0);
      x.strokeStyle = 'rgba(242,193,78,.28)'; x.lineWidth = 5;
      x.beginPath(); x.ellipse(w / 2, h / 2, w * .36, h * .3, 0, 0, Math.PI * 2); x.stroke();
    });
    const felt = new THREE.Mesh(new THREE.ShapeGeometry(ell(1), 96), new THREE.MeshStandardMaterial({ map: feltTex, roughness: .95 }));
    { const pos = felt.geometry.attributes.position, uv = felt.geometry.attributes.uv;
      for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / (2 * RX) + .5, pos.getY(i) / (2 * RZ) + .5); }
    felt.rotation.x = -Math.PI / 2; felt.receiveShadow = true;
    const ring = (a, b, depth, bevel) => {
      const sh = ell(b); sh.holes.push(ell(a));
      const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 6, curveSegments: 128 });
      geo.rotateX(-Math.PI / 2); return geo;
    };
    const rail = new THREE.Mesh(ring(1.0, 1.13, .22, .16), new THREE.MeshStandardMaterial({ color: 0x3a1f0e, roughness: .42, metalness: .05 }));
    rail.castShadow = rail.receiveShadow = true;
    const trim = new THREE.Mesh(ring(.985, 1.0, .05, .015), new THREE.MeshStandardMaterial({ color: 0xc9a14a, roughness: .3, metalness: .85 }));
    const wood = new THREE.Mesh(ring(1.0, 1.2, .5, .04), new THREE.MeshStandardMaterial({ color: 0x24140a, roughness: .6 }));
    wood.position.y = -.5;
    g.add(felt, rail, trim, wood);
    s.scene.add(g);
    s.table = g;
    s.DEALER = new THREE.Vector3(-RX * .3, .02, -RZ * .22);
    s.POT = new THREE.Vector3(0, 0, -RZ * (s.portrait ? .5 : .33));
  }

  // ---------- карти ----------
  const CW = .62, CH = .88;
  function makeCardsKit(s) {
    const { THREE } = s, RED = { H: 1, D: 1 }, cache = {};
    const rr = (x, X, Y, W, H, r) => { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + W, Y, X + W, Y + H, r); x.arcTo(X + W, Y + H, X, Y + H, r); x.arcTo(X, Y + H, X, Y, r); x.arcTo(X, Y, X + W, Y, r); x.closePath(); };
    // лице — як HTML-карта (js/cards.js): числові — номінал, під ним масть, посередині велика масть;
    // В/Д/К/Т — картинка на всю карту з позначками на білих плашках
    s.faceTex = c => {
      const k = c.r + c.s;
      if (cache[k]) return cache[k];
      const col = RED[c.s] ? '#c8202c' : '#16161a', sym = E.SUIT_SYM[c.s], lab = E.RANK_LABEL[c.r] || c.r, pic = 'JQKA'.includes(c.r);
      let img = null;
      const draw = (x, w, h) => {
        x.clearRect(0, 0, w, h);
        rr(x, 2, 2, w - 4, h - 4, 22); x.fillStyle = '#fdfcf8'; x.fill(); x.strokeStyle = '#cfcabd'; x.lineWidth = 3; x.stroke();
        if (img) { x.save(); rr(x, 2, 2, w - 4, h - 4, 22); x.clip(); x.drawImage(img, 0, 0, w, h); x.restore(); }
        x.textAlign = 'center'; x.textBaseline = 'alphabetic';
        if (pic) { x.fillStyle = '#fff'; rr(x, 0, 0, 108, 150, 18); x.fill(); rr(x, w - 104, h - 104, 104, 104, 18); x.fill(); }
        x.fillStyle = col;
        x.font = `900 ${lab.length > 1 ? 74 : 92}px "Arial Black", Arial, sans-serif`; x.fillText(lab, 54, 84);
        x.font = '64px "Segoe UI Symbol", "DejaVu Sans", sans-serif'; x.fillText(sym, 54, 142);
        if (pic) { x.font = '92px "Segoe UI Symbol", "DejaVu Sans", sans-serif'; x.textAlign = 'right'; x.fillText(sym, w - 12, h - 14); }
        else { x.font = '180px "Segoe UI Symbol", "DejaVu Sans", sans-serif'; x.textBaseline = 'middle'; x.fillText(sym, w / 2, h * .58); }
      };
      const t = cache[k] = s.canvasTex(256, 364, draw);
      if (pic) {
        const im = new Image();
        im.onload = () => { img = im; draw(t.image.getContext('2d'), 256, 364); t.needsUpdate = true; };
        im.src = `img/cards/${c.r}${c.s}.png`;
      }
      return t;
    };
    const back = s.canvasTex(256, 364, (x, w, h) => {
      rr(x, 2, 2, w - 4, h - 4, 22); x.fillStyle = '#fbfaf6'; x.fill();
      rr(x, 14, 14, w - 28, h - 28, 14); x.fillStyle = '#8c1d2c'; x.fill();
      x.save(); x.clip(); x.strokeStyle = 'rgba(255,255,255,.16)'; x.lineWidth = 3;
      for (let i = -h; i < w + h; i += 22) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + h, h); x.stroke(); x.beginPath(); x.moveTo(i + h, 0); x.lineTo(i, h); x.stroke(); }
      x.restore(); rr(x, 26, 26, w - 52, h - 52, 10); x.strokeStyle = 'rgba(242,193,78,.7)'; x.lineWidth = 4; x.stroke();
    });
    s.cardGeo = new THREE.PlaneGeometry(CW, CH);
    s.backMat = new THREE.MeshStandardMaterial({ map: back, color: 0xd8d5ce, roughness: .65, alphaTest: .5 });
  }
  function makeCard(s, id) {
    const { THREE } = s, obj = new THREE.Group();
    const faceMat = new THREE.MeshStandardMaterial({ color: 0xdcd9d1, roughness: .7, alphaTest: .5, transparent: false });   // сіруватий множник: під лампою біле не вигорає
    const face = new THREE.Mesh(s.cardGeo, faceMat), back = new THREE.Mesh(s.cardGeo, s.backMat);
    face.rotation.x = -Math.PI / 2; back.rotation.x = Math.PI / 2;
    face.position.y = .003; back.position.y = -.003;
    face.castShadow = back.castShadow = true;
    obj.add(face, back);
    obj.position.copy(s.DEALER).setY(.05);
    obj.rotation.set(0, 0, Math.PI);
    s.scene.add(obj);
    const rec = { obj, faceMat, known: null, key: null, mucked: false };
    s.cards.set(id, rec);
    return rec;
  }

  // ---------- фішки по одній ----------
  // стос уже стоїть на місці; кожна фішка прилітає з точки from (світові координати) по черзі
  function chipsIn(st, from, base) {
    const k = st.scale.x || 1;
    st.children.forEach((c, j) => {
      const L = c.position.clone();
      c.position.copy(from.clone().sub(st.position).divideScalar(k).add(new S.THREE.Vector3(0, L.y, 0)));
      c.visible = false;   // поки фішка чекає своєї черги, не стоїть в одній точці з іншими (мерехтіло)
      setTimeout(() => { c.visible = true; }, base + j * 45);
      tween(c, { pos: L }, 340, { delay: base + j * 45, arc: .35 / k });
    });
  }
  // фішки стосу розлітаються по одній до цілей (кілька переможців — по черзі)
  function chipsOut(st, targets) {
    // переможець згрібає банк: фішки зсуваються в купку, і купка повзе по сукні до нього (без підкидання)
    const { THREE } = S, k = st.scale.x || 1, chips = st.children.slice(), nT = targets.length;
    const groups = targets.map(() => []);
    chips.forEach((c, j) => groups[j % nT].push(c));
    const GATHER = 320, SLIDE = 1100;
    groups.forEach((g, gi) => {
      // купка: кілька стовпчиків щільно один біля одного
      // купка: центр + 6 стовпчиків навколо, фішки не входять одна в одну (інакше мерехтять)
      const heap = g.map((c, j) => { const col = j % 7, row = Math.floor(j / 7), a = col * Math.PI / 3; return new THREE.Vector3(col ? Math.cos(a) * CR * 2.15 : 0, .16 + CHT / 2 + row * CHT * 1.02, col ? Math.sin(a) * CR * 2.15 : 0); });   // піднята над картами
      const shift = nT > 1 ? (gi - (nT - 1) / 2) * .55 : 0;
      g.forEach((c, j) => {
        const h0 = heap[j].clone().divideScalar(k).setY(heap[j].y / k); h0.x += shift / k;
        tween(c, { pos: h0 }, GATHER, { delay: j * 6 });
        const L = targets[gi].clone().sub(st.position).divideScalar(k).add(heap[j].clone().divideScalar(k)); L.y = heap[j].y / k;
        // їде, піднімаючись над бортиком (верх бортика ~.38), і під кінець плавно тане
        setTimeout(() => {
          const p0 = c.position.clone(), yTop = (.58 + heap[j].y - .16) / k, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
          const ms = (Array.isArray(c.material) ? c.material : [c.material]).map(m => { m = m.clone(); m.transparent = true; return m; }); c.material = Array.isArray(c.material) ? ms : ms[0];
          S.fx.push({ t0: performance.now() + j * 4, ms: SLIDE, step: x => {
            if (x < 0) return;
            const e = ease(x);
            c.position.set(p0.x + (L.x - p0.x) * e, p0.y + (yTop - p0.y) * sm(0, .5, e), p0.z + (L.z - p0.z) * e);
            const o = 1 - sm(.45, .95, x); ms.forEach(m => { m.opacity = o; });
          }, done: () => { c.visible = false; ms.forEach(m => m.dispose()); } });
        }, GATHER + 140 + g.length * 6);
      });
    });
    setTimeout(() => S.scene.remove(st), GATHER + 140 + chips.length * 10 + SLIDE + 1100);
  }
  function runFx(now) {
    for (let i = S.fx.length - 1; i >= 0; i--) { const f = S.fx[i], k = Math.min(1, (now - f.t0) / f.ms); f.step(k); if (k >= 1) { S.fx.splice(i, 1); f.done && f.done(); } }
  }
  // «+сума» над табличкою переможця
  function gain(k, n, me, text) {
    const q = plateScreen(k, n, me), d = document.createElement('div');
    d.className = 'p3-gain'; d.textContent = text; d.style.left = q.x + 'px'; d.style.top = (q.y - 24) + 'px';
    S.over.append(d); setTimeout(() => d.remove(), 2300);
  }
  // кнопка дилера — шайба на столі; на новій роздачі котиться до наступного гравця
  function dealerPuck(v, kOf, n) {
    const s = S, { THREE } = s;
    if (!s.puck) {
      const top = s.canvasTex(128, 128, (x, w, h) => { x.fillStyle = '#f4f1e8'; x.beginPath(); x.arc(64, 64, 62, 0, 7); x.fill(); x.strokeStyle = '#b9b3a3'; x.lineWidth = 6; x.beginPath(); x.arc(64, 64, 50, 0, 7); x.stroke(); x.fillStyle = '#1b1b1f'; x.font = '900 66px Arial Black, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('D', 64, 68); });
      const side = new THREE.MeshStandardMaterial({ color: 0xe8e3d6, roughness: .5 });
      s.puck = new THREE.Mesh(new THREE.CylinderGeometry(.24, .24, .07, 40), [side, new THREE.MeshStandardMaterial({ map: top, roughness: .45 }), side]);
      s.puck.castShadow = true; s.puck.visible = false; s.scene.add(s.puck);
    }
    const on = v.phase !== 'matchOver' && v.button >= 0 && kOf[v.button] != null;
    s.puck.visible = on;
    if (!on) return;
    const a = ang(kOf[v.button], n), side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
    const to = oval(a, v.button === v.seat ? .5 : .62).addScaledVector(side, v.button === v.seat ? -1.5 : .7).setY(.035);
    const key = to.toArray().map(x => x.toFixed(2)).join();
    if (s.puckKey === key) return;
    const first = s.puckKey == null; s.puckKey = key;
    if (first || s.snap) { s.puck.position.copy(to); return; }
    tween(s.puck, { pos: to, rot: { x: 0, y: s.puck.rotation.y + Math.PI * 2, z: 0 } }, 800, { arc: .12 });
  }

  // ---------- підсвітка того, хто ходить: тепла пляма світла на сукні біля його місця ----------
  function makeTurnGlow(s) {
    const { THREE } = s;
    const tex = s.canvasTex(256, 256, (x, w, h) => {
      const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(.45, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshBasicMaterial({ map: tex, color: 0xffd27a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    m.rotation.x = -Math.PI / 2; m.position.y = .015; m.renderOrder = 1;
    s.scene.add(m);
    s.glow = m;
  }
  function glowStep(now) {
    const s = S, m = s.glow;
    if (!m) return;
    const t = s.turnAt;
    if (t) { if (m.material.opacity < .02) m.position.set(t.x, .015, t.z); else { m.position.x += (t.x - m.position.x) * .15; m.position.z += (t.z - m.position.z) * .15; } }
    const urgent = (s.timeLeft ?? 1) < 1 / 3, speed = urgent ? 220 : 520;
    const want = t ? (urgent ? .62 : .45) + Math.sin(now / speed) * (urgent ? .22 : .12) : 0;
    m.material.opacity += (want - m.material.opacity) * .2;
    m.material.color.setHex(urgent ? 0xff6a4a : 0xffd27a);
    m.visible = m.material.opacity > .01;
  }

  // ---------- фішки ----------
  const CR = .25, CHT = .055;
  function makeChipsKit(s) {
    const { THREE } = s, COL = { 1: [0xe9e9e9, 0x2a6fd6], 5: [0xc62828, 0xf4f4f4], 10: [0x1d5bd1, 0xf4f4f4], 25: [0x16833a, 0xf4f4f4], 100: [0x1d1d1d, 0xe8c35a], 500: [0x6a1b9a, 0xf4f4f4], 1000: [0xe39b00, 0xfff6d6] };
    const mats = {}, hex = n => '#' + n.toString(16).padStart(6, '0');
    s.chipMat = d => mats[d] || (mats[d] = (() => {
      const [c, k] = COL[d] || COL[1];
      const side = s.canvasTex(256, 32, (x, w, h) => { x.fillStyle = hex(c); x.fillRect(0, 0, w, h); x.fillStyle = hex(k); for (let i = 0; i < 8; i++) x.fillRect(i * 32 + 8, 0, 14, h); });
      const top = s.canvasTex(128, 128, (x) => {
        x.fillStyle = hex(c); x.beginPath(); x.arc(64, 64, 64, 0, 7); x.fill();
        x.strokeStyle = hex(k); x.lineWidth = 12; x.setLineDash([16, 14]); x.beginPath(); x.arc(64, 64, 56, 0, 7); x.stroke();
        x.setLineDash([]); x.lineWidth = 3; x.beginPath(); x.arc(64, 64, 38, 0, 7); x.stroke();
        x.fillStyle = hex(k); x.font = '700 30px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(d >= 1000 ? '1K' : d, 64, 66);
      });
      return [new THREE.MeshStandardMaterial({ map: side, roughness: .4 }), new THREE.MeshStandardMaterial({ map: top, roughness: .35 }), new THREE.MeshStandardMaterial({ map: top, roughness: .35 })];
    })());
    s.chipGeo = new THREE.CylinderGeometry(CR, CR, CHT, 40);
  }
  function makeStack(s, amount, small) {
    const { THREE } = s, g = new THREE.Group(), cols = {};
    E.chipStack(amount, 30).forEach(d => (cols[d] = cols[d] || []).push(d));
    const keys = Object.keys(cols).map(Number).sort((a, b) => b - a);
    keys.forEach((d, k) => {
      const n = Math.min(10, cols[d].length), ox = (k - (keys.length - 1) / 2) * CR * 2.15;
      for (let i = 0; i < n; i++) {
        const m = new THREE.Mesh(s.chipGeo, s.chipMat(d));
        m.position.set(ox + (Math.random() - .5) * .02, CHT / 2 + i * CHT, (Math.random() - .5) * .02);
        m.rotation.y = Math.random() * 6; m.castShadow = m.receiveShadow = true;
        g.add(m);
      }
    });
    if (small) g.scale.setScalar(.8);
    s.scene.add(g);
    return g;
  }

  // ---------- анімації ----------
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  function tween(obj, to, ms, opt = {}) {
    const { THREE } = S;
    for (let i = S.tweens.length - 1; i >= 0; i--) if (S.tweens[i].obj === obj) S.tweens.splice(i, 1);
    const K = window.Anim ? Anim.k(1) : 1;
    S.tweens.push({ obj, t0: performance.now() + (opt.delay || 0) * K, ms: ms * K, arc: opt.arc || 0, done: opt.done,
      p0: obj.position.clone(), p1: to.pos ? to.pos.clone() : obj.position.clone(),
      r0: obj.rotation.clone(), r1: to.rot ? new THREE.Euler(to.rot.x, to.rot.y, to.rot.z) : obj.rotation.clone() });
  }
  function runTweens(now) {
    const ts = S.tweens;
    for (let i = ts.length - 1; i >= 0; i--) {
      const t = ts[i];
      if (now < t.t0) continue;
      const k = Math.min(1, (now - t.t0) / t.ms), e = ease(k);
      t.obj.position.lerpVectors(t.p0, t.p1, e);
      if (t.arc) t.obj.position.y += Math.sin(Math.PI * e) * t.arc;
      t.obj.rotation.set(t.r0.x + (t.r1.x - t.r0.x) * e, t.r0.y + (t.r1.y - t.r0.y) * e, t.r0.z + (t.r1.z - t.r0.z) * e);
      if (k >= 1) { ts.splice(i, 1); if (t.done) t.done(); }
    }
  }

  // ---------- розкладка ----------
  // k — місце за столом відносно мене (0 — я, унизу), n — скільки гравців
  const ang = (k, n) => Math.PI / 2 + k * 2 * Math.PI / n;
  const oval = (a, k) => new S.THREE.Vector3(S.RX * k * Math.cos(a), 0, S.RZ * k * Math.sin(a));
  function order(v) { const n = v.players.length, st = v.seat >= 0 ? v.seat : 0, r = []; for (let k = 0; k < n; k++) r.push((st + k) % n); return r; }

  // камера: дивиться з мого боку згори; відстань підбирається так, щоб стіл із табличками влазив у #pk-arena
  function fitCamera() {
    const { THREE, camera, W, H, RX, RZ } = S;
    camera.aspect = W / H;
    camera.fov = S.portrait ? 52 : 40;
    camera.updateProjectionMatrix();
    const dir = S.portrait ? new THREE.Vector3(0, .9, .44) : new THREE.Vector3(0, .8, .6);   // крутіше згори — карти на столі видно краще
    dir.normalize();
    const look = new THREE.Vector3(0, -.3, S.portrait ? .5 : .6);
    const side = W >= 1100 && !S.portrait ? 222 : 0;   // ліворуч — табличка лідерів
    const sx = Math.max(.4, (W - 2 * side - (S.portrait ? 80 : 120)) / W);
    const mt = S.portrait ? 34 : 40, mb = S.fitMine ? (S.portrait ? 56 : 62) : 40;   // знизу — під мою табличку
    const yTop = 1 - 2 * mt / H, yBot = -1 + 2 * mb / H, span = Math.max(.4, yTop - yBot);
    const pts = [[RX * 1.24, 0], [-RX * 1.24, 0], [0, RZ * 1.15], [0, -RZ * 1.26], [RX * .9, RZ * .95], [-RX * .9, RZ * .95], [RX * .9, -RZ * .95], [-RX * .9, -RZ * .95]]
      .map(([x, z]) => new THREE.Vector3(x, .3, z));
    if (S.fitMine) pts.push(myBottom());   // мої карти звисають за стіл — теж мають влізти
    camera.clearViewOffset();
    let d = 14, ymid = 0;
    for (let it = 0; it < 8; it++) {
      camera.position.copy(look).addScaledVector(dir, d);
      camera.lookAt(look);
      camera.updateMatrixWorld();
      let mx = 0, y0 = 9, y1 = -9;
      pts.forEach(p => { const q = p.clone().project(camera); mx = Math.max(mx, Math.abs(q.x)); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); });
      ymid = (y0 + y1) / 2;
      const need = Math.max(mx / sx, (y1 - y0) / span);
      d *= Math.max(.6, Math.min(1.6, need));
    }
    const pos = look.clone().addScaledVector(dir, d);
    // стіл — між верхнім і нижнім полем
    S.camFinal = { pos, look: look.clone(), off: ((yTop + yBot) / 2 - ymid) * H / 2 };
    if (!S.camAnim) setCam(S.camFinal);
  }
  function setCam(c) {
    const { camera, W, H } = S;
    camera.position.copy(c.pos); camera.lookAt(c.look);
    camera.setViewOffset(W, H, c.ox || 0, c.off, W, H);
    camera.updateMatrixWorld();
  }
  // «як 2D»: камера прямо над столом, і 3D-стіл лягає точно на місце пласкаго (#pk-felt) — звідси він «піднімається»
  function topPose() {
    const { THREE, camera, W, H, RX, RZ } = S, f = S.camFinal;
    const felt = document.getElementById('pk-felt'), ar = S.arena.getBoundingClientRect();
    const fr = felt && felt.getBoundingClientRect();
    const t = Math.tan(camera.fov * Math.PI / 360), asp = W / H;
    let h = f.pos.distanceTo(f.look) * 1.12, ox = 0, off = 0;
    if (fr && fr.width > 20) {
      const hw = RX * 1.15 * W / (fr.width * t * asp), hh = RZ * 1.15 * H / (fr.height * t);
      h = Math.max(hw, hh);
      ox = -((fr.left + fr.width / 2) - (ar.left + W / 2));
      off = -((fr.top + fr.height / 2) - (ar.top + H / 2));
    }
    return { pos: new THREE.Vector3(0, h, .001), look: new THREE.Vector3(0, 0, 0), ox, off };
  }
  function camStep(now) {
    const a = S.camAnim;
    if (!a) return;
    const k = Math.max(0, Math.min(1, (now - a.t0) / a.ms)), e = ease(k), top = a.top, fin = S.camFinal;
    const [A, B] = a.dir === 'in' ? [top, fin] : [fin, top];
    setCam({ pos: A.pos.clone().lerp(B.pos, e), look: A.look.clone().lerp(B.look, e), off: A.off + (B.off - A.off) * e, ox: (A.ox || 0) + ((B.ox || 0) - (A.ox || 0)) * e });
    // стіл «виростає» з плаского: бортик і дерево підіймаються
    const rise = a.dir === 'in' ? e : 1 - e;
    if (S.table) S.table.scale.y = .03 + .97 * rise;
    blend(rise);
    if (k >= 1) {
      S.camAnim = null; unblend();
      if (a.dir === 'in') { setCam(fin); if (S.table) S.table.scale.y = 1; body().add('pk3d-show', 'pk3d-done'); }
      else { body().remove('pk3d', 'pk3d-show', 'pk3d-out'); S.fading = false; if (S.table) S.table.scale.y = 1; setCam(fin); }
    }
  }
  // під час руху обидва столи видно: плаский нахиляється разом із камерою (наче піднімається в 3D) і тане,
  // а 3D проступає крізь нього; p: 0 — 2D, 1 — 3D
  const sstep = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  function blend(p) {
    const t = document.getElementById('pk-table'), f = document.getElementById('pk-felt');
    if (t) {
      const oy = f ? f.offsetTop + f.offsetHeight / 2 : t.offsetHeight / 2;
      t.style.transition = 'none'; t.style.transformOrigin = `50% ${oy}px`;
      t.style.transform = `perspective(1100px) rotateX(${(p * (S.portrait ? 26 : 36)).toFixed(2)}deg) scale(${(1 - p * .05).toFixed(3)})`;
      t.style.opacity = (1 - sstep(.2, .85, p)).toFixed(3);
    }
    const o = sstep(.05, .75, p).toFixed(3);
    [S.canvas, S.over].forEach(el => { el.style.transition = 'none'; el.style.opacity = o; });
  }
  function unblend() {
    const t = document.getElementById('pk-table');
    if (t) ['transition', 'transformOrigin', 'transform', 'opacity'].forEach(k => { t.style[k] = ''; });
    [S.canvas, S.over].forEach(el => { el.style.transition = ''; el.style.opacity = ''; });
  }
  // мої карти: масштаб і де лежить їхній центр (вздовж мого краю)
  const MYK = () => S.portrait ? 1.6 : 1.9;
  const MYZ = () => S.RZ - CH * MYK() / 2 - .18;   // нижній край — ще на сукні, перед бортиком
  const myBottom = () => new S.THREE.Vector3(0, .05, MYZ() + CH * MYK() / 2);
  function resize() {
    wake(400);
    if (!S) return;
    const r = S.arena.getBoundingClientRect(), W = Math.max(100, Math.round(r.width)), H = Math.max(100, Math.round(r.height));
    S.W = W; S.H = H;
    S.renderer.setSize(W, H, false);
    S.canvas.style.width = W + 'px'; S.canvas.style.height = H + 'px';
    const portrait = W / H < .8;
    if (portrait !== S.portrait) {
      S.portrait = portrait;
      S.RX = portrait ? 3.7 : 6.2; S.RZ = portrait ? 5.4 : 3.5;
      buildTable(S);
      S.cards.forEach(c => { c.key = null; });
      if (lastV) { S.snap = true; sync(lastV); S.snap = false; }   // стіл перебудовано — карти одразу на нові місця, без польоту
    }
    fitCamera();
    if (on) { S.renderer.render(S.scene, S.camera); placeUi(); }   // зміна розміру чистить полотно — одразу перемалювати, без блимання
  }

  // ---------- синхронізація з view ----------
  function sync(v) {
    wake();
    const s = S, { THREE } = s, ord = order(v), n = ord.length, kOf = {};
    ord.forEach((i, k) => { kOf[i] = k; });
    const covered = document.body.classList.contains('hand-covered');
    s.coveredWas = covered;
    const many = n > 6, oppK = n > 9 ? .72 : many ? .82 : 1;
    s.over.classList.toggle('tight', n > 9);
    // карти
    const want = new Map();
    // черга роздачі, як за справжнім столом: по одній карті кожному, починаючи зліва від кнопки, два кола
    const dealt = [];
    for (let j = 1; j <= n; j++) { const i = (v.button + j) % n, q = v.players[i]; if (q && q.inHand && q.hole.length && !q.out && !q.left) dealt.push(i); }
    const revealers = dealt.filter(i => i !== v.seat && v.players[i].hole.length && !v.players[i].hole[0].hidden);
    v.players.forEach((p, i) => {
      if (!p.inHand || !p.hole.length || p.out || p.left) return;
      const a = ang(kOf[i], n), me = i === v.seat;
      p.hole.forEach((c, k) => {
        if (p.folded && !me && !p.shown) { want.set(c.id, { c, muck: true }); return; }
        let pos, rot, sc = oppK;
        if (me) {
          // мої — великі, лежать на сукні біля мого краю (у межах столу)
          sc = MYK();
          pos = new THREE.Vector3((k - .5) * CW * sc * 1.04, .03 + k * .005, MYZ());
          rot = { x: 0, y: 0, z: (k - .5) * -.06 };
          if (p.folded) { pos = new THREE.Vector3((k - .5) * .5, .02 + k * .004, s.RZ * .7); rot = { x: 0, y: 0, z: covered && !p.shown ? Math.PI : 0 }; sc = 1; }   // пас — сорочкою (Cover); 👁 чи «Показати» — лицем
          else if (covered) rot = { x: 0, y: 0, z: Math.PI + (k - .5) * -.06 };
        } else {
          const base = oval(a, .76), sd = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar((k - .5) * (c.hidden ? .42 : .78) * oppK);   // відкриті — ширше, щоб нижню карту було видно
          pos = base.add(sd).setY(.01 + k * .004);
          rot = { x: 0, y: Math.PI / 2 - a + (k - .5) * .15, z: c.hidden ? Math.PI : 0 };
        }
        want.set(c.id, { c, pos, rot, sc, mine: me && !p.folded, deal: k * dealt.length + Math.max(0, dealt.indexOf(i)), rev: me ? null : Math.max(0, revealers.indexOf(i)) });
      });
    });
    // спільні карти: на широкому столі — рядком; на вертикальному (телефон) — 3 + 2, зате великі
    const bk = s.portrait ? 2.05 : 1.6, rest = v.phase === 'handOver' && v.rest ? v.rest : [];
    const boardAt = k => {
      if (!s.portrait) return new THREE.Vector3((k - 2) * (CW * bk + .1), .01, s.RZ * .04);
      const row = k < 3 ? 0 : 1, dz = (CH * bk + .16) / 2;
      return new THREE.Vector3((row ? k - 3.5 : k - 1) * (CW * bk + .12), .01, s.RZ * .04 + (row ? dz : -dz));
    };
    v.board.concat(rest).forEach((c, k) => {
      want.set(c.id, { c, pos: boardAt(k), rot: { x: 0, y: 0, z: 0 }, sc: bk, ghost: k >= v.board.length, slow: v.runout && k === 4 && k < v.board.length });
    });
    const W = v.phase === 'handOver' && v.win;
    let boardN = 0;
    want.forEach((w, id) => {
      let rec = s.cards.get(id), fresh = false;
      if (!rec) { rec = makeCard(s, id); fresh = true; }
      if (!w.c.hidden && w.c.r && rec.known !== w.c.r + w.c.s) { rec.known = w.c.r + w.c.s; rec.faceMat.map = s.faceTex(w.c); rec.faceMat.needsUpdate = true; }
      if (rec.faceMat.transparent !== !!w.ghost) { rec.faceMat.transparent = !!w.ghost; rec.faceMat.opacity = w.ghost ? .55 : 1; rec.faceMat.needsUpdate = true; }
      if (w.muck) {
        if (!rec.mucked) { rec.mucked = true; tween(rec.obj, { pos: s.DEALER.clone().setY(.02), rot: { x: 0, y: Math.random(), z: Math.PI } }, 450, { arc: .4, done: () => { rec.obj.visible = false; } }); }
        return;
      }
      rec.mucked = false; rec.obj.visible = true;
      const key = w.pos.toArray().map(x => x.toFixed(3)).join() + '|' + w.rot.x + w.rot.y + w.rot.z + '|' + w.sc;
      if (rec.key === key) return;
      rec.key = key;
      rec.obj.scale.setScalar(w.sc);
      rec.obj.children.forEach(m => { m.castShadow = !w.mine; });
      if (s.snap) { s.tweens = s.tweens.filter(t => t.obj !== rec.obj); rec.obj.position.copy(w.pos); rec.obj.rotation.set(w.rot.x, w.rot.y, w.rot.z); return; }
      if (!fresh) {
        // вскриття: суперники відкривають карти по черзі (як за столом), а не всі разом
        const opening = w.rev != null && Math.abs(rec.obj.rotation.z) > 1.5 && w.rot.z === 0;
        if (opening) tween(rec.obj, { pos: w.pos, rot: w.rot }, 520, { arc: .35, delay: w.rev * 650 });
        else tween(rec.obj, { pos: w.pos, rot: w.rot }, 450, { arc: .2 });
        return;
      }
      // ранаут (усі в ва-банку): остання карта лягає сорочкою і повільно, з паузою, перевертається
      if (w.slow) {
        const down = { x: 0, y: w.rot.y, z: Math.PI };
        tween(rec.obj, { pos: w.pos, rot: down }, 520, { delay: 120, arc: .4, done: () => setTimeout(() => { if (rec.key === key) tween(rec.obj, { pos: w.pos, rot: w.rot }, 1000, { arc: .7 }); }, 550) });
        return;
      }
      // роздача: карта ковзає від дилера низькою дугою, крутячись; спільні — по черзі й перевертаються в польоті
      const hole = w.deal != null, delay = hole ? w.deal * 130 : 120 + boardN++ * 170;
      rec.obj.rotation.y = w.rot.y + (Math.random() < .5 ? -1 : 1) * (2.2 + Math.random());
      if (w.mine && w.rot.z === 0) {
        // мої — лягають сорочкою, а коли роздано всім — я їх «підглядаю»: трохи піднімаються й перевертаються
        const all = dealt.length * 2;
        const down = { x: w.rot.x, y: w.rot.y, z: Math.PI };
        tween(rec.obj, { pos: w.pos, rot: down }, 480, { delay, arc: .28, done: () => {
          const wait = Math.max(120, (all - w.deal - 1) * 130 + 260);
          setTimeout(() => { if (rec.key === key) tween(rec.obj, { pos: w.pos, rot: w.rot }, 420, { arc: .55 }); }, wait);
        } });
        return;
      }
      tween(rec.obj, { pos: w.pos, rot: w.rot }, hole ? 480 : 520, { delay, arc: hole ? .28 : .45 });
    });
    s.cards.forEach((rec, id) => {
      if (want.has(id)) return;
      s.cards.delete(id);
      tween(rec.obj, { pos: s.DEALER.clone().setY(.02), rot: { x: 0, y: 0, z: Math.PI } }, 450, { arc: .3, done: () => s.scene.remove(rec.obj) });
    });
    // ставки
    // моя ставка — праворуч від моїх карт (вони стоять і закривали б фішки)
    const betAt = i => i === v.seat ? new THREE.Vector3(CW * MYK() + .6, 0, s.RZ * .62) : oval(ang(kOf[i], n), .52);
    v.players.forEach((p, i) => {
      const b = s.bets.get(i), amt = p.bet;
      if ((b ? b.amount : 0) === amt) return;
      if (amt > 0) {
        // фішки летять від гравця по одній, із цокотом; ва-банк — одним широким поштовхом і спалахом
        const st = makeStack(s, amt, many), to = betAt(i), allin = p.allin && !s.allinSeen.has(v.hand + ':' + i);
        if (b) s.scene.remove(b.g);
        st.position.copy(to);
        if (s.snap) { /* одразу на місці */ }
        else if (allin) {
          s.allinSeen.add(v.hand + ':' + i);
          st.position.copy(oval(ang(kOf[i], n), .95).setY(.05));
          tween(st, { pos: to }, 650, { arc: .08 });
        } else chipsIn(st, b ? b.g.position.clone() : oval(ang(kOf[i], n), 1).setY(.25), b ? 0 : 0);
        s.bets.set(i, { g: st, amount: amt, at: to });
      } else if (b) {
        s.bets.delete(i);
        tween(b.g, { pos: s.POT.clone().add(new THREE.Vector3(Math.cos(i * 2.4) * .45, 0, Math.sin(i * 2.4) * .25)) }, 450, { arc: .25, done: () => s.scene.remove(b.g) });   // кожна ставка — у свою точку біля банку, щоб стоси не злипались (мерехтіли)
      }
    });
    // банк
    const potNow = v.phase === 'handOver' ? 0 : v.pot - v.players.reduce((t, p) => t + p.bet, 0);
    if (potNow !== s.pot.amount && v.phase !== 'handOver') {
      const old = s.pot.g;
      s.pot.amount = potNow;
      setTimeout(() => {
        if (old) s.scene.remove(old);
        if (s.pot.g && s.pot.g !== old) s.scene.remove(s.pot.g);
        s.pot.g = s.pot.amount > 0 ? makeStack(s, s.pot.amount) : null;
        if (s.pot.g) s.pot.g.position.copy(s.POT);
      }, 460);
    }
    if (W && s.pot.g && !s.pot.paid) {
      s.pot.paid = true;
      const ws = [...new Set(W.pots.flatMap(p => p.winners))], st = s.pot.g;
      s.pot.g = null; s.pot.amount = 0;
      const wk = ws.filter(w => kOf[w] != null);
      // купка їде над картами і столом аж за край — до низу екрана (для мене) чи за табличку переможця
      if (wk.length) setTimeout(() => chipsOut(st, wk.map(w => w === v.seat ? new THREE.Vector3(0, 0, s.RZ * 1.9) : oval(ang(kOf[w], n), 1.45))), 600);
      else s.scene.remove(st);
      // табличка переможця спалахує, над нею випливає «+сума»
      if (!s.gainSeen.has(v.hand)) { s.gainSeen.add(v.hand); wk.forEach(w => { const pl = v.players[w]; if (pl.net > 0) setTimeout(() => gain(kOf[w], n, w === v.seat, '+' + fmt(pl.net)), 900); }); }
    }
    if (v.phase !== 'handOver') s.pot.paid = false;
    s.potText = potNow > 0 ? potNow : W ? W.pots.reduce((t, p) => t + p.amount, 0) : 0;
    dealerPuck(v, kOf, n);
    labels(v);
    s.turnAt = v.phase === 'play' && v.turn >= 0 && kOf[v.turn] != null ? oval(ang(kOf[v.turn], n), v.turn === v.seat ? .6 : .7) : null;
    plates(v, ord, kOf);
    mine(v);
    bubbles(v, kOf, n);
  }
  // мої карти — звичайні HTML-карти під столом (у 3D вони обрізались краєм); ті самі класи, що в 2D: «сховати карти» працює
  function mine(v) {
    const s = S, p = v.seat >= 0 ? v.players[v.seat] : null, mk = lastX.cardHTML;
    const has = !!(p && mk && p.inHand && p.hole.length && !p.out && !p.left);
    // місце під мої карти тримаємо, поки я за столом (щоб стіл не стрибав між роздачами)
    const seated = !!(p && !p.out && !p.left);
    if (!!s.fitMine !== seated) { s.fitMine = seated; fitCamera(); }
    s.mine = has;
    if (!s.mineEl) { s.mineEl = document.createElement('div'); s.mineEl.className = 'pk-seat me p3-mine'; s.over.append(s.mineEl); }
    if (!has) { s.mineEl.innerHTML = ''; s.mineEl._h = ''; return; }
    const W = v.phase === 'handOver' && v.win, show = W && W.showdown && W.hands[v.seat] && !p.folded;
    const winners = W ? new Set(W.pots.flatMap(x => x.winners)) : new Set(), best = show ? new Set(W.hands[v.seat].best) : null;
    const cls = c => show ? (best.has(c.id) && winners.has(v.seat) ? 'best' : 'dim') : '';
    const html = `<div class="pk-hole${p.folded ? ' folded' : ''}" style="--cw:60px">${p.hole.map((c, k) => mk(c, cls(c), `--n:${k}`)).join('')}</div>`;
    if (s.mineEl._h !== html) { s.mineEl.innerHTML = html; s.mineEl._h = html; }
  }

  // ---------- підписи: скільки поставив кожен і скільки в банку ----------
  function labels(v) {
    const s = S;
    s.betLbl = s.betLbl || new Map();
    s.betLbl.forEach((d, i) => { if (!s.bets.has(i)) { d.remove(); s.betLbl.delete(i); } });
    s.bets.forEach((b, i) => {
      let d = s.betLbl.get(i);
      if (!d) { d = document.createElement('div'); d.className = 'p3-amt'; s.over.append(d); s.betLbl.set(i, d); }
      d.textContent = fmt(b.amount);
    });
    if (!s.potLbl) { s.potLbl = document.createElement('div'); s.potLbl.className = 'p3-pot'; s.over.append(s.potLbl); }
    s.potLbl.innerHTML = s.potText ? `Банк <b>${fmt(s.potText)}</b>` : '';
    s.potLbl.style.display = s.potText ? '' : 'none';
  }

  // ---------- таблички й хмаринки (HTML поверх полотна) ----------
  const v3 = () => new S.THREE.Vector3();
  function toScreen(p) { const q = v3().copy(p).project(S.camera); return { x: (q.x + 1) / 2 * S.W, y: (1 - q.y) / 2 * S.H }; }
  function platePos(k, n, me) { return oval(ang(k, n), me ? 1.12 : 1.22).setY(.3); }
  // де на екрані табличка: моя — під бортиком, під моїми картами
  function plateScreen(k, n, me) {
    if (!me || !S.fitMine) return toScreen(platePos(k, n, me));
    const q = toScreen(oval(Math.PI / 2, 1.2).setY(-.2)), b = toScreen(myBottom());
    return { x: q.x, y: Math.max(q.y, b.y) + 26 };
  }
  function plates(v, ord, kOf) {
    const n = ord.length, s = S;
    while (s.plates.length < n) { const d = document.createElement('div'); d.className = 'p3-plate'; s.over.append(d); s.plates.push(d); }
    while (s.plates.length > n) s.plates.pop().remove();
    const W = v.phase === 'handOver' && v.win, winners = W ? new Set(W.pots.flatMap(p => p.winners)) : new Set();
    ord.forEach((i, k) => {
      const p = v.players[i], d = s.plates[k], me = i === v.seat, seat = v.seats && v.seats[i];
      const turn = v.phase === 'play' && v.turn === i, off = seat && !seat.online && seat.kind !== 'bot';
      const pos = p.inHand && v.phase !== 'matchOver' ? (i === v.sbSeat ? '<i class="p3-pos">МБ</i>' : i === v.bbSeat ? '<i class="p3-pos">ВБ</i>' : '') : '';
      const hand = W && W.showdown && W.hands[i] && !p.folded ? `<div class="p3-hand${winners.has(i) ? ' win' : ''}">${esc(W.hands[i].name)}</div>`
        : p.allin && p.inHand && !p.folded && v.phase !== 'handOver' ? '<div class="p3-hand ai">ВА-БАНК</div>' : '';
      const html = `${pos}<div class="nm" ${me ? '' : `style="color:${NICK[i % NICK.length]}"`}>${p.isBot ? '🤖 ' : ''}${p.out ? '💀 ' : p.left ? '🚪 ' : ''}${esc(p.name)}</div>`
        + `<div class="ch">${p.out ? (p.place ? p.place + '-е місце' : 'вибув') : p.broke ? 'без фішок' : fmt(p.chips)}</div>${hand}${turn ? '<div class="p3-ring"></div><div class="p3-tm"></div>' : ''}`;
      if (d._h !== html) { d.innerHTML = html; d._h = html; }
      d.className = 'p3-plate' + (me ? ' me' : '') + (turn ? ' turn' : '') + (p.folded && p.inHand ? ' folded' : '') + (p.out || p.left ? ' out' : '') + (off ? ' off' : '') + (winners.has(i) ? ' win' : '');
      d._k = k; d._n = n; d._me = me;
    });
    placeUi();
  }
  function placeUi() {
    const s = S;
    s.plates.forEach(d => { const q = plateScreen(d._k, d._n, d._me); d.style.left = q.x + 'px'; d.style.top = q.y + 'px'; });
    if (s.betLbl) s.betLbl.forEach((d, i) => { const b = s.bets.get(i); if (!b) return; const q = toScreen(b.at.clone().setY(.85)); d.style.left = q.x + 'px'; d.style.top = q.y + 'px'; });
    if (s.potLbl && s.POT) { const q = toScreen(s.POT.clone().setY(.4).add(new S.THREE.Vector3(0, 0, -.55)));   // над фішками банку
      s.potLbl.style.left = q.x + 'px'; s.potLbl.style.top = q.y + 'px'; }
    if (window.Cover && Cover.place && on) Cover.place();
    // таймер ходу — смужка, що скорочується
    const tm = s.over.querySelector('.p3-tm'), f = lastX.deadline ? Math.max(0, Math.min(1, (lastX.deadline - Date.now()) / (lastX.turnMs || 15000))) : 1;
    s.timeLeft = f;
    if (tm) tm.style.transform = `scaleX(${f})`;
    const tp = s.over.querySelector('.p3-plate.turn');
    if (tp) { tp.style.setProperty('--left', (f * 360).toFixed(1) + 'deg'); tp.classList.toggle('urgent', f < 1 / 3); }
  }
  function bubbles(v, kOf, n) {
    const s = S, feed = v.feed || [];
    if (!s.seen) { s.seen = v.seq || (feed.length ? feed[feed.length - 1].seq : 0); return; }   // перше малювання — без старих реплік
    feed.forEach(e => {
      if (e.seq <= s.seen) return;
      s.seen = e.seq;
      const t = { fold: ['Пас', 'fold'], check: ['Чек', ''], call: [e.allin ? 'Ва-банк!' : 'Колл ' + fmt(e.amount || 0), e.allin ? 'gold' : ''],
        bet: [(e.allin ? 'Ва-банк ' : 'Бет ') + fmt(e.to || 0), 'gold'], raise: [(e.allin ? 'Ва-банк ' : 'Рейз ') + fmt(e.to || 0), 'gold'] }[e.kind];
      if (!t || kOf[e.seat] == null) return;
      const q = plateScreen(kOf[e.seat], n, e.seat === v.seat);
      const d = document.createElement('div');
      d.className = 'p3-say ' + t[1]; d.textContent = t[0];
      d.style.left = q.x + 'px'; d.style.top = (q.y - 30) + 'px';
      s.over.append(d);
      setTimeout(() => d.remove(), 1900);
    });
  }

  // економія: повна частота кадрів лише під час руху (фішки, карти, камера, щойно змінився стіл); у спокої — 15 кадрів/с
  const IDLE_FPS = 15;
  function wake(ms) { if (S) S.busyUntil = Math.max(S.busyUntil || 0, performance.now() + (ms || 800)); }
  function frame() {
    if (!S) return;
    requestAnimationFrame(frame);
    if (!on && !S.fading) return;
    const now = performance.now();
    const busy = now < (S.busyUntil || 0) || S.tweens.length || S.fx.length || S.fading || S.camAnim;
    if (!busy && now - (S.lastDraw || 0) < 1000 / IDLE_FPS - 2 && !(lastV && document.body.classList.contains('hand-covered') !== S.coveredWas)) return;
    S.lastDraw = now;
    runTweens(now);   // не час кадру rAF: він буває раніший за performance.now() — анімації стояли
    camStep(now);
    glowStep(now);
    runFx(now);
    if (lastV && document.body.classList.contains('hand-covered') !== S.coveredWas) sync(lastV);
    S.renderer.render(S.scene, S.camera);
    placeUi();
  }

  const body = () => document.body.classList;
  function setBtn() {
    const b = document.getElementById('btn-3d');
    if (b) { b.textContent = on ? '2D' : '3D'; b.title = on ? 'Звичайний плаский стіл' : 'Об’ємний стіл (3D)'; }
  }
  const timers = [];
  const later = (f, ms) => timers.push(setTimeout(f, ms));
  const clearT = () => { while (timers.length) clearTimeout(timers.pop()); };
  // одразу 3D, без анімації (сторінка відкрилась уже в 3D)
  function showNow() { clearT(); unblend(); S.fading = false; S.camAnim = null; if (S.table) S.table.scale.y = 1; body().remove('pk3d-out'); body().add('pk3d', 'pk3d-show', 'pk3d-done'); if (S.camFinal) setCam(S.camFinal); }
  // 2D → 3D: 3D-стіл лягає згори точно на плаский; далі обидва рухаються разом — плаский нахиляється й тане, 3D піднімається й проступає
  function animIn() {
    clearT(); S.fading = false;
    body().remove('pk3d-out', 'pk3d-done', 'pk3d-show');
    const top = topPose();   // рахуємо, поки плаский стіл ще на місці
    body().add('pk3d');
    resize(); if (lastV) sync(lastV);
    S.camAnim = { dir: 'in', t0: performance.now(), ms: 1500, top };
    setCam(top); if (S.table) S.table.scale.y = .03;
    blend(0);   // далі — camStep кожен кадр; у кінці pk3d-show/pk3d-done
  }
  // 3D → 2D: те саме навпаки — 3D опускається й тане, плаский випрямляється й проступає
  function animOut() {
    clearT(); S.fading = true;
    unblend();
    const top = topPose();   // плаский стіл ще без нахилу — рахуємо його місце
    body().remove('pk3d-done');
    blend(1);
    S.camAnim = { dir: 'out', t0: performance.now(), ms: 1400, top };
  }
  function ensure() {
    if (S || loading) return loading;
    loading = import(THREE_URL).then(THREE => { build(THREE); if (!on) return; if (lastV) { resize(); sync(lastV); } if (wantAnim) animIn(); else showNow(); wantAnim = false; })
      .catch(() => { on = false; setBtn(); loading = null; const t = document.getElementById('toast'); if (t) { t.textContent = 'Не вдалося завантажити 3D — лишаємо звичайний стіл'; t.classList.remove('hidden'); setTimeout(() => t.classList.add('hidden'), 3500); } });
    return loading;
  }

  window.Poker3D = {
    get on() { return on; },
    set(v) {
      on = !!v;
      try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) { /* */ }
      setBtn();
      if (on) { if (S) animIn(); else { wantAnim = true; ensure(); } }
      else if (S && (body().contains('pk3d') || body().contains('pk3d-out'))) animOut();
    },
    toggle() { this.set(!on); },
    // «мій хід»: мої карти коротко підстрибують
    bump() {
      if (!S || !lastV) return;
      const p = lastV.players[lastV.seat];
      if (!p || p.folded) return;
      p.hole.forEach((c, k) => {
        const rec = S.cards.get(c.id);
        if (!rec || S.tweens.some(t => t.obj === rec.obj)) return;
        const at = rec.obj.position.clone();
        setTimeout(() => tween(rec.obj, { pos: at }, 520, { arc: .55 }), k * 70);
      });
    },
    get _s() { return S; },
    render(v, x) {
      lastV = v; lastX = x || {};
      if (!on) return;
      if (!S) { ensure(); return; }
      sync(v);
    },
    reset() {   // нова гра / інша кімната — прибрати все зі столу
      if (!S) return;
      S.cards.forEach(r => S.scene.remove(r.obj)); S.cards.clear();
      S.bets.forEach(b => S.scene.remove(b.g)); S.bets.clear();
      if (S.pot.g) S.scene.remove(S.pot.g); S.pot = { g: null, amount: 0, paid: false };
      S.tweens.length = 0; S.seen = 0; lastV = null;
    },
  };
  setBtn();
  document.addEventListener('DOMContentLoaded', setBtn);
})();
