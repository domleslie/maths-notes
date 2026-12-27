// The part that dice, coins and spinners share: try something many times and watch the results build up.
import { BLUE, INK, QUIET, animate, bench, bits, button, line, round, text, toggle, widthOf } from './maths-kit.js';

const W = 460, TOP = 150, CHART = 176;

/**
 * spec: {
 *   kind, title, st: what is kept (plain data), controls(change): elements above the buttons
 *   outcomes(): [{ name, p }]   every result and its probability
 *   go(): index of the result after changing st to a new random state
 *   quick(): index only, for many tries at once
 *   show(c, t): the picture, 460 by 150; t runs from 0 to 1 while it moves
 *   told(i): words for the latest result;  doing: [verb, 'roll', 'rolls', time in ms];  put(): the item for the page
 * }
 */
export function chance(app, spec, item) {
  const { st } = spec, [verb, one, many, ms] = spec.doing;
  let list = spec.outcomes(), counts = list.map(() => 0), n = 0, moving = 1, busy = false, run = 0;
  const reset = () => { run++; busy = false; moving = 1; list = spec.outcomes(); counts = list.map(() => 0); n = 0; b?.say(); b?.draw(); };
  const add = i => { counts[i]++; n++; };

  const paint = c => {
    spec.show(c, moving);
    const L = 18, R = W - 18, B = TOP + CHART - 24, T = TOP + 26, slot = (R - L) / list.length, wide = Math.min(slot * 0.72, 56);
    const top = Math.max(1e-9, ...counts.map(k => (n ? k / n : 0)), ...(st.expect ? list.map(o => o.p) : [n ? 0 : 1]));
    text(c, n ? `${n} ${n === 1 ? one : many}` : `No ${many} yet`, L, TOP + 8, { align: 'left', size: 14, colour: QUIET });
    if (st.expect) {
      line(c, R - 84, TOP + 8, R - 66, TOP + 8, '#cf2f2f', 2.5); text(c, 'Expected', R, TOP + 8, { align: 'right', size: 13, colour: QUIET });
    }
    const tag = i => (st.share ? round(n ? counts[i] / n : 0, 3) : String(counts[i]));
    const values = n > 0 && list.every((_, i) => widthOf(tag(i), 12) < slot - 2), every = Math.ceil(Math.max(...list.map(o => widthOf(o.name, 13))) / (slot - 5));
    list.forEach((o, i) => {
      const x = L + slot * (i + 0.5), y = B - (n ? counts[i] / n : 0) / top * (B - T - 6);
      if (B - y > 0.3) { const r = Math.min(4, B - y, wide / 2); c.fillStyle = BLUE; c.beginPath(); c.roundRect(x - wide / 2, y, wide, B - y, [r, r, 0, 0]); c.fill(); }
      if (values) { const e = st.expect ? B - o.p / top * (B - T - 6) : y; text(c, tag(i), x, (e < y && y - e < 20 ? e : y) - 9, { size: 12 }); } // clear of the red line
      if (st.expect) { const e = B - o.p / top * (B - T - 6); line(c, x - wide / 2 - 2, e, x + wide / 2 + 2, e, '#cf2f2f', 2.5); }
      if (i % every === 0) text(c, o.name, x, B + 13, { size: 13 });
    });
    line(c, L, B, R, B, INK, 1.5);
  };

  const once = () => {
    if (busy) return;
    busy = true; const mine = ++run, i = spec.go();
    b.say();
    animate(b, ms, t => { if (mine === run) { moving = t; b.draw(); } }, () => {
      if (mine !== run) return;
      busy = false; moving = 1; add(i); b.say(spec.told(i)); b.draw();
    });
  };
  const lots = k => () => { if (busy) return; for (let i = 0; i < k; i++) add(spec.quick()); b.say(); b.draw(); };
  const b = bench(app, {
    id: spec.kind, title: spec.title, w: 484, item, stay: true, size: () => ({ w: W, h: TOP + CHART }), paint, put: spec.put,
    controls: [
      ...spec.controls(reset),
      bits(app, button(app, verb, once, { className: 'main' }), ...[10, 100, 1000].map(k => button(app, `+${k}`, lots(k), { 'aria-label': `${k} more ${many}` })), button(app, 'Start again', reset, { className: 'end' })),
      bits(app, toggle(app, 'Expected results', () => st.expect, v => { st.expect = v; b.draw(); }), toggle(app, 'Relative frequency', () => st.share, v => { st.share = v; b.draw(); }),
        app.make('button', { textContent: 'Chart on page', className: 'end', tap: () => {
          if (!n) { b.say(`${verb} first, then put the chart on the page.`); return; }
          app.place([{ t: 'g', chart: 'bar', x: 0, y: 0, w: 460, h: 320, a: list.map(o => o.name).join(', '), b: counts.map(k => (st.share ? +(k / n).toFixed(4) : k)).join(', '), xl: `${spec.across()}, ${n} ${n === 1 ? one : many}`, yl: st.share ? 'Relative frequency' : 'Frequency' }], { select: true });
        } })),
    ],
  });
  return b;
}
