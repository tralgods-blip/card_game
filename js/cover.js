/* «Сховати карти» — щоб сусіди не підглядали, коли граєте поруч. Свої карти перевертаються сорочкою догори:
 * кнопка 🙈 біля руки (або клік по картах, якщо в грі вони не клікабельні — Холдем); клік по закритих картах — відкриває.
 * Поки закрито, ховаються й підказки, що видають руку (очки, назва комбінації).
 * Cover.init({ cards, tap, leak, anchor }) — cards: селектор моїх карт; tap: клік по відкритих картах теж закриває; leak: що ще ховати;
 * anchor: біля чого ставити кнопку (типово — ліворуч від карт). */
(function () {
  'use strict';
  const KEY = 'cards.covered';
  let cfg = null, btn = null, on = false;
  try { on = sessionStorage.getItem(KEY) === '1'; } catch (e) { /* */ }

  function set(v) {
    on = !!v;
    document.body.classList.toggle('hand-covered', on);
    try { sessionStorage.setItem(KEY, on ? '1' : '0'); } catch (e) { /* */ }
    if (btn) { btn.innerHTML = on ? '👁' : '🙈'; btn.title = on ? 'Показати мої карти' : 'Сховати мої карти (сорочкою догори)'; btn.classList.toggle('on', on); }
    place();
  }
  const myCards = () => [...document.querySelectorAll(cfg.cards)].filter(el => el.offsetParent);
  // кнопка — ліворуч від руки, по центру висоти; ховається, коли карт нема
  function place() {
    if (!btn) return;
    const cs = myCards();
    if (!cs.length) { btn.classList.add('hidden'); return; }
    // anchor — нерухомий елемент поруч (у Холдемі — табличка з моїм ім'ям: карти там літають анімацією роздачі)
    const an = cfg.anchor && [...document.querySelectorAll(cfg.anchor)].find(e => e.offsetParent && getComputedStyle(e).visibility !== 'hidden');
    let l = Infinity, t = Infinity, b = -Infinity;
    (an && an.offsetParent ? [an] : cs).forEach(el => { const r = el.getBoundingClientRect(); l = Math.min(l, r.left); t = Math.min(t, r.top); b = Math.max(b, r.bottom); });
    btn.classList.remove('hidden');
    const w = btn.offsetWidth || 34;
    btn.style.left = Math.max(4, l - w - 8) + 'px';
    btn.style.top = ((t + b) / 2 - w / 2) + 'px';
  }

  window.Cover = {
    place() { place(); },
    set(v) { set(v); },   // 3D-стіл рухає мою табличку сам — кличе це після розкладки
    init(c) {
      cfg = c;
      if (c.leak) {
        const st = document.createElement('style');
        st.textContent = `body.hand-covered :is(${c.leak}) { visibility: hidden !important; }`;
        document.head.append(st);
      }
      btn = document.createElement('button');
      btn.id = 'cover-btn'; btn.type = 'button'; btn.className = 'hidden';
      btn.onclick = e => { e.stopPropagation(); set(!on); };
      document.body.append(btn);
      // клік по закритій карті — відкрити (і не ходити нею); у Холдемі клік по відкритій — закрити
      document.addEventListener('click', e => {
        const card = e.target.closest && e.target.closest(cfg.cards);
        if (!card) return;
        if (on) { e.stopPropagation(); e.preventDefault(); set(false); }
        else if (cfg.tap) { e.stopPropagation(); e.preventDefault(); set(true); }
      }, true);
      set(on);
      setInterval(place, 300);
      addEventListener('resize', place);
    },
    set, get on() { return on; },
  };
})();
