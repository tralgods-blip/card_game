/* Мафія у 3D — атмосферний нуар-зал: круглий стіл, лампа над ним, тіні; замінює CSS .wall/.lamp/.table.
 * Решта (гравці, центр, газета, чат, роль, голоси) — 2D поверх. Ніч: холодне синє світло; день: тепла лампа. */
(function () {
  'use strict';
  const KEY = 'mf.3d';
  const THREE_URL = 'https://unpkg.com/three@0.170.0/build/three.module.js';
  const $ = s => document.querySelector(s);
  const SHOT = /[?&]shot3d/.test(location.search);

  let on = false, loading = false, lastV = null, S = null;
  try { on = !!+localStorage.getItem(KEY); } catch (e) {}
  if (on) document.body.classList.add('mf3d-on');

  window.Mafia3D = {
    render(v) {
      lastV = v;
      if (!on) return;
      if (!S && !loading) loadThree();
      if (S) draw(v);
    },
    reset() {
      lastV = null;
    },
    toggle() {
      on = !on;
      try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) {}
      document.body.classList.toggle('mf3d-on', on);
      updateBtn();
      if (on) {
        if (!S && !loading) loadThree();
        if (S) {
          S.canvas.style.display = 'block';
          if (lastV) draw(lastV);
        }
      } else {
        if (S) S.canvas.style.display = 'none';
      }
    },
  };

  function updateBtn() {
    const b = $('#btn-3d'); if (!b) return;
    b.textContent = on ? '2D' : '3D';
    b.classList.toggle('on', on);
  }

  function loadThree() {
    loading = true;
    import(THREE_URL).then(THREE => {
      buildScene(THREE);
      loading = false;
      if (on && lastV) draw(lastV);
      updateBtn();
    }).catch(() => {
      loading = false; on = false;
      document.body.classList.remove('mf3d-on');
      updateBtn();
    });
  }

  function buildScene(THREE) {
    const room = $('#room');
    const canvas = document.createElement('canvas');
    canvas.id = 'mf3d';
    canvas.style.cssText = 'position:absolute;top:0;left:0;z-index:0;pointer-events:none;display:' + (on ? 'block' : 'none') + ';';
    room.prepend(canvas);

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: SHOT });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;

    const scene = new THREE.Scene();
    // ширший FOV та горизонтальніша камера дають відчуття глибини
    const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 50);

    // --- Освітлення ---
    const hemi = new THREE.HemisphereLight(0x2a3550, 0x0a0608, 0.4);
    scene.add(hemi);

    // Лампа опущена до y=2.5 — видна в кадрі при горизонтальній камері
    const lamp = new THREE.SpotLight(0xffe8b0, 30, 12, Math.PI / 4, 0.4, 1.4);
    lamp.position.set(0, 2.5, 0);
    lamp.target.position.set(0, 0, 0);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(1024, 1024);
    lamp.shadow.bias = -0.0004;
    lamp.shadow.radius = 5;
    scene.add(lamp, lamp.target);

    const rim = new THREE.DirectionalLight(0x3060b0, 0.25);
    rim.position.set(-5, 4, -4);
    scene.add(rim);

    // Лампочка всередині абажура — видиме мерехтіння
    const bulb = new THREE.PointLight(0xffe8b0, 1.5, 1.2);
    bulb.position.set(0, 2.6, 0);
    scene.add(bulb);
    const bulbMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffdd })
    );
    bulbMesh.position.set(0, 2.6, 0);
    scene.add(bulbMesh);

    // --- Стіл ---
    const TR = 2.7, TH = 0.09;
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x1a0d04, roughness: 0.9 });
    const topMat = new THREE.MeshStandardMaterial({ map: makeTopTex(THREE), roughness: 0.9 });
    const tableGeo = new THREE.CylinderGeometry(TR, TR * 0.97, TH, 56);
    const table = new THREE.Mesh(tableGeo, [woodMat, woodMat, topMat]);
    table.position.y = -TH / 2;
    table.receiveShadow = true;
    scene.add(table);

    // Золотий кант
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(TR * 0.978, 0.013, 8, 56),
      new THREE.MeshStandardMaterial({ color: 0x8a6a20, metalness: 0.8, roughness: 0.4 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0;
    scene.add(ring);

    // Ніжка стола
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 0.9, 12), woodMat);
    ped.position.y = -TH - 0.45;
    ped.castShadow = true;
    scene.add(ped);

    // Підлога
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 20),
      new THREE.MeshStandardMaterial({ color: 0x0d0a08, roughness: 1.0 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -TH - 0.9;
    floor.receiveShadow = true;
    scene.add(floor);

    // Стіни й стеля — формують "кімнату"
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x0c0906, roughness: 1.0 });
    const wallBack = new THREE.Mesh(new THREE.PlaneGeometry(16, 11), wallMat);
    wallBack.position.set(0, 4, -6);
    scene.add(wallBack);
    const wallL = new THREE.Mesh(new THREE.PlaneGeometry(14, 11), wallMat);
    wallL.position.set(-7, 4, 0); wallL.rotation.y = Math.PI / 2;
    scene.add(wallL);
    const wallR = new THREE.Mesh(new THREE.PlaneGeometry(14, 11), wallMat);
    wallR.position.set(7, 4, 0); wallR.rotation.y = -Math.PI / 2;
    scene.add(wallR);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(16, 14), wallMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = 7.5;
    scene.add(ceil);

    // --- Лампа (абажур + шнур від стелі) ---
    const shadeMat = new THREE.MeshStandardMaterial({ color: 0x2a1a08, side: THREE.DoubleSide, roughness: 0.8 });
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.52, 0.38, 20, 1, true), shadeMat);
    shade.position.set(0, 2.5, 0);
    shade.rotation.x = Math.PI;
    scene.add(shade);

    const cord = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 5.0, 4),
      new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 1.0 })
    );
    cord.position.y = 2.5 + 5.0 / 2;   // від абажура до стелі
    scene.add(cord);

    // Промінь світла (прозорий конус) — відчуття об'єму
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffe8b0, transparent: true, opacity: 0.028,
      side: THREE.FrontSide, depthWrite: false,
    });
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 2.3, 2.5, 20, 1, true),
      beamMat
    );
    beam.position.y = 1.25;
    scene.add(beam);

    S = { THREE, canvas, renderer, scene, camera, hemi, lamp, rim, bulb, beam, nightMode: null, W: 0, H: 0 };

    posCamera();
    addEventListener('resize', () => { if (on && lastV) { fitCanvas(); } });
    if (SHOT) {
      setInterval(() => { fitCanvas(); renderer.render(scene, camera); }, 33);
    } else {
      requestAnimationFrame(function frame() {
        requestAnimationFrame(frame);
        if (!on || !S) return;
        fitCanvas();
        S.renderer.render(S.scene, S.camera);
      });
    }
  }

  function fitCanvas() {
    if (!S) return;
    const room = $('#room'); if (!room) return;
    const r = room.getBoundingClientRect();
    const w = Math.round(r.width), h = Math.round(r.height);
    if (S.W === w && S.H === h) return;
    S.W = w; S.H = h;
    S.renderer.setSize(w, h, false);
    S.canvas.style.width = w + 'px';
    S.canvas.style.height = h + 'px';
    posCamera();
  }

  function posCamera() {
    if (!S) return;
    const room = $('#room'); if (!room) return;
    const r = room.getBoundingClientRect();
    // ang ближче до π/2 = горизонтальна камера; 0.9 ≈ 52° від вертикалі (38° вище горизонту)
    const por = r.height > r.width * 1.1;
    const dist = por ? 8.0 : 7.0;
    const ang  = por ? 0.75 : 0.9;
    S.camera.position.set(0, dist * Math.cos(ang), dist * Math.sin(ang));
    S.camera.lookAt(0, 1.5, 0);  // дивимось на точку між столом і лампою
    S.camera.aspect = r.width / (r.height || 1);
    S.camera.updateProjectionMatrix();
  }

  function draw(v) {
    if (!S) return;
    fitCanvas();
    updateLighting(v);
  }

  function updateLighting(v) {
    if (!S) return;
    const night = v.phase === 'night';
    if (S.nightMode === night) return;
    S.nightMode = night;
    if (night) {
      S.hemi.color.set(0x08142a); S.hemi.groundColor.set(0x030205); S.hemi.intensity = 0.2;
      S.lamp.color.set(0x9aaedd); S.lamp.intensity = 10;
      S.rim.color.set(0x1a3060); S.rim.intensity = 0.3;
      S.bulb.color.set(0x9aaedd); S.bulb.intensity = 0.8;
      S.beam.material.color.set(0x9aaedd);
      S.renderer.setClearColor(0x070a12, 1.0);
    } else {
      S.hemi.color.set(0x2a3550); S.hemi.groundColor.set(0x120805); S.hemi.intensity = 0.4;
      S.lamp.color.set(0xffe8b0); S.lamp.intensity = 30;
      S.rim.color.set(0x3060b0); S.rim.intensity = 0.25;
      S.bulb.color.set(0xffe8b0); S.bulb.intensity = 1.5;
      S.beam.material.color.set(0xffe8b0);
      S.renderer.setClearColor(0x07080b, 1.0);
    }
  }

  function makeTopTex(THREE) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(128, 128, 20, 128, 128, 140);
    g.addColorStop(0, '#1e0e06'); g.addColorStop(0.7, '#160a04'); g.addColorStop(1, '#0d0603');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 32; i++) {
      const y = i * 9 + Math.random() * 5;
      ctx.strokeStyle = `rgba(255,120,40,${0.03 + Math.random() * 0.05})`;
      ctx.lineWidth = 0.5 + Math.random() * 1.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(Math.random() * 256, y + Math.random() * 30 - 15, Math.random() * 256, y + Math.random() * 30 - 15, 256, y + Math.random() * 20 - 10);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(217,178,106,0.14)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(128, 128, 118, 0, Math.PI * 2); ctx.stroke();
    return new THREE.CanvasTexture(c);
  }

  updateBtn();
})();
