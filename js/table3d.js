/* Спільний 3D-стіл для карткових ігор (three.js) — винесено з Бріджа 3D, з усіма його правками:
 * сукно й бортик, HD (кнопка «HD», localStorage 'br.hq' — спільний для всіх ігор), моя рука віялом (видно ліву смужку кожної карти,
 * малюється строго за номером, кутики не йдуть під сукно, клік — по намальованій зверху), м'яке світіння вибору, сорочки суперників
 * віялом у бік табличок (на ПК таблички сідають біля своїх карт), світіння під тим, хто ходить, комети напрямку, політ взятих карт у руку,
 * колода-брусок, «сховати карти», економія кадрів у спокої, прискорення анімацій, коли грають самі боти (Anim.k).
 * Логіка, кнопки, вікна, сповіщення — з 2D гри; 3D лише малює. Гра дає cfg (див. bridge3d.js / durak3d.js / liar3d.js):
 *  key — localStorage для «3D увімкнено»; label(c)/sym(c) — підписи карти; hand(v) — мої карти; state(el) — {ok, sel, glow} з класів 2D-карти;
 *  spots(portrait, THREE) — {DECK, PILE}; table(api, v, want) — карти на столі (kind 'pile', можна el — клік по ньому);
 *  plays(v, fresh) — Map id→{seat,k} (звідки летить зіграна карта); round(v), turn(v), over(v), dir(v) (1/-1/0 — комети), deckCount(v), canDraw(v),
 *  deckLabel(), deckClick(), extra(api, v) — свої об'єкти (козир під прикупом, бито…). */
