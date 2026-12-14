/* Лице карти — спільне для всіх ігор: великий індекс (номінал + масть) у двох кутах, посередині тонка рамка:
 * у числових — масті розкладені як на справжній карті, у туза — одна масть, у В/Д/К — картинка (img/cards/*.png, середина).
 * CardFace.inner(c, label, sym) — вміст div.card; CardFace.PIPS — розкладка мастей (для 3D-текстур теж). */
(function (root) {
  'use strict';
  // x: 0 — лівий край рамки, 1 — правий; y: 0 — верх, 1 — низ. Нижня половина — догори ногами.
  const col = (x, ys) => ys.map(y => [x, y]);
  const PIPS = {
    2: col(.5, [0, 1]),
    3: col(.5, [0, .5, 1]),
    4: [...col(0, [0, 1]), ...col(1, [0, 1])],
    5: [...col(0, [0, 1]), ...col(1, [0, 1]), [.5, .5]],
    6: [...col(0, [0, .5, 1]), ...col(1, [0, .5, 1])],
    7: [...col(0, [0, .5, 1]), ...col(1, [0, .5, 1]), [.5, .25]],
    8: [...col(0, [0, .5, 1]), ...col(1, [0, .5, 1]), [.5, .25], [.5, .75]],
    9: [...col(0, [0, 1 / 3, 2 / 3, 1]), ...col(1, [0, 1 / 3, 2 / 3, 1]), [.5, .5]],
    10: [...col(0, [0, 1 / 3, 2 / 3, 1]), ...col(1, [0, 1 / 3, 2 / 3, 1]), [.5, 1 / 6], [.5, 5 / 6]],
  };
  const NUM = { T: 10 };
  const pipsOf = r => PIPS[NUM[r] || +r] || null;
  function inner(c, lbl, sym) {
    const ix = `<span class="c-tl">${lbl}<br>${sym}</span><span class="c-br">${lbl}<br>${sym}</span>`;
    let mid;
    if ('JQK'.includes(c.r)) mid = `<img src="img/cards/${c.r}${c.s}.png" alt="" draggable="false">`;
    else if (c.r === 'A') mid = `<i class="ace" style="left:50%;top:50%">${sym}</i>`;
    else mid = (pipsOf(c.r) || []).map(([x, y]) => `<i${y > .5 ? ' class="dn"' : ''} style="left:${12 + x * 76}%;top:${9 + y * 82}%">${sym}</i>`).join('');
    return ix + `<span class="c-fr">${mid}</span>`;
  }
  root.CardFace = { inner, PIPS, pipsOf };
})(typeof window !== 'undefined' ? window : globalThis);
