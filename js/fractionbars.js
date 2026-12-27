// Fraction bars that snap end to end, with the total of each row.
import { BLUE, INK, bits, choice, fit, lowest, plus, round, run, text, toggle } from './maths-kit.js';
import { TRAY, cropped, mat } from './maths-mat.js';

const ONE = 480, TALL = 29, KINDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12];
const COLOURS = { 1: '#d5dbe1', 2: '#f5a7a0', 3: '#f7bd8a', 4: '#f7d56b', 5: '#c9e08a', 6: '#8fd6a8', 7: '#8adbd0', 8: '#93cdf2', 9: '#a4b8f5', 10: '#c3adf2', 12: '#efaad3' };
const size = p => [ONE / p.k, TALL];
const label = (k, how) => (how === 'dec' ? round(1 / k, 3) : how === 'pct' ? `${round(100 / k, 1)}%` : null);
function bar(c, p, how) {
  const [w, h] = size(p), s = label(p.k, how);
  c.fillStyle = COLOURS[p.k]; c.fillRect(p.x, p.y, w, h); c.strokeStyle = INK; c.lineWidth = 1.2; c.strokeRect(p.x, p.y, w, h);
  if (how === 'none') return;
  if (s) { text(c, s, p.x + w / 2, p.y + h / 2 + 1, { size: Math.min(14, w / s.length * 1.6) }); return; }
  const parts = [{ n: 1, d: p.k }], wide = run(null, parts, 0, 0, { size: 13 });
  run(c, parts, p.x + (w - wide) / 2, p.y + h / 2, { size: 13 });
}
/** Bars that touch end to end, each with its total. */
export function rows(pieces) {
  const left = [...pieces].sort((a, b) => a.x - b.x), out = [];
  for (const p of left) {
    const r = out.find(q => Math.abs(q.y - p.y) < 3 && Math.abs(q.end - p.x) < 2.5);
    if (r) { r.sum = plus(r.sum, { n: 1, d: p.k }); r.end = p.x + ONE / p.k; r.n++; } else out.push({ y: p.y, end: p.x + ONE / p.k, sum: { n: 1, d: p.k }, n: 1 });
  }
  return out;
}
function totals(c, d) {
  for (const r of rows(d.pieces)) {
    if (r.n < 2) continue;
    // Not on top of another bar in the same row.
    if (d.pieces.some(p => Math.abs(p.y - r.y) < TALL - 2 && p.x > r.end - 2 && p.x < r.end + 46)) continue;
    const s = label(1, d.how) === null ? null : r.sum.n / r.sum.d;
    run(c, ['= ', s === null ? lowest(r.sum) : d.how === 'dec' ? round(s, 3) : `${round(100 * s, 1)}%`], r.end + 8, r.y + TALL / 2, { size: 16, colour: BLUE, style: '600' });
  }
}
let kept = { pieces: [], how: 'frac', sum: true };
export function open(app, item) {
  const d = item ? structuredClone(item.d) : kept; if (item) kept = d;
  mat(app, {
    kind: 'fractionbars', title: 'Fraction bars', d, size, piece: (c, p) => bar(c, p, d.how),
    tray: KINDS.map(k => ({ k })),
    trayPicture(c, p, x, y, w) {
      c.fillStyle = COLOURS[p.k]; c.strokeStyle = INK; c.lineWidth = 1.2; c.beginPath(); c.rect(x - w / 2 + 5, y - 21, w - 10, 42); c.fill(); c.stroke();
      const parts = [{ n: 1, d: p.k }], wide = run(null, parts, 0, 0, { size: 16 }); run(c, parts, x - wide / 2, y, { size: 16 });
    },
    over: c => { if (d.sum) totals(c, d); },
    picked: [['Split in two', p => { if (!KINDS.includes(p.k * 2)) return; const q = { k: p.k * 2, x: p.x + ONE / p.k / 2, y: p.y }; p.k *= 2; d.pieces.push(q); }, p => KINDS.includes(p.k * 2)]],
    tools: (change, remember) => [
      bits(app, ...choice(app, [['frac', 'Fractions'], ['dec', 'Decimals'], ['pct', 'Percentages'], ['none', 'No labels']], () => d.how, v => { d.how = v; change(); }).childNodes,
        toggle(app, 'Totals', () => d.sum, v => { d.sum = v; change(); }),
        app.make('button', { textContent: 'Fraction wall', press: () => { remember(); d.pieces = KINDS.flatMap((k, i) => Array.from({ length: k }, (_, j) => ({ k, x: 20 + j * ONE / k, y: TRAY + 10 + i * TALL }))); change(); } })),
    ],
    put() { const r = cropped(d, size, [4, 4, d.sum && rows(d.pieces).some(q => q.n > 1) ? 74 : 4, 4]); return { t: 'w', kind: 'fractionbars', d: structuredClone(d), box: [r.x, r.y, r.w, r.h], w: r.w, h: r.h }; },
  }, item);
}
export const edit = (item, app) => open(app, item);
export function draw(c, it) {
  const { d, box: [x, y, w, h] } = it;
  fit(c, it, { w, h }, () => { c.translate(-x, -y); d.pieces.forEach(p => bar(c, p, d.how)); if (d.sum) totals(c, d); });
}

