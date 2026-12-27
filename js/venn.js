// Venn diagrams with two or three sets. A part is a number: 1 for in the first set, 2 the second, 4 the third, added up.
import { INK, bench, bits, choice, field, fit, frac, lowest, plus, readFrac, run, text, toggle, widthOf } from './maths-kit.js';

const W = 440, H = 320, FOOT = 44;
const ROUND = { 2: { r: 98, at: [[162, 168], [278, 168]] }, 3: { r: 84, at: [[172, 128], [268, 128], [220, 206]] } };
const SPOT = {
  2: { 1: [118, 168], 2: [322, 168], 3: [220, 168], 0: [60, 290] },
  3: { 1: [134, 108], 2: [306, 108], 4: [220, 248], 3: [220, 92], 5: [160, 180], 6: [280, 180], 7: [220, 152], 0: [60, 290] },
};
const ROOM = { 2: { 1: 104, 2: 104, 3: 66, 0: 90 }, 3: { 1: 78, 2: 78, 4: 88, 3: 52, 5: 46, 6: 46, 7: 50, 0: 90 } };
const NAME = { 2: [[92, 66], [348, 66]], 3: [[92, 46], [348, 46], [316, 272]] };
export const partsOf = n => Array.from({ length: 2 ** n }, (_, i) => i);
export function partAt(n, x, y) {
  if (x < 8 || y < 8 || x > W - 8 || y > H - 8) return null;
  return ROUND[n].at.reduce((m, [cx, cy], i) => m + (Math.hypot(x - cx, y - cy) < ROUND[n].r ? 2 ** i : 0), 0);
}
const bitsOn = m => (m & 1) + (m >> 1 & 1) + (m >> 2 & 1);
/** Ready-made shadings: [name, test on a part]. */
export function presets(n, [A, B, C]) {
  const a = m => m & 1, b = m => m & 2, c = m => m & 4;
  return n === 2 ? [
    [A, a], [B, b], [`${A} ∩ ${B}`, m => a(m) && b(m)], [`${A} ∪ ${B}`, m => m > 0], [`${A}′`, m => !a(m)], [`${B}′`, m => !b(m)],
    [`${A} ∩ ${B}′`, m => a(m) && !b(m)], [`(${A} ∪ ${B})′`, m => !m], [`(${A} ∩ ${B})′`, m => m !== 3], ['Exactly one', m => bitsOn(m) === 1],
  ] : [
    [A, a], [B, b], [C, c], [`${A} ∩ ${B}`, m => a(m) && b(m)], [`${A} ∪ ${B}`, m => a(m) || b(m)], [`${A} ∩ ${B} ∩ ${C}`, m => m === 7], [`${A} ∪ ${B} ∪ ${C}`, m => m > 0],
    [`(${A} ∪ ${B} ∪ ${C})′`, m => !m], ['Exactly one', m => bitsOn(m) === 1], ['Exactly two', m => bitsOn(m) === 2], ['At least two', m => bitsOn(m) > 1],
  ];
}
/** What the shaded parts come to, as pieces of text and fractions, or null if a part has no number. */
export function answer(d) {
  if (!d.shade.length) return null;
  const v = partsOf(d.n).map(m => ((d.v[m] ?? '').trim() ? readFrac(d.v[m]) : m ? null : frac(0)));
  if (v.some(q => !q)) return null;
  const all = v.reduce(plus), some = d.shade.map(m => v[m]).reduce(plus);
  if (!all.n) return null;
  const name = d.say || 'shaded';
  if (all.n === all.d && v.some(q => q.d > 1)) return [`P(${name}) = `, some.dec ? some : lowest(some)];
  const share = { n: some.n * all.d, d: some.d * all.n }, low = lowest(share);
  return [`P(${name}) = `, share, ...(low.d !== share.d ? [' = ', low] : [])];
}

