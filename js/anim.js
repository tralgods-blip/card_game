/* Спільні анімації для всіх ігор.
 * Anim.watchHand(root, sel, key) — карти в руці не стрибають: коли їх стає більше/менше, решта плавно розсувається (FLIP).
 *   root — елемент, який гра перемальовує; sel — карти в ньому; key — атрибут dataset з id карти.
 * Anim.bump(sel) — «мій хід»: карти в руці коротко підстрибують хвилею.
 * Anim.shake(el) — струс (постріл у Брехуні).
 * Anim.setFast(v) — за столом самі боти: усі анімації (el.animate, CSS-анімації, 3D) утричі швидші; Anim.k(ms) — затримка з урахуванням цього. */
(function (root) {
  'use strict';
  const reduce = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function watchHand(rootEl, sel, key) {
    if (!rootEl || !window.MutationObserver) return;
    let last = new Map(), base = null;
    const snap = () => {
      const r = rootEl.getBoundingClientRect(), m = new Map();
      rootEl.querySelectorAll(sel).forEach(el => { const id = el.dataset[key]; if (id) { const q = el.getBoundingClientRect(); m.set(id, { x: q.left - r.left + rootEl.scrollLeft, y: q.top - r.top }); } });
      return { m, w: r.width };
    };
    const s0 = snap(); last = s0.m; base = s0.w;
    new MutationObserver(() => {
      const now = snap();
      if (!reduce() && Math.abs(now.w - base) < 2) {
        const r = rootEl.getBoundingClientRect();
        rootEl.querySelectorAll(sel).forEach(el => {
          const id = el.dataset[key], was = id && last.get(id);
          if (!was || !el.animate) return;
          const q = el.getBoundingClientRect(), dx = was.x - (q.left - r.left + rootEl.scrollLeft), dy = was.y - (q.top - r.top);
          if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
          el.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], { duration: 320, easing: 'cubic-bezier(.25,.8,.3,1)' });
        });
      }
      last = now.m; base = now.w;
    }).observe(rootEl, { childList: true, subtree: true });
    addEventListener('resize', () => { const s = snap(); last = s.m; base = s.w; });
  }
  function bump(sel) {
    if (reduce()) return;
    document.querySelectorAll(sel).forEach((el, i) => {
      if (!el.animate || !el.offsetParent) return;
      el.animate([{ translate: '0 0' }, { translate: '0 -14px' }, { translate: '0 0' }, { translate: '0 -4px' }, { translate: '0 0' }],
        { duration: 620, delay: i * 45, easing: 'ease-out' });
    });
  }
  function shake(el, ms = 450, px = 9) {
    if (!el || !el.animate || reduce()) return;
    const k = [];
    for (let i = 0; i < 8; i++) k.push({ translate: `${(Math.random() - .5) * 2 * px * (1 - i / 8)}px ${(Math.random() - .5) * 2 * px * (1 - i / 8)}px` });
    k.push({ translate: '0 0' });
    el.animate(k, { duration: ms, easing: 'linear' });
  }
  // ---------- швидкий режим (самі боти) ----------
  let FAST = 1;
  const origAnimate = Element.prototype.animate;
  Element.prototype.animate = function (kf, opt) {
    if (FAST !== 1 && opt != null) {
      if (typeof opt === 'number') opt = opt / FAST;
      else { opt = Object.assign({}, opt); if (typeof opt.duration === 'number') opt.duration /= FAST; if (typeof opt.delay === 'number') opt.delay /= FAST; }
    }
    return origAnimate.call(this, kf, opt);
  };
  let fastLoop = 0;
  function setFast(on) {
    const f = on ? 3 : 1;
    if (f === FAST) return;
    FAST = f;
    document.documentElement.classList.toggle('fast-bots', on);
    clearInterval(fastLoop);
    // CSS-анімації й переходи — пришвидшуємо через playbackRate
    const apply = () => { try { document.getAnimations().forEach(a => { if (a.constructor.name !== 'Animation' || a.playbackRate !== 1) a.playbackRate = FAST; }); } catch (e) { /* */ } };
    apply();
    if (on) fastLoop = setInterval(apply, 150);
  }
  const k = ms => ms / FAST;

  root.Anim = { setFast, k, get fast() { return FAST !== 1; }, watchHand, bump, shake };
})(window);
