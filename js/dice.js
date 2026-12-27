// Dice with 4 to 20 sides.
import { INK, choice, counter, fit, text } from './maths-kit.js';
import { chance } from './maths-chance.js';

const SIDES = [4, 6, 8, 10, 12, 20], CORNERS = { 4: 3, 8: 4, 10: 4, 12: 5, 20: 6 };
const roll = sides => 1 + Math.floor(Math.random() * sides);
const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };

function die(c, sides, value, x, y, r, tilt = 0) {
  c.save(); c.translate(x, y); c.rotate(tilt);
  c.fillStyle = '#fff'; c.strokeStyle = INK; c.lineWidth = r / 16; c.beginPath();
  const k = CORNERS[sides];
  if (!k) c.roundRect(-r, -r, 2 * r, 2 * r, r * 0.28);
  else {
    const tall = sides === 4 ? 0.22 : 0; // a triangle looks centred a little lower
    for (let i = 0; i < k; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / k; c.lineTo(Math.cos(a) * r * 1.15, (Math.sin(a) + tall) * r * 1.15); }
    c.closePath();
  }
  c.fill(); c.stroke();
  if (sides === 6) { c.fillStyle = INK; for (const [a, b] of PIPS[value]) { c.beginPath(); c.arc(a * r * 0.52, b * r * 0.52, r * 0.17, 0, 7); c.fill(); } }
  else text(c, String(value), 0, sides === 4 ? r * 0.28 : r * 0.04, { size: r * 0.72, style: '600' });
  c.restore();
}
function row(c, { sides, vals }, cx, cy, W, t = 1) {
  const n = vals.length, r = Math.min(38, (W - 24) / n / 2.5), step = r * 2.5;
  vals.forEach((v, i) => {
    const face = t < 1 ? 1 + (v + Math.floor((1 - t) * 11) * (i + 2)) % sides : v;
    die(c, sides, face, cx + (i - (n - 1) / 2) * step, cy - Math.abs(Math.sin(t * Math.PI * 2.5)) * (1 - t) * 34, r, (1 - t) ** 2 * (i % 2 ? -5 : 5));
  });
}

/** Results and their probabilities. */
export function outcomes({ sides, vals: { length: n }, count }) {
  const all = new Map(), add = (k, p) => all.set(k, (all.get(k) ?? 0) + p);
  if (n > 1 && count === 'high') for (let h = 1; h <= sides; h++) add(h, (h ** n - (h - 1) ** n) / sides ** n);
  else if (n === 2 && count === 'gap') for (let a = 1; a <= sides; a++) for (let b = 1; b <= sides; b++) add(Math.abs(a - b), 1 / sides ** 2);
  else {
    let now = new Map([[0, 1]]);
    for (let i = 0; i < n; i++) {
      const next = new Map();
      for (const [s, p] of now) for (let f = 1; f <= sides; f++) next.set(s + f, (next.get(s + f) ?? 0) + p / sides);
      now = next;
    }
    now.forEach((p, k) => add(k, p));
  }
  return [...all].sort((a, b) => a[0] - b[0]).map(([k, p]) => ({ name: String(k), v: k, p }));
}
export const scoreOf = (vals, count) => (vals.length > 1 && count === 'high' ? Math.max(...vals) : vals.length === 2 && count === 'gap' ? Math.abs(vals[0] - vals[1]) : vals.reduce((a, b) => a + b, 0));

const size = n => ({ w: Math.max(1, n) * 95 + 5, h: 96 });
const kept = { sides: 6, vals: [3, 5], count: 'sum', expect: false, share: false };

export function open(app, item) {
  const st = kept;
  if (item) Object.assign(st, { sides: item.sides, vals: item.vals });
  let list, first;
  const read = () => { list = outcomes(st); first = list[0].v; return list; };
  chance(app, {
    kind: 'dice', title: 'Dice', st, outcomes: read, doing: ['Roll', 'roll', 'rolls', 650],
    controls: change => {
      const what = choice(app, [['sum', 'Total'], ['high', 'Highest'], ['gap', 'Difference']], () => st.count, v => { st.count = v; change(); }, 'What to count');
      const fitWhat = () => { what.hidden = st.vals.length < 2; what.children[2].hidden = st.vals.length !== 2; if (st.count === 'gap' && st.vals.length !== 2) { st.count = 'sum'; what.mark(); } };
      fitWhat();
      const many = counter(app, () => st.vals.length, v => { st.vals = Array.from({ length: v }, (_, i) => st.vals[i] ?? roll(st.sides)); fitWhat(); change(); }, [1, 6], v => `${v} ${v === 1 ? 'die' : 'dice'}`);
      const sides = choice(app, SIDES.map(s => [s, String(s)]), () => st.sides, v => { st.sides = v; st.vals = st.vals.map(() => roll(v)); change(); }, 'Sides');
      sides.prepend(app.make('span', { className: 'say', textContent: 'Sides' }));
      const top = app.make('div', { className: 'bits' }, many, what);
      return [top, sides];
    },
    go() { st.vals = st.vals.map(() => roll(st.sides)); return scoreOf(st.vals, st.count) - first; },
    quick: () => scoreOf(st.vals.map(() => roll(st.sides)), st.count) - first,
    show: (c, t) => row(c, st, 230, 80, 460, t),
    told: i => (st.vals.length === 1 ? `Rolled ${list[i].name}.` : `${{ sum: 'Total', high: 'Highest', gap: 'Difference' }[st.count]}: ${list[i].name}.`),
    across: () => (st.vals.length === 1 ? 'Score' : { sum: 'Total', high: 'Highest', gap: 'Difference' }[st.count]),
    put: () => ({ t: 'w', kind: 'dice', sides: st.sides, vals: [...st.vals], ...size(st.vals.length) }),
  }, item);
}
export const edit = (item, app) => open(app, item);
export const actions = (item, app) => [['Roll again', () => { const now = app.find(item.id); if (now) app.update(item.id, { vals: now.vals.map(() => roll(now.sides)) }); }]];
export function draw(c, it) {
  const s = size(it.vals.length);
  fit(c, it, s, () => it.vals.forEach((v, i) => die(c, it.sides, v, 50 + i * 95, 48, 38)));
}
