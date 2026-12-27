// A spinner with any parts, equal or not.
import { INK, SLICES, field, fit, text, widthOf } from './maths-kit.js';
import { chance } from './maths-chance.js';

const TURN = Math.PI * 2;
/** Red, Blue 2, Green gives parts of size 1, 2 and 1. A bare number is a name, not a size. */
export function parts(s) {
  return s.split(/[,;]/).map(w => w.trim()).filter(Boolean).slice(0, 24).map(w => {
    const m = /^(.*\S)\s+(\d+(?:\.\d+)?)$/.exec(w);
    return m && +m[2] > 0 ? { name: m[1], n: +m[2] } : { name: w, n: 1 };
  });
}
const total = list => list.reduce((a, q) => a + q.n, 0);
/** The part under the arrow when it points at `a`, measured clockwise from the top. */
export function under(list, a) {
  let t = (((a % TURN) + TURN) % TURN) / TURN * total(list);
  for (let i = 0; i < list.length; i++) { t -= list[i].n; if (t < 0) return i; }
  return list.length - 1;
}
function wheel(c, list, angle, x, y, r) {
  const sum = total(list); let a = 0;
  const names = [...new Set(list.map(q => q.name))];
  c.beginPath(); c.arc(x, y, r, 0, TURN); c.fillStyle = '#fff'; c.fill();
  for (const q of list) {
    const b = a + q.n / sum * TURN, m = (a + b) / 2, i = names.indexOf(q.name);
    c.beginPath(); if (list.length > 1) c.moveTo(x, y); c.arc(x, y, r, a - TURN / 4, b - TURN / 4); c.closePath();
    c.fillStyle = SLICES[i % SLICES.length]; c.globalAlpha = i < SLICES.length ? 0.55 : 0.25; c.fill(); c.globalAlpha = 1;
    c.strokeStyle = INK; c.lineWidth = r / 50; c.stroke();
    const size = Math.min(r * 0.21, r * 0.21 * (r * 0.62) / Math.max(1, widthOf(q.name, r * 0.21)), (b - a) * r * 0.55);
    if (size > r * 0.05) text(c, q.name, x + Math.sin(m) * r * 0.66, y - Math.cos(m) * r * 0.66, { size, style: '600' });
    a = b;
  }
  c.save(); c.translate(x, y); c.rotate(angle); c.fillStyle = INK; c.beginPath();
  c.moveTo(0, -r * 0.92); c.lineTo(r * 0.09, -r * 0.7); c.lineTo(r * 0.03, -r * 0.7); c.lineTo(r * 0.03, r * 0.22); c.lineTo(-r * 0.03, r * 0.22); c.lineTo(-r * 0.03, -r * 0.7); c.lineTo(-r * 0.09, -r * 0.7); c.closePath(); c.fill();
  c.beginPath(); c.arc(0, 0, r * 0.075, 0, 7); c.fill(); c.restore();
}
const kept = { list: 'Red, Blue, Green, Yellow', angle: 0.6, expect: false, share: false };
const size = { w: 220, h: 220 };

export function open(app, item) {
  const st = kept;
  if (item) Object.assign(st, { list: item.list, angle: item.angle });
  let list = parts(st.list), names = [], from = st.angle;
  const read = () => {
    list = parts(st.list); names = [...new Set(list.map(q => q.name))]; const sum = total(list);
    return names.map(name => ({ name, p: list.filter(q => q.name === name).reduce((a, q) => a + q.n, 0) / sum }));
  };
  chance(app, {
    kind: 'spinner', title: 'Spinner', st, outcomes: read, doing: ['Spin', 'spin', 'spins', 1900],
    controls: change => [field(app, 'Parts', st.list, v => { if (parts(v).length) { st.list = v; change(); } }), app.make('p', { className: 'say', textContent: 'For unequal parts add a size, such as Red 3, Blue 1.' })],
    go() { from = st.angle % TURN; st.angle = from + TURN * (4 + Math.random()); return names.indexOf(list[under(list, st.angle)].name); },
    quick: () => names.indexOf(list[under(list, Math.random() * TURN)].name),
    show: (c, t) => wheel(c, list, t < 1 ? from + (st.angle - from) * (1 - (1 - t) ** 3) : st.angle, 230, 76, 70),
    told: i => `It landed on ${names[i]}.`,
    across: () => 'Result',
    put: () => ({ t: 'w', kind: 'spinner', list: st.list, angle: st.angle % TURN, ...size }),
  }, item);
}
export const edit = (item, app) => open(app, item);
export const actions = (item, app) => [['Spin again', () => { if (app.find(item.id)) app.update(item.id, { angle: Math.random() * TURN }); }]];
export function draw(c, it) { fit(c, it, size, () => wheel(c, parts(it.list), it.angle, 110, 110, 106)); }
