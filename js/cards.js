/* Лице карти — спільне для всіх ігор.
 * Числові (2–10): ліворуч угорі номінал, під ним масть, посередині — велика масть.
 * В/Д/К/Т: картинка img/cards/*.png на всю карту, поверх — номінал+масть ліворуч угорі і масть праворуч унизу на білих плашках.
 * CardFace.inner(c, label, sym) — вміст div.card (клас .pic ставить сама гра). */
(function (root) {
  'use strict';
  const isPic = r => 'JQKA'.includes(r);
  function inner(c, lbl, sym) {
    const ix = `<span class="c-tl">${lbl}<br>${sym}</span>`;
    if (isPic(c.r)) return `<img class="c-img" src="img/cards/${c.r}${c.s}.png" alt="" draggable="false">` + ix + `<span class="c-pip">${sym}</span>`;
    return ix + `<span class="c-mid">${sym}</span>`;
  }
  root.CardFace = { inner, isPic };
})(typeof window !== 'undefined' ? window : globalThis);
