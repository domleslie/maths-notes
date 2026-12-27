// Algebra tiles: x², x and 1, positive and negative, loose or on an equation mat.
import { INK, bits, field, fit, line, text, toggle, widthOf } from './maths-kit.js';
import { H, TRAY, W, cropped, mat } from './maths-mat.js';

const X = 100, U = 22; // a unit does not go into x a whole number of times, on purpose
const SHAPE = { 2: [X, X], 1: [X, U], 0: [U, U] };
const size = p => (p.turn ? [...SHAPE[p.k]].reverse() : SHAPE[p.k]);
const FILL = { 2: '#8fbdf5', 1: '#8fd6a8', 0: '#f7d56b' }, MINUS = '#f29a92';
const NAME = { 2: 'x²', 1: 'x', 0: '1' };
function tile(c, p) {
  const [w, h] = size(p);
  c.fillStyle = p.s < 0 ? MINUS : FILL[p.k]; c.fillRect(p.x, p.y, w, h);
  c.strokeStyle = INK; c.lineWidth = 1.2; c.strokeRect(p.x, p.y, w, h);
  text(c, (p.s < 0 ? '−' : '') + NAME[p.k], p.x + w / 2, p.y + h / 2 + 1, { size: p.k === 2 ? 26 : p.k ? 16 : 13, style: p.k ? 'italic' : '' });
}

/** [x² count, x count, unit count] */
export const count = pieces => pieces.reduce((a, p) => { a[2 - p.k] += p.s; return a; }, [0, 0, 0]);
export function words([a, b, c]) {
  const out = [];
  for (const [n, name] of [[a, 'x²'], [b, 'x'], [c, '']]) {
    if (!n) continue;
    const size = Math.abs(n), s = name ? (size === 1 ? '' : size) + name : String(size);
    out.push(out.length ? (n < 0 ? ' − ' : ' + ') + s : (n < 0 ? '−' : '') + s);
  }
  return out.join('') || '0';
}
/** 2x^2 - 3x + 1 → [2, -3, 1], or null. */
export function read(s) {
  s = s.replace(/\s+/g, '').replace(/[−–]/g, '-').replace(/\*|·/g, '').replace(/²/g, '^2').toLowerCase();
  if (!s || !/^([+-]?(\d+(x(\^2)?)?|x(\^2)?))([+-](\d+(x(\^2)?)?|x(\^2)?))*$/.test(s)) return null;
  const out = [0, 0, 0];
  for (const [, sign, n, x, sq] of s.matchAll(/([+-]?)(\d*)(x?)(\^2)?/g)) if (n || x) out[x ? (sq ? 0 : 1) : 2] += (sign === '-' ? -1 : 1) * (n === '' ? 1 : +n);
  return out;
}
/** Tiles for an expression in rows from (x0, y0), or null if they do not fit in w by h. */
export function spread(abc, x0, y0, w, h) {
  const out = [], put = (k, s, turn, x, y) => out.push({ k, s, x, y, ...(turn && { turn }) });
  let x = x0, y = y0, low = 0;
  const next = (pw, ph) => { if (x + pw > x0 + w) { x = x0; y += low + 10; low = 0; } low = Math.max(low, ph); return y + ph <= y0 + h; };
  for (let i = 0; i < Math.abs(abc[0]); i++) { if (!next(X, X)) return null; put(2, Math.sign(abc[0]), false, x, y); x += X + 8; }
  for (let i = 0; i < Math.abs(abc[1]); i++) { if (!next(U, X)) return null; put(1, Math.sign(abc[1]), true, x, y); x += U + 6; }
  const n = Math.abs(abc[2]);
  for (let i = 0; i < n; i += 4) { // units in stacks of up to four
    if (!next(U, X)) return null;
    for (let j = i; j < Math.min(n, i + 4); j++) put(0, Math.sign(abc[2]), false, x, y + (j - i) * (U + 4));
    x += U + 4;
  }
  return out;
}
const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
/** Whole-number sides [[p, q], [r, s]] with (px + q)(rx + s) = ax² + bx + c, or null. */
export function sides([a, b, c]) {
  if (a < 0) return null;
  if (!a) { const g = gcd(b, c); return g ? [[0, g], [b / g, c / g]] : null; }
  const found = [];
  for (let p = 1; p <= a; p++) {
    if (a % p) continue;
    const r = a / p;
    if (!c) { if (b % p === 0) found.push([[p, 0], [r, b / p]]); continue; }
    for (let q = -Math.abs(c); q <= Math.abs(c); q++) if (q && c % q === 0 && p * (c / q) + q * r === b) found.push([[p, q], [r, c / q]]);
  }
  // The most even shape is the easiest to see.
  const long = ([p, q]) => p * X + Math.abs(q) * U;
  return found.sort((m, n) => Math.abs(long(m[0]) - long(m[1])) - Math.abs(long(n[0]) - long(n[1])))[0] ?? null;
}
const lengths = ([p, q]) => [...Array(Math.abs(p)).fill([X, Math.sign(p), 1]), ...Array(Math.abs(q)).fill([U, Math.sign(q), 0])];
export function rectangle(two, x0, y0, w, h) {
  const long = s => lengths(s).reduce((a, q) => a + q[0], 0);
  let [down, across] = two;
  if (long(across) > w || long(down) > h || long(down) > long(across)) if (long(down) <= w && long(across) <= h) [down, across] = [across, down];
  if (long(across) > w || long(down) > h) return null;
  const out = []; let y = y0;
  for (const [dh, s1, k1] of lengths(down)) {
    let x = x0;
    for (const [dw, s2, k2] of lengths(across)) { out.push({ k: k1 + k2, s: s1 * s2, x, y, ...(k1 && !k2 && { turn: true }) }); x += dw; }
    y += dh;
  }
  return { pieces: out, edge: { x: x0, y: y0, w: long(across), h: long(down), across: words([0, ...across]), down: words([0, ...down]) } };
}