(function () {
  'use strict';
  window.Table3D = function (cfg) {
  const THREE_URL = 'https://unpkg.com/three@0.170.0/build/three.module.js';
  const KEY = cfg.key, HQKEY = 'br.hq';
  const $ = s => document.querySelector(s);
  let on = false, S = null, loading = null, lastV = null;
  try { on = localStorage.getItem(KEY) === '1'; } catch (e) { /* */ }
  const SHOT = /[?&]shot3d/.test(location.search);
  // тести на відеокарті: headless-знімок не бачить WebGL-полотна — через snap мс кладемо кадр полотна картинкою під написи
  const SNAP = SHOT && +((location.search.match(/[?&]snap=(\d+)/) || [])[1] || 0);
  if (SNAP) setTimeout(() => { if (!S) return; const im = document.createElement('img'); im.src = S.canvas.toDataURL(); im.style.cssText = S.canvas.style.cssText + ';position:fixed;z-index:0;pointer-events:none'; S.canvas.style.visibility = 'hidden'; document.body.appendChild(im); }, SNAP);
  // «Гарна графіка» (пробна): відбиття оточення, ворс сукна, шкіра й лак бортика, тінь під столом. Кнопка «HD» у 3D.
  let hq = false;
  try { hq = localStorage.getItem(HQKEY) === '1'; } catch (e) { /* */ }   // тести: headless не крутить rAF — кадри по таймеру

  // ---------- сцена ----------
  function build(THREE) {
    const canvas = document.createElement('canvas');
    canvas.id = 'br3d';
    const over = document.createElement('div');
    over.id = 'br3d-ui';
    document.body.append(canvas, over);
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: SHOT });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, .1, 100);
    const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x1a0f05, .55); scene.add(hemi);
    const lamp = new THREE.SpotLight(0xfff1d6, 165, 30, Math.PI / 4.2, .55, 1.6);
    lamp.position.set(0, 11, 1.5); lamp.target.position.set(0, 0, .3);
    lamp.castShadow = true; lamp.shadow.mapSize.set(2048, 2048); lamp.shadow.bias = -.0004; lamp.shadow.radius = 6;
    scene.add(lamp, lamp.target);
    const rim = new THREE.DirectionalLight(0x88b0ff, .35); rim.position.set(-8, 6, -6); scene.add(rim);
    const s = S = { THREE, canvas, over, renderer, scene, camera, ANISO: renderer.capabilities.getMaxAnisotropy(), table: null, RX: 6.2, RZ: 3.5, portrait: null,
      cards: new Map(), pts: new Map(), deck: null, hover: null, rect: null, W: 0, H: 0, seen: new Set() };
    s.canvasTex = (w, h, draw) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      draw(c.getContext('2d'), w, h);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = s.ANISO; return t;
    };
    makeCardsKit(s);
    makeDirRing(s);
    s.lamp = lamp; s.rim = rim; s.hemi = hemi;
    applyQuality(s);
    bindPointer(s);
    addEventListener('resize', () => { if (on && lastV) render(lastV); });
    if (SHOT) setInterval(frame, 33); else requestAnimationFrame(frame);
    return s;
  }

  // ---------- якість ----------
  // кімната для відбиттів без додаткових файлів: темні стіни, яскрава лампа над столом і кілька м'яких вікон
  function makeEnv(s) {
    const { THREE } = s, room = new THREE.Scene();
    room.add(new THREE.Mesh(new THREE.BoxGeometry(30, 14, 30), new THREE.MeshBasicMaterial({ color: 0x1a120c, side: THREE.BackSide })));
    const panel = (w, h, col, x, y, z, rx, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, 0); room.add(m); };
    panel(5, 5, 0xfff0d0, 0, 6.8, 0, Math.PI / 2);          // лампа над столом
    panel(9, 3, 0x6a7a90, 0, 3, -14.8);                     // вікно за столом
    panel(6, 3, 0x806a50, -14.8, 3, 2, 0, Math.PI / 2);     // теплі стіни з боків
    panel(6, 3, 0x806a50, 14.8, 3, 2, 0, -Math.PI / 2);
    const pm = new THREE.PMREMGenerator(s.renderer);
    const t = pm.fromScene(room, .03).texture;
    pm.dispose();
    return t;
  }
  function noiseTex(s, w, h, draw, repeat) {
    const t = s.canvasTex(w, h, draw);
    t.colorSpace = s.THREE.NoColorSpace; t.wrapS = t.wrapT = s.THREE.RepeatWrapping;
    if (repeat) t.repeat.set(repeat, repeat);
    return t;
  }
  // карти в HQ: легкий лак (блік від лампи), тиснення «полотно»; без HQ — матові, як були
  function cardQuality(s, m, isBack) {
    const q = s.hq;
    m.roughness = q ? (isBack ? .5 : .6) : (isBack ? .65 : .9);
    m.clearcoat = q ? .35 : 0; m.clearcoatRoughness = .28;
    m.bumpMap = q ? s.linen : null; m.bumpScale = .25;
    m.needsUpdate = true;
  }
  function applyQuality(s) {
    const { THREE } = s;
    s.hq = hq;
    if (hq && !s.env) s.env = makeEnv(s);
    s.scene.environment = hq ? s.env : null;
    s.scene.environmentIntensity = .55;
    s.renderer.toneMappingExposure = hq ? 1.0 : 1.05;
    // світло з лампи — більше контрасту: яскрава пляма в центрі, краї стола в напівтемряві
    s.hemi.intensity = hq ? .3 : .55;
    s.lamp.intensity = hq ? 210 : 165;
    s.lamp.penumbra = hq ? .75 : .55;
    s.lamp.shadow.radius = hq ? 9 : 6;
    s.lamp.shadow.mapSize.set(hq ? 4096 : 2048, hq ? 4096 : 2048);
    if (s.lamp.shadow.map) { s.lamp.shadow.map.dispose(); s.lamp.shadow.map = null; }
    cardQuality(s, s.backMat, true);
    s.cards.forEach(r => {
      cardQuality(s, r.faceMat);
      r.edge.visible = hq && r.ord < 0;
      if (r.backMine) cardQuality(s, r.backMine, true);
      if (r.c && r.faceMat.map !== s.backTex) r.faceMat.map = s.faceTex(r.c);   // чіткіша / звичайна текстура
    });
    if (s.portrait != null) buildTable(s);
    document.body.classList.toggle('b3d-hq', hq);
  }

  const rr = (x, X, Y, W, H, r) => { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + W, Y, X + W, Y + H, r); x.arcTo(X + W, Y + H, X, Y + H, r); x.arcTo(X, Y + H, X, Y, r); x.arcTo(X, Y, X + W, Y, r); x.closePath(); };
  function buildTable(s) {
    const { THREE } = s, RX = s.RX, RZ = s.RZ;
    if (s.table) s.scene.remove(s.table);
    const g = new THREE.Group();
    const ell = k => { const pts = []; for (let i = 0; i < 160; i++) { const a = i / 160 * Math.PI * 2; pts.push(new THREE.Vector2(RX * k * Math.cos(a), RZ * k * Math.sin(a))); } return new THREE.Shape(pts); };
    const feltTex = s.canvasTex(2048, Math.round(2048 * RZ / RX), (x, w, h) => {
      const gr = x.createRadialGradient(w / 2, h * .45, 50, w / 2, h / 2, Math.max(w, h) * .55);
      gr.addColorStop(0, '#1f8a55'); gr.addColorStop(.6, '#156b40'); gr.addColorStop(1, '#0b4027');
      x.fillStyle = gr; x.fillRect(0, 0, w, h);
      const img = x.getImageData(0, 0, w, h), d = img.data;
      for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - .5) * 14; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
      x.putImageData(img, 0, 0);
      x.strokeStyle = 'rgba(242,193,78,.28)'; x.lineWidth = 5;
      x.beginPath(); x.ellipse(w / 2, h / 2, w * .3, h * .26, 0, 0, Math.PI * 2); x.stroke();
    });
    let feltMat;
    if (s.hq) {
      // ворс: дрібний шум як рельєф + «оксамитовий» відблиск (sheen)
      s.feltBump = s.feltBump || noiseTex(s, 512, 512, (x, w, h) => {
        const img = x.createImageData(w, h), d = img.data;
        for (let i = 0; i < d.length; i += 4) { const n = 128 + (Math.random() - .5) * 90; d[i] = d[i + 1] = d[i + 2] = n; d[i + 3] = 255; }
        x.putImageData(img, 0, 0);
      }, 9);
      feltMat = new THREE.MeshPhysicalMaterial({ map: feltTex, roughness: 1, bumpMap: s.feltBump, bumpScale: 1.2, sheen: .35, sheenRoughness: .8, sheenColor: new THREE.Color(0x2f8f5c), envMapIntensity: .12 });
    } else feltMat = new THREE.MeshStandardMaterial({ map: feltTex, roughness: .95 });
    const felt = new THREE.Mesh(new THREE.ShapeGeometry(ell(1), 96), feltMat);
    { const pos = felt.geometry.attributes.position, uv = felt.geometry.attributes.uv;
      for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / (2 * RX) + .5, pos.getY(i) / (2 * RZ) + .5); }
    felt.rotation.x = -Math.PI / 2; felt.receiveShadow = true;
    const ring = (a, b, depth, bevel) => {
      const sh = ell(b); sh.holes.push(ell(a));
      const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 6, curveSegments: 128 });
      geo.rotateX(-Math.PI / 2); return geo;
    };
    let railMat, woodMat;
    if (s.hq) {
      // шкіряний бортик (дрібна зернистість + легкий лак) і полірована деревина низу
      s.leatherBump = s.leatherBump || noiseTex(s, 512, 512, (x, w, h) => {
        x.fillStyle = '#808080'; x.fillRect(0, 0, w, h);
        for (let i = 0; i < 9000; i++) { const r = 1 + Math.random() * 3.5; x.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,255,255'},${.08 + Math.random() * .12})`; x.beginPath(); x.arc(Math.random() * w, Math.random() * h, r, 0, 7); x.fill(); }
      }, 1.2);
      s.woodTex = s.woodTex || (() => { const t = s.canvasTex(1024, 256, (x, w, h) => {
        x.fillStyle = '#2b170b'; x.fillRect(0, 0, w, h);
        for (let i = 0; i < 160; i++) {
          const y = Math.random() * h, a = .04 + Math.random() * .12;
          x.strokeStyle = Math.random() < .5 ? `rgba(90,50,24,${a})` : `rgba(10,5,2,${a})`; x.lineWidth = .6 + Math.random() * 2.4;
          x.beginPath(); x.moveTo(0, y); for (let X = 0; X <= w; X += 32) x.lineTo(X, y + Math.sin(X / 90 + i) * 4 + Math.sin(X / 23 + i * 3) * 1.2); x.stroke();
        }
      }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(.18, .7); return t; })();
      railMat = new THREE.MeshPhysicalMaterial({ color: 0x3a1f0e, roughness: .55, bumpMap: s.leatherBump, bumpScale: .5, clearcoat: .6, clearcoatRoughness: .38 });
      woodMat = new THREE.MeshPhysicalMaterial({ map: s.woodTex, color: 0xb08060, roughness: .45, clearcoat: 1, clearcoatRoughness: .12 });
    } else {
      railMat = new THREE.MeshStandardMaterial({ color: 0x3a1f0e, roughness: .42, metalness: .05 });
      woodMat = new THREE.MeshStandardMaterial({ color: 0x24140a, roughness: .6 });
    }
    const rail = new THREE.Mesh(ring(1.0, 1.13, .22, .16), railMat);
    rail.castShadow = rail.receiveShadow = true;
    const trim = new THREE.Mesh(ring(.985, 1.0, .05, .015), new THREE.MeshStandardMaterial({ color: 0xc9a14a, roughness: s.hq ? .22 : .3, metalness: s.hq ? .95 : .85 }));
    const wood = new THREE.Mesh(ring(1.0, 1.2, .5, .04), woodMat);
    wood.position.y = -.5;
    g.add(felt, rail, trim, wood);
    if (s.hq) {
      // м'яка тінь стола на підлозі — стіл «стоїть», а не висить
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(RX * 3, RZ * 3), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false,
        map: s.canvasTex(256, 256, (x, w) => { const gr = x.createRadialGradient(w / 2, w / 2, w * .2, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(0,0,0,.75)'); gr.addColorStop(.55, 'rgba(0,0,0,.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, w, w); }) }));
      sh.rotation.x = -Math.PI / 2; sh.position.y = -.62; sh.renderOrder = -1;
      g.add(sh);
    }
    s.scene.add(g); s.table = g;
  }

  // ---------- напрямок ходу: дві світлі комети біжать по золотому овалу сукна ----------
  function makeDirRing(s) {
    const { THREE } = s;
    const tex = s.canvasTex(64, 64, (x, w) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,236,170,1)'); g.addColorStop(.35, 'rgba(242,193,78,.75)'); g.addColorStop(1, 'rgba(242,193,78,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w); });
    const geo = new THREE.PlaneGeometry(.26, .26);
    s.comets = [];
    for (let c = 0; c < 2; c++) for (let j = 0; j < 26; j++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: Math.pow(1 - j / 26, 1.6) }));
      m.rotation.x = -Math.PI / 2; m.scale.setScalar(1 - j / 26 * .6);
      s.scene.add(m); s.comets.push({ m, c, j });
    }
    s.dirPhase = 0; s.dirT = performance.now();
  }
  function stepDirRing(now) {
    const s = S, d0 = lastV ? (cfg.dir ? cfg.dir(lastV) : 1) : 1, dir = d0 === -1 ? -1 : 1, dt = Math.min(.1, (now - s.dirT) / 1000);
    s.comets.forEach(({ m }) => { m.visible = !!d0; });
    if (!d0) return;
    s.dirT = now;
    // dir 1 — за годинниковою стрілкою, як у 2D (зверху на сукню: кут росте)
    s.dirPhase += dt * .7 * dir;
    const ax = s.RX * .6, az = s.RZ * .52;
    s.comets.forEach(({ m, c, j }) => {
      const a = s.dirPhase + c * Math.PI - j * .045 * dir;
      m.position.set(Math.cos(a) * ax, .012, Math.sin(a) * az);
    });
  }

  // ---------- карти ----------
  const CW = .62, CH = .88, RED = { H: 1, D: 1 };
  function makeCardsKit(s) {
    const { THREE } = s, cache = {};
    s.faceTex = c => {
      const Q = s.hq ? 2 : 1, k = c.r + c.s + Q;   // HQ — текстура вдвічі чіткіша
      if (cache[k]) return cache[k];
      const col = RED[c.s] ? '#c8202c' : '#16161a', sy = cfg.sym(c), lb = cfg.label(c), pic = 'JQKA'.includes(c.r);
      let img = null;
      const draw = (x, W, H) => {
        x.setTransform(Q, 0, 0, Q, 0, 0); x.clearRect(0, 0, 256, 364);
        const w = 256, h = 364;
        rr(x, 2, 2, w - 4, h - 4, 22); x.fillStyle = '#fdfcf8'; x.fill(); x.strokeStyle = '#cfcabd'; x.lineWidth = 3; x.stroke();
        if (img) { x.save(); rr(x, 2, 2, w - 4, h - 4, 22); x.clip(); x.drawImage(img, 0, 0, w, h); x.restore(); }
        x.textAlign = 'center'; x.textBaseline = 'alphabetic';
        if (pic) { x.fillStyle = '#fff'; rr(x, 0, 0, 108, 150, 18); x.fill(); rr(x, w - 104, h - 104, 104, 104, 18); x.fill(); }
        x.fillStyle = col;
        x.font = `900 ${lb.length > 1 ? 74 : 92}px "Arial Black", Arial, sans-serif`; x.fillText(lb, 54, 84);
        x.font = '64px "Segoe UI Symbol", "DejaVu Sans", sans-serif'; x.fillText(sy, 54, 142);
        if (pic) { x.font = '92px "Segoe UI Symbol", "DejaVu Sans", sans-serif'; x.textAlign = 'right'; x.fillText(sy, w - 12, h - 14); }
        else { x.font = '180px "Segoe UI Symbol", "DejaVu Sans", sans-serif'; x.textBaseline = 'middle'; x.fillText(sy, w / 2, h * .58); }
      };
      const t = cache[k] = s.canvasTex(256 * Q, 364 * Q, draw);
      if (Q > 1) t.generateMipmaps = true;
      if (pic) { const im = new Image(); im.onload = () => { img = im; draw(t.image.getContext('2d'), 256 * Q, 364 * Q); t.needsUpdate = true; }; im.src = `img/cards/${c.r}${c.s}.png`; }
      return t;
    };
    s.backTex = s.canvasTex(256, 364, (x, w, h) => {
      rr(x, 2, 2, w - 4, h - 4, 22); x.fillStyle = '#fbfaf6'; x.fill();
      rr(x, 14, 14, w - 28, h - 28, 14); x.fillStyle = '#8c1d2c'; x.fill();
      x.save(); x.clip(); x.strokeStyle = 'rgba(255,255,255,.16)'; x.lineWidth = 3;
      for (let i = -h; i < w + h; i += 22) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + h, h); x.stroke(); x.beginPath(); x.moveTo(i + h, 0); x.lineTo(i, h); x.stroke(); }
      x.restore(); rr(x, 26, 26, w - 52, h - 52, 10); x.strokeStyle = 'rgba(242,193,78,.7)'; x.lineWidth = 4; x.stroke();
    });
    s.cardGeo = new THREE.PlaneGeometry(CW, CH);
    s.backMat = new THREE.MeshPhysicalMaterial({ map: s.backTex, color: 0xd8d5ce, roughness: .65, alphaTest: .5 });
    // HQ: тиснення «полотно», як у справжніх картах (дрібна сітка) — ловить світло лампи
    s.linen = (() => { const t = s.canvasTex(256, 256, (x, w, h) => {
      x.fillStyle = '#808080'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < w; i += 4) { x.fillStyle = 'rgba(255,255,255,.22)'; x.fillRect(i, 0, 1.5, h); x.fillStyle = 'rgba(0,0,0,.22)'; x.fillRect(0, i, w, 1.5); }
    }); t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 4.2); return t; })();
    // торець карти (товщина картону) — лише в HQ
    { const r = .05, w = CW / 2, h = CH / 2, sh = new THREE.Shape();
      sh.moveTo(-w + r, -h); sh.lineTo(w - r, -h); sh.quadraticCurveTo(w, -h, w, -h + r); sh.lineTo(w, h - r); sh.quadraticCurveTo(w, h, w - r, h);
      sh.lineTo(-w + r, h); sh.quadraticCurveTo(-w, h, -w, h - r); sh.lineTo(-w, -h + r); sh.quadraticCurveTo(-w, -h, -w + r, -h);
      s.edgeGeo = new THREE.ExtrudeGeometry(sh, { depth: .0056, bevelEnabled: false, curveSegments: 4 });
      s.edgeGeo.rotateX(-Math.PI / 2); s.edgeGeo.translate(0, -.0028, 0);
      // лише бічні стінки (група 1): кришки (група 0) сховані — інакше вони мерехтять крізь лицьову/сорочку
      s.edgeMat = [new THREE.MeshBasicMaterial({ visible: false }), new THREE.MeshStandardMaterial({ color: 0xe9e4d8, roughness: .7 })]; }
    s.BASE = new THREE.Color(0xcfcbc2); s.DIM = new THREE.Color(0x6e6c66);
    s.GLOW = Object.assign({ combo: 0x2fbf62, sel: 0xf2b53e }, cfg.glow || {});   // щойно взяту не світимо — досить того, що вона трохи піднята
    // м'яке світіння навколо карти (розмита рамка, прозоре в центрі) — як тінь-обвідка в 2D
    s.glowTex = s.canvasTex(256, 340, (x, w, h) => {
      x.shadowColor = '#fff'; x.shadowBlur = 34; x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 10;
      for (let k = 0; k < 2; k++) { rr(x, 52, 52, w - 104, h - 104, 18); x.stroke(); }
    });
    s.haloGeo = new THREE.PlaneGeometry(CW * 1.42, CH * 1.32);
  }
  function makeCard(s, id, c, at) {
    const { THREE } = s, obj = new THREE.Group();
    const faceMat = new THREE.MeshPhysicalMaterial({ color: s.BASE.clone(), roughness: s.hq ? .55 : .9, alphaTest: .5, map: c ? s.faceTex(c) : s.backTex });
    const face = new THREE.Mesh(s.cardGeo, faceMat), back = new THREE.Mesh(s.cardGeo, s.backMat);
    face.rotation.x = -Math.PI / 2; back.rotation.x = Math.PI / 2;
    face.position.y = .003; back.position.y = -.003;
    face.castShadow = back.castShadow = true;
    face.userData.id = back.userData.id = id;
    // обвідка (вибрана / можна докинути / щойно взята) — кольорова пластина під картою, трохи більша
    const halo = new THREE.Mesh(s.haloGeo, new THREE.MeshBasicMaterial({ map: s.glowTex, color: 0xffffff, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    halo.rotation.x = -Math.PI / 2; halo.position.y = -.004; halo.visible = false;
    const edge = new THREE.Mesh(s.edgeGeo, s.edgeMat); edge.visible = !!s.hq; edge.castShadow = true;
    obj.add(face, back, halo, edge);
    cardQuality(s, faceMat);
    obj.position.copy(at.pos); obj.rotation.set(at.rot.x, at.rot.y, at.rot.z); obj.scale.setScalar(at.sc || 1);
    s.scene.add(obj);
    const rec = { obj, faceMat, face, back, halo, edge, tw: null, key: '', c, ord: -1 };
    s.cards.set(id, rec);
    return rec;
  }
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  function moveTo(rec, w, ms, arc, delay) {
    const { THREE } = S, key = [w.pos.x, w.pos.y, w.pos.z, w.rot.x, w.rot.y, w.rot.z, w.sc].map(v => v.toFixed(3)).join();
    if (rec.key === key) return;
    rec.key = key;
    if (!ms) { rec.tw = null; rec.obj.position.copy(w.pos); rec.obj.rotation.set(w.rot.x, w.rot.y, w.rot.z); rec.obj.scale.setScalar(w.sc); return; }
    const K = window.Anim ? Anim.k(1) : 1;
    rec.tw = { t0: performance.now() + (delay || 0) * K, ms: ms * K, arc: arc || 0, p0: rec.obj.position.clone(), p1: w.pos.clone(),
      r0: rec.obj.rotation.clone(), r1: new THREE.Euler(w.rot.x, w.rot.y, w.rot.z), s0: rec.obj.scale.x, s1: w.sc };
  }
  // політ карти з колоди в мою руку: дуга вгору й до мене, переворот лицем у другій третині, легке збільшення в повітрі,
  // наприкінці — пом'якшене приземлення з маленьким відскоком і похитуванням
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  function stepDraw(rec, t, k) {
    const o = rec.obj, tr = 1 - Math.pow(1 - Math.min(1, k / .82), 3);           // переліт — швидкий старт, плавне гальмування
    const c = t.ctrl || (t.ctrl = t.p0.clone().lerp(t.p1, .45).add(new S.THREE.Vector3(0, 1.5, .5)));
    const u = 1 - tr;
    o.position.set(u * u * t.p0.x + 2 * u * tr * c.x + tr * tr * t.p1.x, u * u * t.p0.y + 2 * u * tr * c.y + tr * tr * t.p1.y, u * u * t.p0.z + 2 * u * tr * c.z + tr * tr * t.p1.z);
    if (k > .82) o.position.y += Math.sin((k - .82) / .18 * Math.PI) * .045;        // м'який відскок при посадці
    const f = smooth(.12, .62, k);                                                  // переворот лицем догори
    const sway = Math.sin(Math.PI * Math.min(1, k / .9)) * .32 * (1 - k);          // легке закручування в повітрі
    o.rotation.set(t.r0.x + (t.r1.x - t.r0.x) * tr, t.r0.y + (t.r1.y - t.r0.y) * tr + sway, t.r0.z + (t.r1.z - t.r0.z) * f);
    o.scale.setScalar(t.s0 + (t.s1 - t.s0) * tr + Math.sin(Math.PI * tr) * .18 * t.s1);
    if (window.__drawTrace) window.__drawTrace.push([k, o.position.y, o.position.z, o.rotation.z, o.scale.x].map(x => +x.toFixed(2)));   // тести
  }
  // моя рука малюється строго по порядку (номер карти в руці), а не за глибиною: кожна наступна лежить поверх попередньої,
  // тож жодна карта не «провалюється» за інші через нахил віяла
  function handOrder(rec, ord) {
    if (rec.ord === ord) return;
    rec.ord = ord;
    const mine = ord >= 0, base = 1000 + ord * 3;
    // depthTest вимкнений не пише глибину — тоді комети й світіння малювались поверх руки. Тому: тест «завжди» (глибина пишеться),
    // і вся рука — у прозорому проході, де порядок задає renderOrder: світіння карти → карта → світіння наступної → наступна…
    const T = S.THREE, setM = (m, on) => { m.depthFunc = on ? T.AlwaysDepth : T.LessEqualDepth; m.transparent = on || m === rec.halo.material; m.needsUpdate = true; };
    if (mine && !rec.backMine) rec.backMine = S.backMat.clone();
    setM(rec.faceMat, mine); setM(rec.halo.material, mine); if (rec.backMine) setM(rec.backMine, true);
    rec.back.material = mine ? rec.backMine : S.backMat;
    rec.edge.visible = !!S.hq && !mine;   // торець у руці не потрібен — його й так не видно
    rec.halo.renderOrder = mine ? base : 0;
    rec.face.renderOrder = rec.back.renderOrder = mine ? base + 1 : 0;
  }
  function stepTweens(now) {
    S.cards.forEach(rec => {
      const t = rec.tw; if (!t || now < t.t0) return;
      const k = Math.min(1, (now - t.t0) / t.ms), e = ease(k);
      if (t.style === 'draw') { stepDraw(rec, t, k); if (k >= 1) rec.tw = null; return; }
      rec.obj.position.lerpVectors(t.p0, t.p1, e);
      if (t.arc) rec.obj.position.y += Math.sin(Math.PI * e) * t.arc;
      rec.obj.rotation.set(t.r0.x + (t.r1.x - t.r0.x) * e, t.r0.y + (t.r1.y - t.r0.y) * e, t.r0.z + (t.r1.z - t.r0.z) * e);
      rec.obj.scale.setScalar(t.s0 + (t.s1 - t.s0) * e);
      if (k >= 1) rec.tw = null;
    });
  }

  // ---------- геометрія: де на столі те, що в 2D ----------
  const oval = (a, k) => new S.THREE.Vector3(Math.cos(a) * S.RX * k, 0, Math.sin(a) * S.RZ * k);
  // точка екрана (clientX/Y) → точка на сукні
  function ground(x, y) {
    const { THREE } = S, r = S.rect;
    const m = new THREE.Vector2((x - r.left) / r.width * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster(); ray.setFromCamera(m, S.camera);
    const t = -ray.ray.origin.y / ray.ray.direction.y;
    return t > 0 ? ray.ray.origin.clone().addScaledVector(ray.ray.direction, t) : new THREE.Vector3();
  }
  const center = el => { const r = el && el.getBoundingClientRect(); return r && r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; };
  // кут сидіння на овалі — у бік 2D-таблички
  function fanAngle(i) { return S.seatA && S.seatA.has(i) ? S.seatA.get(i) : seatAngle(i); }
  function seatAngle(i) {
    const c = center(document.querySelector(`.opp[data-seat="${i}"]`));
    if (!c) return null;
    const p = ground(c.x, c.y);
    return Math.atan2(p.z / S.RZ, p.x / S.RX);
  }
  function screenOf(p) {
    const v = p.clone().project(S.camera), r = S.rect;
    return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
  }

  function resize() {
    const s = S, { THREE } = s;
    // полотно — над усім столом: від верху арени до низу моєї руки
    const a = $(cfg.arena || '#arena').getBoundingClientRect(), m = $('#me').getBoundingClientRect();
    const rect = { left: Math.min(a.left, m.left), top: a.top, width: Math.max(a.right, m.right) - Math.min(a.left, m.left), height: m.bottom - a.top };
    s.rect = rect;
    Object.assign(s.canvas.style, { left: rect.left + 'px', top: rect.top + 'px', width: rect.width + 'px', height: rect.height + 'px' });
    if (rect.width !== s.W || rect.height !== s.H) { s.W = rect.width; s.H = rect.height; s.renderer.setSize(Math.max(1, rect.width), Math.max(1, rect.height), false); }
    const por = rect.height > rect.width * 1.05;
    if (por !== s.portrait) {
      s.portrait = por;
      if (por) { s.RX = 3.7; s.RZ = 5.4; } else { s.RX = 6.2; s.RZ = 3.5; }
      buildTable(s);
      s.cards.forEach(r => s.scene.remove(r.obj)); s.cards.clear();
    }
    const cam = s.camera;
    cam.aspect = rect.width / Math.max(1, rect.height);
    const dir = por ? new THREE.Vector3(0, .9, .44).normalize() : new THREE.Vector3(0, .8, .6).normalize();
    const vf = THREE.MathUtils.degToRad(cam.fov), hf = 2 * Math.atan(Math.tan(vf / 2) * cam.aspect);
    const dist = Math.max(s.RX * 1.2 / Math.tan(hf / 2), s.RZ * 1.38 / Math.tan(vf / 2)) * .95;
    const target = new THREE.Vector3(0, 0, por ? .7 : .55);
    cam.position.copy(target).addScaledVector(dir, dist);
    cam.lookAt(target);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }

  // ---------- розкладка за view і 2D-сторінкою ----------
  const hash = s => { let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) | 0; return h; };
  function layout(v) {
    const s = S, { THREE } = s, want = new Map();
    // колода й скид — посередині сукна (статус і таймер 2D стоять нижче, над моєю рукою)
    const sp = cfg.spots ? cfg.spots(s.portrait, THREE) : {};
    s.DECK = sp.DECK || (s.portrait ? new THREE.Vector3(-1.1, 0, -1.7) : new THREE.Vector3(-1.5, 0, -1.35));
    s.PILE = sp.PILE || (s.portrait ? new THREE.Vector3(.75, 0, -1.7) : new THREE.Vector3(.85, 0, -1.35));
    if (cfg.table) cfg.table(API, v, want);
    // моя рука — порядок і стан з 2D-руки
    const els = [...document.querySelectorAll('#hand .card[data-id]')], n = els.length;
    const handEl = $('#hand') || document.createElement('div'), active = handEl.classList.contains('active'), covered = document.body.classList.contains('hand-covered');
    const hc = center(handEl), maxW = s.portrait ? s.RX * 1.45 : s.RX * 1.3;
    // багато карт — рівний ряд внахлест: від кожної видно ліву смужку з номіналом і мастю (як у 2D); не влазить — карти менші
    // на телефоні багато карт — два ряди (задній — перша половина), щоб смужки не були вузькими
    const STRIP = .36, rows = s.portrait && n > 9 ? 2 : 1, perRow = Math.ceil(n / rows);
    let mk = s.portrait ? 1.5 : 1.35;
    if (perRow > 1 && CW * mk * (1 + STRIP * (perRow - 1)) > maxW) mk = Math.max(.75, maxW / (CW * (1 + STRIP * (perRow - 1))));
    const zEdge = s.RZ * (s.portrait ? .66 : .62);
    const z0 = Math.min(zEdge, hc ? ground(hc.x, hc.y).z : zEdge);
    // завжди віялом внахлест: від кожної карти видно ліву частину з номіналом і мастю
    const step = CW * mk * STRIP, dense = true, fanA = Math.min(.5, perRow * .045);
    s.handDense = dense;
    const tilt = .55;
    els.forEach((el, k) => {
      const id = el.dataset.id, c = (cfg.hand ? cfg.hand(v) : v.hand).find(h => h.id === id);
      if (!c) return;
      const row = rows > 1 && k >= perRow ? 1 : 0, kr = row ? k - perRow : k, nr = rows > 1 ? (row ? n - perRow : perRow) : n;
      const zr = rows > 1 ? (row ? 0 : -CH * mk * .5) : 0;
      const t = nr > 1 ? kr / (nr - 1) - .5 : 0, cl = el.classList, hv = s.hover === id;
      const st = cfg.state ? cfg.state(el) : { sel: cl.contains('sel'), ok: cl.contains('ok'), glow: cl.contains('sel') ? 'sel' : cl.contains('combo') ? 'combo' : 'none' };
      const sel = !!st.sel, ok = !!st.ok, combo = !sel && st.glow && st.glow !== 'none';
      const lift = sel ? .24 : hv && ok ? .16 : combo ? .12 : active && ok ? .07 : hv ? .05 : 0;   // вибрана — вище, але не під статус
      // віяло в площині руки: краї трохи нижче (дуга), кожна наступна — на волосинку ближче до мене (лежить зверху)
      const up = new THREE.Vector3(0, Math.sin(tilt), -Math.cos(tilt)), nrm = new THREE.Vector3(0, Math.cos(tilt), Math.sin(tilt));
      const pos = new THREE.Vector3((kr - (nr - 1) / 2) * step, .05 + Math.sin(tilt) * CH * mk / 2, z0 + zr)
        .addScaledVector(up, -t * t * fanA * CH * mk * .9 + lift * 1.1).addScaledVector(nrm, kr * .012 + (row ? .03 : 0));
      // краї віяла нахилені — їхні нижні кути могли б піти під сукно: піднімаємо карту, щоб найнижчий кут був над столом
      { const e = new THREE.Euler(tilt, -t * fanA, 0), q = new THREE.Quaternion().setFromEuler(e); let lo = Infinity;
        for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) lo = Math.min(lo, new THREE.Vector3(cx * CW / 2, 0, cz * CH / 2).multiplyScalar(mk).applyQuaternion(q).y);
        if (pos.y + lo < .04) pos.y = .04 - lo; }
      want.set(id, { c, pos, rot: { x: tilt, y: -t * fanA, z: covered ? Math.PI : 0 }, sc: mk, kind: 'mine', el, back: rows > 1 && !row, ord: k,
        dim: (active || st.dim) && !ok, glow: st.glow || 'none' });
    });
    // 2D-статус і таймер — над моєю рукою (піднята вибрана карта їх не закриває)
    const topY = screenOf(new THREE.Vector3(0, .05 + Math.sin(tilt) * CH * mk, z0 - (rows > 1 ? CH * mk * .5 : 0) - Math.cos(tilt) * CH * mk / 2 - .3)).y;
    const ar = $(cfg.arena || '#arena').getBoundingClientRect();
    if ($('#center') && n) $('#center').style.paddingBottom = Math.max(4, ar.bottom - topY + 4) + 'px';
    // суперники — віяло сорочок у бік їхньої таблички
    // кути — у бік табличок; якщо віяла стали б надто тісно — розставляємо рівномірно по колу (у тому ж порядку)
    s.fanGeo = new Map();
    if (cfg.fans === false) return want;
    const seats = [], N = v.players.length, me = v.seat >= 0 ? v.seat : 0;
    s.seatsMoved = !s.portrait;   // ПК: таблички сидять біля своїх карт; телефон — як у 2D
    if (s.seatsMoved) for (let k = 1; k <= N; k++) { const i = (me + k) % N; if (i !== v.seat) seats.push({ i, p: v.players[i], a: 0 }); }
    else v.players.forEach((p, i) => { if (i === v.seat) return; let a = seatAngle(i); if (a == null) return; a = ((a - Math.PI / 2) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI); seats.push({ i, p, a }); });
    if (!s.seatsMoved) seats.sort((x, y) => x.a - y.a);
    const M = seats.length, FREE = .75, gap0 = (2 * Math.PI - 2 * FREE) / Math.max(1, M);
    if (s.seatsMoved || seats.some((x, k) => k && x.a - seats[k - 1].a < gap0 * .8)) seats.forEach((x, k) => { x.a = FREE + gap0 * (k + .5); });
    seats.forEach((x, k) => {
      const prev = k ? x.a - seats[k - 1].a : 2 * x.a, next = k < M - 1 ? seats[k + 1].a - x.a : 2 * (2 * Math.PI - x.a);
      x.room = Math.min(prev, next, Math.PI);   // кутовий простір до сусідів
    });
    s.seatA = new Map(seats.map(x => [x.i, x.a + Math.PI / 2]));
    const R0 = .76;
    seats.forEach(({ i, p, a: a0, room }) => {
      const a = a0 + Math.PI / 2;
      const r = Math.hypot(Math.cos(a) * s.RX, Math.sin(a) * s.RZ) * R0, arcLen = room * r;   // скільки місця по дузі
      const sc = Math.max(.5, Math.min(.8, arcLen * .42 / CW));
      const cnt = Math.min(p.count || 0, arcLen < 1.6 ? 5 : arcLen < 2.6 ? 7 : 14);
      const width = Math.max(0, Math.min(2.2, cnt * .2 * sc / .8, arcLen * .7 - CW * sc));
      const tan = new THREE.Vector3(-Math.sin(a) * s.RX, 0, Math.cos(a) * s.RZ).normalize();
      s.fanGeo.set(i, { pos: oval(a, R0), a, w: width + CW * sc * 1.5, d: CH * sc * 1.45 });
      for (let k = 0; k < cnt; k++) {
        const t = cnt > 1 ? k / (cnt - 1) - .5 : 0;
        const pos = oval(a, R0).addScaledVector(tan, t * width).setY(.02 + k * .004);
        want.set(`o${i}:${k}`, { c: null, pos, rot: { x: 0, y: Math.PI / 2 - a + t * .3, z: Math.PI }, sc, kind: 'opp', seat: i });
      }
    });
    return want;
  }

  function sync(v) {
    wake();
    const s = S, { THREE } = s, want = layout(v);
    const rk = cfg.round ? cfg.round(v) : v.round;
    const fresh = (v.feed || []).filter(e => !s.seen.has(rk + ':' + e.seq));
    (v.feed || []).forEach(e => s.seen.add(rk + ':' + e.seq));
    if (s.seen.size > 3000) s.seen.clear();
    const playedBy = cfg.plays ? cfg.plays(v, fresh) : new Map();
    const deckTop = () => s.DECK.clone().setY((s.deck ? s.deck.geometry.parameters.height : 0) + .01);
    const first = s.cards.size === 0, now = performance.now();
    // зіграна карта спершу лягає в скид — лише потім беруть (7, 8, король пік…)
    let pileEnd = 0;
    want.forEach((w, id) => { if (w.kind === 'pile' && !s.cards.has(id)) pileEnd = Math.max(pileEnd, ((playedBy.get(id) || { k: 0 }).k) * 260 + 700); });
    if (!first && pileEnd) s.pileBusy = now + (window.Anim ? Anim.k(pileEnd) : pileEnd);
    const drawWait = Math.max(0, (s.pileBusy || 0) - now);
    let deal = 0;
    want.forEach((w, id) => {
      let rec = s.cards.get(id);
      if (!rec) {
        let at, delay = 0;
        if (first) at = w;   // перше відкриття — все одразу на місцях
        else if (w.from) at = w.from;   // гра сама каже, звідки летить (Дурень: козир з-під прикупу…)
        else if (w.kind === 'pile') {
          const pb = playedBy.get(id), a = pb && pb.seat !== v.seat ? fanAngle(pb.seat) : null;
          at = a != null ? { pos: oval(a, .76).setY(.3), rot: { x: 0, y: 0, z: Math.PI }, sc: .8 } : { pos: w.pos.clone().setY(.8), rot: w.rot, sc: w.sc };
          delay = pb ? pb.k * 260 : 0;
        } else { at = { pos: deckTop(), rot: { x: 0, y: .06, z: Math.PI }, sc: 1.15 }; delay = drawWait + (deal++) * 110; }
        if (w.delay != null) delay = w.delay;
        rec = makeCard(s, id, w.c, at);
        if (!first) {
          // у мою руку — окремий політ: злітає з колоди до мене, перевертається в повітрі й м'яко сідає на місце
          if (w.kind === 'mine') { delay = drawWait + (deal - 1) * 170; moveTo(rec, w, 820, 0, delay); if (rec.tw) rec.tw.style = 'draw'; return; }
          moveTo(rec, w, w.kind === 'pile' ? 640 : 560, w.kind === 'pile' ? .9 : .5, delay); return;
        }
      }
      if (w.c) rec.c = w.c;
      if (w.c && rec.faceMat.map === s.backTex) { rec.faceMat.map = s.faceTex(w.c); rec.faceMat.needsUpdate = true; }
      rec.faceMat.color.copy(w.dim ? s.DIM : s.BASE);
      const gc = s.GLOW[w.glow];
      rec.halo.visible = !!gc; if (gc) rec.halo.material.color.setHex(gc);
      rec.halo.material.opacity = w.kind === 'mine' ? .55 : 1;   // у руці світіння м’якше — не засвічує сусідні карти
      const wasMine = rec.kind === 'mine';
      // карта зі столу йде мені в руку (Дурень: беру) — тим самим гарним польотом, що й з колоди, по черзі
      if (!first && w.kind === 'mine' && !wasMine && rec.kind !== 'gone') {
        rec.kind = w.kind; rec.el = w.el; rec.clickEl = null; rec.backRow = !!w.back; handOrder(rec, w.ord);
        rec.halo.visible = false; rec.faceMat.color.copy(w.dim ? s.DIM : s.BASE);
        moveTo(rec, w, 820, 0, drawWait + (deal++) * 120); if (rec.tw) rec.tw.style = 'draw';
        return;
      }
      rec.kind = w.kind; rec.el = w.el; rec.clickEl = w.click || null; rec.backRow = !!w.back;
      handOrder(rec, w.kind === 'mine' ? w.ord : -1);
      moveTo(rec, w, w.kind === 'pile' ? 640 : 280, w.kind === 'pile' && wasMine ? .9 : 0, w.kind === 'pile' ? (playedBy.get(id) || { k: 0 }).k * 260 : 0);
    });
    // карта зникла зі столу: гра може сказати, куди її відлетіти (Дурень: у бито / тому, хто взяв), а вже тоді прибрати
    s.cards.forEach((rec, id) => {
      if (want.has(id)) { rec.leaving = false; return; }
      if (rec.leaving) return;
      const to = !first && cfg.exit ? cfg.exit(API, v, id, rec, fresh) : null;
      if (to) {
        rec.leaving = true; rec.kind = 'gone'; rec.clickEl = null; rec.halo.visible = false; handOrder(rec, -1);
        const ms = to.ms || 620, dl = to.delay || 0, K = window.Anim ? Anim.k(1) : 1;
        moveTo(rec, to, ms, to.arc == null ? .5 : to.arc, dl);
        setTimeout(() => { if (rec.leaving) { s.scene.remove(rec.obj); s.cards.delete(id); } }, (ms + dl) * K + 60);
        return;
      }
      s.scene.remove(rec.obj); s.cards.delete(id);
    });
    // хто зараз ходить — під його віялом золоте світіння
    if (!s.turnGlow) {
      s.turnGlow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: s.glowTex, color: 0xf2c14e, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      s.turnGlow.rotation.order = 'YXZ'; s.scene.add(s.turnGlow);
    }
    const over = cfg.over ? cfg.over(v) : false, fg = !over && s.fanGeo.get(cfg.turn ? cfg.turn(v) : v.turn);
    s.turnGlow.visible = !!fg;
    if (fg) { s.turnGlow.position.copy(fg.pos).setY(.008); s.turnGlow.rotation.set(-Math.PI / 2, Math.PI / 2 - fg.a, 0); s.turnGlow.scale.set(fg.w, fg.d, 1); }
    placeSeats();
    // колода — брусок, висота за кількістю
    const DC = cfg.deckCount ? cfg.deckCount(v) : 0;
    if (s.deckN !== DC) {
      s.deckN = DC;
      if (s.deck) s.scene.remove(s.deck);
      s.deck = null;
      if (DC) {
        const h = Math.max(.01, Math.min(.35, DC * .006)), side = new THREE.MeshStandardMaterial({ color: 0xece8de, roughness: .8 });
        s.deck = new THREE.Mesh(new THREE.BoxGeometry(CW * 1.15, h, CH * 1.15), [side, side, new THREE.MeshStandardMaterial({ map: s.backTex, color: 0xd8d5ce, roughness: .65 }), side, side, side]);
        s.deck.castShadow = s.deck.receiveShadow = true; s.deck.rotation.y = .06;
        s.scene.add(s.deck);
      }
    }
    if (s.deck) s.deck.position.copy(s.DECK).setY(s.deck.geometry.parameters.height / 2);
    if (s.deck) s.deck.material[2].emissive = new THREE.Color(cfg.canDraw && cfg.canDraw(v) ? 0x3a2c06 : 0);
    if (cfg.extra) cfg.extra(API, v);
  }

  // ---------- HTML поверх: очки під моїми картами, лічильник колоди ----------
  // ПК: 2D-таблички суперників — біля їхніх карт на столі (за бортиком)
  function placeSeats() {
    const s = S;
    document.querySelectorAll('#arena .opp[data-seat]').forEach(el => {
      const a = s.seatsMoved && s.seatA && s.seatA.get(+el.dataset.seat);
      if (a == null || a === false) { el.style.position = el.style.left = el.style.top = el.style.transform = el.style.zIndex = ''; return; }
      const p = screenOf(oval(a, 1.16)), r = s.rect, hw = el.offsetWidth / 2 + 4, hh = el.offsetHeight / 2 + 4;
      Object.assign(el.style, { position: 'fixed', zIndex: 3, transform: 'translate(-50%, -50%)',
        left: Math.max(r.left + hw, Math.min(r.left + r.width - hw, p.x)) + 'px', top: Math.max(r.top + hh, Math.min(r.top + r.height - hh, p.y)) + 'px' });
    });
  }
  function placeLabels() {
    const s = S, { THREE } = s, ids = new Set();
    const covered = document.body.classList.contains('hand-covered');
    s.cards.forEach((rec, id) => {
      if (rec.kind !== 'mine' || !rec.el) return;
      const tag = rec.el.querySelector(cfg.tag || '.pts-tag');
      if (!tag || covered || (rec.tw && rec.tw.style === 'draw')) return;   // очки з'являються, коли карта вже сіла в руку
      ids.add(id);
      let el = s.pts.get(id);
      if (!el) { el = document.createElement('div'); s.over.append(el); s.pts.set(id, el); }
      el.className = 'b3-pts ' + tag.className.replace('pts-tag', '').replace('ord', 'b3-ord') + (s.pts.size > 10 ? ' tight' : '');
      el.textContent = tag.textContent;
      // задній ряд (телефон) — очки над картою, щоб не лізли на передній ряд
      const p = screenOf(rec.obj.localToWorld(new THREE.Vector3(s.handDense ? -CW / 2 + .1 : 0, 0, rec.backRow ? -CH / 2 - .17 : CH / 2 + .03)));
      el.style.left = p.x + 'px'; el.style.top = p.y + 'px';
    });
    s.pts.forEach((el, id) => { if (!ids.has(id)) { el.remove(); s.pts.delete(id); } });
    let dn = s.over.querySelector('.b3-deck');
    if (!dn) { dn = document.createElement('div'); dn.className = 'b3-deck'; s.over.append(dn); }
    const p = screenOf(s.DECK.clone().add(new THREE.Vector3(0, 0, CH * .75)));
    dn.textContent = cfg.deckLabel ? cfg.deckLabel() : ''; dn.style.display = s.deck && dn.textContent ? '' : 'none'; dn.style.left = p.x + 'px'; dn.style.top = p.y + 'px';
  }

  // ---------- миша / дотик: мої карти й колода ----------
  function bindPointer(s) {
    const { THREE } = s, ray = new THREE.Raycaster(), m = new THREE.Vector2();
    const pick = e => {
      const r = s.rect; if (!r) return null;
      m.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(m, s.camera);
      const objs = []; s.cards.forEach(rec => { if (rec.kind === 'mine') objs.push(rec.face, rec.back); });
      // рука малюється за номером карти, а не за глибиною — тож беремо ту з влучень, що намальована зверху (більший номер)
      let best = null, bo = -1;
      ray.intersectObjects(objs, false).forEach(h => { const rec = s.cards.get(h.object.userData.id), o = rec ? rec.ord : -1; if (o > bo) { bo = o; best = h; } });
      if (best) return { id: best.object.userData.id };
      // карти на столі, по яких можна клацнути (Дурень: побити цю карту)
      const tb = []; s.cards.forEach(rec => { if (rec.clickEl) tb.push(rec.face, rec.back); });
      const th = tb.length && ray.intersectObjects(tb, false)[0];
      if (th) return { table: s.cards.get(th.object.userData.id).clickEl };
      if (s.deck && ray.intersectObject(s.deck, false).length) return { deck: true };
      return null;
    };
    s.canvas.addEventListener('pointermove', e => {
      wake(300);
      const p = e.pointerType === 'mouse' ? pick(e) : null, id = p && p.id || null;
      s.canvas.style.cursor = p && (p.id || p.table || (p.deck && lastV && cfg.canDraw && cfg.canDraw(lastV))) ? 'pointer' : '';
      if (id !== s.hover) { s.hover = id; if (lastV) sync(lastV); }
    });
    s.canvas.addEventListener('pointerleave', () => { if (s.hover) { s.hover = null; if (lastV) sync(lastV); } });
    s.canvas.addEventListener('click', e => {
      const p = pick(e); if (!p) return;
      e.b3hit = true;   // гра знає: клік влучив у карту 3D (не «повз», вибір не знімати)
      if (p.table) { p.table.click(); return; }
      if (p.deck) { if (cfg.deckClick) cfg.deckClick(); return; }
      const el = document.querySelector(`#hand .card[data-id="${CSS.escape(p.id)}"]`);
      if (el) el.click();   // те саме, що клік по 2D-карті (і «сховані» відкриває теж)
    });
    s.canvas.addEventListener('dblclick', e => {
      const p = pick(e); if (!p || !p.id) return;
      const el = document.querySelector(`#hand .card[data-id="${CSS.escape(p.id)}"]`);
      if (el && el.ondblclick) el.ondblclick(e);
    });
  }

  // економія: повна частота кадрів лише коли щось рухається (політ карт, наведення, щойно змінився стіл);
  // у спокої — 15 кадрів/с, лише щоб бігли комети напрямку
  const IDLE_FPS = 15;
  function wake(ms) { if (S) S.busyUntil = Math.max(S.busyUntil || 0, performance.now() + (ms || 800)); }
  function busy(now) {
    if (now < (S.busyUntil || 0)) return true;
    for (const r of S.cards.values()) if (r.tw) return true;
    return false;
  }
  function frame() {
    if (!S) return;
    if (!SHOT) requestAnimationFrame(frame);
    const vis = on && $('#game') && !$('#game').classList.contains('hidden');
    S.canvas.style.display = S.over.style.display = vis ? '' : 'none';
    if (!vis) return;
    const t = performance.now();
    if (!SHOT && !busy(t) && t - (S.lastDraw || 0) < 1000 / IDLE_FPS - 2 && document.body.classList.contains('hand-covered') === S.coveredWas) return;
    S.lastDraw = t; S.draws = (S.draws || 0) + 1;
    // «сховати карти» (cover.js) лише міняє клас body — перекладаємо мою руку сорочкою догори / назад
    const cov = document.body.classList.contains('hand-covered');
    if (cov !== S.coveredWas) { S.coveredWas = cov; if (lastV) sync(lastV); }
    // помилка в одній анімації не повинна зупинити малювання всього столу
    try { stepTweens(performance.now()); stepDirRing(performance.now()); } catch (e) { if (!S.errLogged) { S.errLogged = 1; console.error('[3D]', e); } }
    S.renderer.render(S.scene, S.camera);
    placeLabels();
  }

  function render(v) {
    lastV = v;
    document.body.classList.toggle('b3d', on);
    if (!on) return;
    if (!S) {
      if (!loading) loading = import(THREE_URL).then(THREE => { build(THREE); if (on && lastV) render(lastV); }).catch(e => { console.error('[3D]', e); loading = null; });
      return;
    }
    resize();
    sync(v);
  }

  const API = { get S() { return S; }, CW, CH, hash, ground, screenOf, oval, center, fanAngle, makeCard: (id, c, at) => makeCard(S, id, c, at), moveTo };
  const ctl = {
    get on() { return on; },
    set(v) { on = !!v; if (!on && $('#center')) $('#center').style.paddingBottom = ''; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) { /* */ } document.body.classList.toggle('b3d', on); if (lastV) render(lastV); },
    toggle() { this.set(!on); },
    get hq() { return hq; },
    setHQ(v) { hq = !!v; try { localStorage.setItem(HQKEY, hq ? '1' : '0'); } catch (e) { /* */ } if (S) applyQuality(S); if (lastV) render(lastV); },
    render,
    _s: () => S, _api: API,   // тести
  };
  document.body.classList.toggle('b3d', on);
  document.body.classList.toggle('b3d-hq', hq);
  return ctl;
  };
})();
