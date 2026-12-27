// Coins: count the heads, or look at the order.
import { INK, choice, counter, fit, text } from './maths-kit.js';
import { chance } from './maths-chance.js';

const flip = () => (Math.random() < 0.5 ? 'H' : 'T');
function coin(c, side, x, y, r, squash = 1) {
  c.save(); c.translate(x, y); c.scale(1, Math.max(0.06, Math.abs(squash)));
  c.beginPath(); c.arc(0, 0, r, 0, 7); c.fillStyle = side === 'H' ? '#f2cf6b' : '#d5dbe1'; c.fill(); c.strokeStyle = INK; c.lineWidth = r / 16; c.stroke();
  c.beginPath(); c.arc(0, 0, r * 0.82, 0, 7); c.lineWidth = r / 30; c.stroke();
  text(c, side, 0, r * 0.05, { size: r * 0.95, style: '600' });
  c.restore();
}
const inOrder = st => st.order && st.vals.length < 5;
export function outcomes(st) {
  const n = st.vals.length;
  if (n === 1) return [{ name: 'Heads', p: 0.5 }, { name: 'Tails', p: 0.5 }];
  if (inOrder(st)) return Array.from({ length: 2 ** n }, (_, i) => ({ name: i.toString(2).padStart(n, '0').replace(/0/g, 'H').replace(/1/g, 'T'), p: 1 / 2 ** n }));
  const out = []; let ways = 1;
  for (let k = 0; k <= n; k++) { out.push({ name: String(k), p: ways / 2 ** n }); ways = ways * (n - k) / (k + 1); }
  return out;
}
export function indexOf(st, vals) {
  if (vals.length === 1) return vals[0] === 'H' ? 0 : 1;
  return inOrder(st) ? parseInt(vals.map(v => (v === 'H' ? 0 : 1)).join(''), 2) : vals.filter(v => v === 'H').length;
}
const size = n => ({ w: n * 90 + 6, h: 92 });
const kept = { vals: ['H', 'T'], order: false, expect: false, share: false };

export function open(app, item) {
  const st = kept;
  if (item) st.vals = item.vals;
  chance(app, {
    kind: 'coins', title: 'Coins', st, outcomes: () => outcomes(st), doing: ['Flip', 'flip', 'flips', 700],
    controls: change => {
      const how = choice(app, [[false, 'Number of heads'], [true, 'In order']], () => st.order, v => { st.order = v; change(); }, 'What to count');
      const fitHow = () => { how.hidden = st.vals.length < 2 || st.vals.length > 4; };
      fitHow();
      return [app.make('div', { className: 'bits' }, counter(app, () => st.vals.length, v => { st.vals = Array.from({ length: v }, (_, i) => st.vals[i] ?? flip()); fitHow(); change(); }, [1, 6], v => `${v} coin${v === 1 ? '' : 's'}`), how)];
    },
    go() { st.vals = st.vals.map(flip); return indexOf(st, st.vals); },
    quick: () => indexOf(st, st.vals.map(flip)),
    show: (c, t) => {
      const n = st.vals.length, r = Math.min(42, 440 / n / 2.35), step = r * 2.35;
      st.vals.forEach((v, i) => {
        const spin = (1 - t) * (6 + i % 3) * Math.PI, other = Math.cos(spin) < 0;
        coin(c, other ? (v === 'H' ? 'T' : 'H') : v, 230 + (i - (n - 1) / 2) * step, 78 - Math.sin(Math.PI * t) * 26 * (t < 1), r, Math.cos(spin));
      });
    },
    told: () => { const h = st.vals.filter(v => v === 'H').length; return st.vals.length === 1 ? (h ? 'Heads.' : 'Tails.') : `${st.vals.join(' ')}: ${h} head${h === 1 ? '' : 's'}.`; },
    across: () => (st.vals.length === 1 ? 'Side' : inOrder(st) ? 'Result' : 'Heads'),
    put: () => ({ t: 'w', kind: 'coins', vals: [...st.vals], ...size(st.vals.length) }),
  }, item);
}
export const edit = (item, app) => open(app, item);
export const actions = (item, app) => [['Flip again', () => { const now = app.find(item.id); if (now) app.update(item.id, { vals: now.vals.map(flip) }); }]];
export function draw(c, it) { fit(c, it, size(it.vals.length), () => it.vals.forEach((v, i) => coin(c, v, 48 + i * 90, 46, 41))); }