const EDGE = 84; // room for the side lengths
function edges(c, e) {
  text(c, e.across, e.x + e.w / 2, e.y - 14, { size: 18, style: 'italic' });
  text(c, e.down, e.x - 10, e.y + e.h / 2, { size: 18, style: 'italic', align: 'right' });
}
const wrapped = s => (/ [+−] /.test(s) ? `(${s})` : s);
const product = e => { const [a, b] = [wrapped(e.down), wrapped(e.across)]; return a[0] === '(' && b[0] !== '(' ? b + a : a + (b[0] === '(' ? '' : ' × ') + b; };
const halves = d => [d.pieces.filter(p => p.x + size(p)[0] / 2 < W / 2), d.pieces.filter(p => p.x + size(p)[0] / 2 >= W / 2)];
const told = d => (d.two ? halves(d).map(q => words(count(q))).join(' = ') : words(count(d.pieces)));

let kept = { pieces: [], two: false, show: true, edge: null, typed: 'x² + 5x + 6' };
export function open(app, item) {
  const d = item ? { ...structuredClone(item.d), typed: kept.typed } : kept;
  if (item) kept = d;
  let m;
  const tools = (change, remember) => {
    const typed = field(app, 'Expression', d.typed, v => { d.typed = v; }, { placeholder: 'x^2 + 5x + 6  or  2x + 3 = 7' });
    const clear = () => { d.edge = null; };
    const lay = () => {
      const two = d.typed.split('='), abc = two.map(read);
      if (two.length > 2 || abc.some(q => !q)) { m.b.say('Use x², x and whole numbers, such as x^2 + 5x + 6 or 2x + 3 = 7.', true); return; }
      const put = two.length === 1 ? spread(abc[0], 20, TRAY + 14, W - 40, H - TRAY - 54) : (() => { const l = spread(abc[0], 14, TRAY + 14, W / 2 - 28, H - TRAY - 54), r = spread(abc[1], W / 2 + 14, TRAY + 14, W / 2 - 28, H - TRAY - 54); return l && r && [...l, ...r]; })();
      if (!put) { m.b.say('That is too many tiles for the mat.', true); return; }
      remember(); d.pieces = put; d.two = two.length === 2; clear(); both.setAttribute('aria-pressed', d.two); m.b.say(); change();
    };
    const zeros = () => {
      const gone = new Set();
      for (const side of d.two ? halves(d) : [d.pieces]) for (const k of [0, 1, 2]) {
        const up = side.filter(p => p.k === k && p.s > 0), down = side.filter(p => p.k === k && p.s < 0);
        for (let i = 0; i < Math.min(up.length, down.length); i++) { gone.add(up[i]); gone.add(down[i]); }
      }
      if (!gone.size) { m.b.say('There are no zero pairs here.'); return; }
      remember(); d.pieces = d.pieces.filter(p => !gone.has(p)); clear(); m.b.say(`Took away ${gone.size / 2} zero pair${gone.size === 2 ? '' : 's'}.`); change();
    };
    const box = () => {
      if (d.two) { m.b.say('A rectangle is for one expression. Turn off the equation mat first.'); return; }
      const abc = count(d.pieces);
      if (!abc.some(Boolean)) { m.b.say('Put an expression on the mat first.'); return; }
      const two = sides(abc);
      if (!two) { m.b.say(abc[0] < 0 ? 'Take out the minus sign first, so that x² is positive.' : `${words(abc)} does not make a rectangle with whole tiles.`); return; }
      const r = rectangle(two, EDGE + 10, TRAY + 40, W - EDGE - 30, H - TRAY - 84);
      if (!r) { m.b.say('That rectangle is too big for the mat.', true); return; }
      const extra = r.pieces.length - abc.reduce((a, q) => a + Math.abs(q), 0);
      remember(); d.pieces = r.pieces; d.edge = r.edge;
      m.b.say(extra > 0 ? `Filled in with ${extra / 2} zero pair${extra === 2 ? '' : 's'} of x tiles.` : ''); change();
    };
    const both = toggle(app, 'Equation mat', () => d.two, v => { d.two = v; clear(); change(); });
    return [
      typed,
      bits(app, button2('Lay out tiles', lay), button2('Make a rectangle', box), button2('Remove zero pairs', zeros), both, toggle(app, 'Show expression', () => d.show, v => { d.show = v; change(); })),
    ];
    function button2(name, fn) { return app.make('button', { textContent: name, press: () => { document.activeElement?.blur?.(); fn(); } }); }
  };
  m = mat(app, {
    kind: 'tiles', title: 'Algebra tiles', d, size, piece: tile, tools,
    tray: [[2, 1], [1, 1], [0, 1], [2, -1], [1, -1], [0, -1]].map(([k, s]) => ({ k, s })),
    trayPicture(c, p, x, y) { const k = p.k === 2 ? 0.46 : p.k ? 0.8 : 1, [w, h] = size(p); c.save(); c.translate(x, y); c.scale(k, k); tile(c, { ...p, x: -w / 2, y: -h / 2 }); c.restore(); },
    back(c) { if (d.two) { line(c, W / 2, TRAY + 8, W / 2, H - 44, '#8b98a5', 2); } },
    over(c) {
      if (d.edge) edges(c, d.edge);
      if (!d.show) return;
      if (d.two) { halves(d).forEach((q, i) => text(c, words(count(q)), W * (i ? 0.75 : 0.25), H - 20, { size: 22 })); text(c, '=', W / 2, H - 20, { size: 24 }); } else if (d.pieces.length) text(c, d.edge ? `${product(d.edge)} = ${told(d)}` : told(d), W / 2, H - 20, { size: 22 });
    },
    picked: [['Turn', p => { p.turn = !p.turn; }, p => p.k === 1], ['Change sign', p => { p.s = -p.s; }]],
    moved() { d.edge = null; },
    put() {
      const under = d.show ? 40 : 6, r = cropped(d, size, d.edge ? [EDGE, 32, 6, under] : [6, 6, 6, under]);
      if (d.two) { r.x = 0; r.w = W; } // both sides, with = in the middle
      const wide = d.show ? Math.max(r.w, widthOf(d.edge ? `${product(d.edge)} = ${told(d)}` : told(d), 22) + 20) : r.w;
      r.x -= (wide - r.w) / 2;
      return { t: 'w', kind: 'tiles', d: structuredClone({ pieces: d.pieces, two: d.two, show: d.show, edge: d.edge }), box: [r.x, r.y, wide, r.h], w: wide, h: r.h };
    },
  }, item);
}
export const edit = (item, app) => open(app, item);
export function draw(c, it) {
  const { d, box: [x, y, w, h] } = it;
  fit(c, it, { w, h }, () => {
    c.translate(-x, -y);
    if (d.two) line(c, W / 2, y + 4, W / 2, y + h - 42, '#8b98a5', 2);
    d.pieces.forEach(p => tile(c, p)); if (d.edge) edges(c, d.edge);
    if (!d.show) return;
    if (d.two) { halves(d).forEach((q, i) => text(c, words(count(q)), W * (i ? 0.75 : 0.25), y + h - 18, { size: 22 })); text(c, '=', W / 2, y + h - 18, { size: 24 }); } else text(c, d.edge ? `${product(d.edge)} = ${told(d)}` : told(d), x + w / 2, y + h - 18, { size: 22 });
  });
}