function paint(c, d) {
  const { r, at } = ROUND[d.n], disc = i => c.arc(at[i][0], at[i][1], r, 0, 7);
  for (const m of d.shade) {
    c.save();
    at.forEach((_, i) => {
      c.beginPath();
      if (m & 2 ** i) disc(i); else { c.rect(0, 0, W, H); c.moveTo(at[i][0] + r, at[i][1]); disc(i); }
      c.clip('evenodd');
    });
    c.fillStyle = '#a9cdf7'; c.fillRect(8, 8, W - 16, H - 16); c.restore();
  }
  c.strokeStyle = INK; c.lineWidth = 1.8; c.strokeRect(8, 8, W - 16, H - 16);
  at.forEach((_, i) => { c.beginPath(); disc(i); c.stroke(); text(c, d.names[i], ...NAME[d.n][i], { size: 18, style: '600' }); });
  text(c, 'S', W - 24, 26, { size: 17, style: 'italic' });
  for (const m of partsOf(d.n)) {
    const s = (d.v[m] ?? '').trim(); if (!s) continue;
    const [x, y] = SPOT[d.n][m], room = ROOM[d.n][m], words = s.split(/(?<=,)\s*|\s+/), rows = [''];
    let size = 17;
    while (size > 10 && words.some(w => widthOf(w, size) > room)) size--;
    for (const w of words) { const next = rows.at(-1) ? `${rows.at(-1)} ${w}` : w; if (widthOf(next, size) <= room || !rows.at(-1)) rows[rows.length - 1] = next; else rows.push(w); }
    if (rows.length > 3) size = Math.max(9, size * 3.4 / rows.length);
    rows.forEach((q, i) => text(c, q, x, y + (i - (rows.length - 1) / 2) * size * 1.2, { size }));
  }
  const p = d.sum && answer(d);
  if (p) run(c, p, 12, H + FOOT / 2 - 2, { size: 17, style: '600' });
}
const size = d => ({ w: W, h: H + (d.sum && answer(d) ? FOOT : 0) });
let kept = { n: 2, names: ['A', 'B', 'C'], v: { 1: '12', 3: '5', 2: '8', 0: '15' }, shade: [], say: '', sum: true };

export function open(app, item) {
  const d = structuredClone(item?.d ?? kept); if (!item) kept = d;
  let b;
  const shades = app.make('div', { className: 'bits' }), names = app.make('div', { className: 'fields two' }), values = app.make('div', { className: 'fields two' });
  const drawShades = () => shades.replaceChildren(...presets(d.n, d.names).map(([name, test]) => app.make('button', {
    textContent: name, 'aria-pressed': d.say === name, press: () => { const off = d.say === name; d.say = off ? '' : name; d.shade = off ? [] : partsOf(d.n).filter(m => test(m)); again(); },
  })), app.make('button', { textContent: 'None', press: () => { d.shade = []; d.say = ''; again(); } }));
  const nameOf = m => { const on = d.names.slice(0, d.n).filter((_, i) => m & 2 ** i); return !m ? 'Outside' : on.length === d.n ? (d.n === 2 ? 'Both' : 'All three') : `${on.join(', ')} only`; };
  const drawValues = () => values.replaceChildren(...[...partsOf(d.n).slice(1), 0].map(m => field(app, nameOf(m), d.v[m] ?? '', v => { d.v[m] = v; again(); })));
  const again = () => { for (const [i, q] of presets(d.n, d.names).entries()) shades.children[i]?.setAttribute('aria-pressed', d.say === q[0]); b?.draw(); };
  const fill = () => {
    names.replaceChildren(...d.names.slice(0, d.n).map((s, i) => field(app, `Set ${i + 1}`, s, v => { d.names[i] = v.trim() || 'ABC'[i]; d.say = ''; drawShades(); drawValues(); b.draw(); }, { maxLength: 14 })));
    drawValues(); drawShades();
  };
  fill();
  b = bench(app, {
    id: 'venn', title: 'Venn diagram', w: 480, item, size: () => size(d), paint: c => paint(c, d),
    put: () => ({ t: 'w', kind: 'venn', d: structuredClone(d), ...size(d) }),
    controls: [
      bits(app, ...choice(app, [[2, 'Two sets'], [3, 'Three sets']], () => d.n, v => { d.n = v; d.shade = []; d.say = ''; fill(); b.draw(); }).childNodes, toggle(app, 'Probability', () => d.sum, v => { d.sum = v; b.draw(); }),
        app.make('button', { textContent: 'Clear numbers', className: 'end', press: () => { d.v = {}; drawValues(); again(); } })),
      shades, names, values,
    ],
  });
  b.say('Tap a part of the diagram to shade it. Parts can hold numbers, probabilities or lists.');
  b.canvas.addEventListener('click', e => {
    const m = partAt(d.n, ...b.at(e)); if (m === null) return;
    d.shade = d.shade.includes(m) ? d.shade.filter(q => q !== m) : [...d.shade, m]; d.say = ''; again();
  });
}
export const edit = (item, app) => open(app, item);
export function draw(c, it) { fit(c, it, size(it.d), () => paint(c, it.d)); }
