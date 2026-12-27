// 3D shapes to turn, unfold into their nets, and measure.
import { BLUE, INK, PAPER, animate, bench, bits, choice, drag, fit, round, text, toggle, widthOf } from './maths-kit.js';

const TURN = Math.PI * 2, M = 24, N = 2 * M + 1; // sides that stand in for a circle, the same number to the left and right of the first
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
const ring = (n, r, z, turn = 0) => Array.from({ length: n }, (_, i) => { const a = turn + i / n * TURN; return [r * Math.cos(a), r * Math.sin(a), z]; });

/**
 * Each shape gives, for its measurements:
 *   v: corners, f: faces as lists of corners, round: groups of faces that form one curved surface
 *   root: the face that stays still when it unfolds;  tree: [child, parent] pairs
 *   marks: lengths to label, as [name, from, to, how], from and to being corners' positions,
 *          how: { face } if it lies on a face (and moves with it), or { inner: true } if it is inside
 */
const box = (l, b, h) => {
  const v = [[-l / 2, -b / 2, 0], [l / 2, -b / 2, 0], [l / 2, b / 2, 0], [-l / 2, b / 2, 0]]; v.push(...v.map(p => [p[0], p[1], h]));
  return { v, f: [[0, 1, 2, 3], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7]], root: 0, tree: [[1, 0], [2, 0], [3, 0], [4, 0], [5, 3]] };
};
const pyramid = (base, top) => ({ v: [...base, top], f: [base.map((_, i) => i), ...base.map((_, i) => [i, (i + 1) % base.length, base.length])], root: 0, tree: base.map((_, i) => [i + 1, 0]) });
const PI = 'π';
export const SOLIDS = {
  cube: { name: 'Cube', dims: { s: ['Side', 4] }, make: ({ s }) => ({ ...box(s, s, s), marks: [['s', 0, 1, { face: 1 }]] }),
    vol: ({ s }) => [s ** 3, 's³', `${s}³`], area: ({ s }) => [6 * s * s, '6s²', `6 × ${s}²`] },
  cuboid: { name: 'Cuboid', dims: { l: ['Length', 6], b: ['Breadth', 4], h: ['Height', 3] }, make: ({ l, b, h }) => ({ ...box(l, b, h), marks: [['l', 0, 1, { face: 1 }], ['b', 1, 2, { face: 2 }], ['h', 1, 5, { face: 1 }]] }),
    vol: ({ l, b, h }) => [l * b * h, 'l × b × h', `${l} × ${b} × ${h}`], area: ({ l, b, h }) => [2 * (l * b + l * h + b * h), '2lb + 2lh + 2bh', `2(${l})(${b}) + 2(${l})(${h}) + 2(${b})(${h})`] },
  prism: { name: 'Triangular prism', dims: { b: ['Base', 4], h: ['Height', 3], l: ['Length', 7] },
    make: ({ b, h, l }) => ({
      v: [[-l / 2, -b / 2, 0], [l / 2, -b / 2, 0], [l / 2, b / 2, 0], [-l / 2, b / 2, 0], [-l / 2, 0, h], [l / 2, 0, h]],
      f: [[0, 1, 2, 3], [0, 1, 5, 4], [3, 2, 5, 4], [1, 2, 5], [0, 3, 4]], root: 0, tree: [[1, 0], [2, 0], [3, 0], [4, 0]],
      marks: [['l', 0, 1, { face: 0 }], ['b', 1, 2, { face: 3 }], ['h', [l / 2, 0, 0], 5, { face: 3, drop: true }], ['s', 0, 4, { face: 1, net: true }]],
    }),
    slant: ({ b, h }) => Math.hypot(b / 2, h), slantText: ({ b, h }) => `s = √(${round(b / 2)}² + ${h}²)`,
    vol: ({ b, h, l }) => [b * h * l / 2, '½bh × l', `½ × ${b} × ${h} × ${l}`], area: ({ b, h, l }, s) => [b * h + (b + 2 * s) * l, 'bh + (b + 2s)l', `${b} × ${h} + (${b} + 2 × ${round(s)}) × ${l}`] },
  hexprism: { name: 'Hexagonal prism', dims: { a: ['Side', 3], h: ['Height', 6] },
    make: ({ a, h }) => ({
      v: [...ring(6, a, 0), ...ring(6, a, h)], f: [[0, 1, 2, 3, 4, 5], ...Array.from({ length: 6 }, (_, i) => [i, (i + 1) % 6, (i + 1) % 6 + 6, i + 6]), [6, 7, 8, 9, 10, 11]],
      root: 1, tree: [[0, 1], [7, 1], [2, 1], [3, 2], [4, 3], [6, 1], [5, 6]], marks: [['a', 0, 1, { face: 1 }], ['h', 0, 6, { face: 1 }]],
    }),
    vol: ({ a, h }) => [1.5 * Math.sqrt(3) * a * a * h, '(3√3 ÷ 2)a² × h', `(3√3 ÷ 2) × ${a}² × ${h}`], area: ({ a, h }) => [3 * Math.sqrt(3) * a * a + 6 * a * h, '3√3a² + 6ah', `3√3 × ${a}² + 6 × ${a} × ${h}`] },
  cylinder: { name: 'Cylinder', dims: { r: ['Radius', 3], h: ['Height', 7] },
    make: ({ r, h }) => {
      const t = -TURN / N / 2, side = Array.from({ length: N }, (_, i) => i + 2);
      return {
        v: [...ring(N, r, 0, t), ...ring(N, r, h, t)], f: [ring(N, 0, 0).map((_, i) => i), ring(N, 0, 0).map((_, i) => i + N), ...side.map((_, i) => [i, (i + 1) % N, (i + 1) % N + N, i + N])],
        round: [side], root: 2, tree: [[0, 2], [1, 2], ...Array.from({ length: M }, (_, i) => [i + 3, i + 2]), ...Array.from({ length: M }, (_, i) => [N + 1 - i, i ? N + 2 - i : 2])],
        marks: [['r', [0, 0, h], [r * Math.cos(1.2), r * Math.sin(1.2), h], { face: 1 }], ['h', M + 1, M + 1 + N, { face: M + 2 }], ['2πr', M + 1, M + 1, { face: M + 3, face2: M + 2, net: true }]],
      };
    },
    vol: ({ r, h }) => [Math.PI * r * r * h, 'πr²h', `${PI} × ${r}² × ${h}`], area: ({ r, h }) => [TURN * r * (r + h), '2πr² + 2πrh', `2${PI} × ${r}² + 2${PI} × ${r} × ${h}`] },
  cone: { name: 'Cone', dims: { r: ['Radius', 3], h: ['Height', 5] },
    make: ({ r, h }) => {
      const t = -TURN / N / 2, side = Array.from({ length: N }, (_, i) => i + 1);
      return {
        v: [...ring(N, r, 0, t), [0, 0, h]], f: [ring(N, 0, 0).map((_, i) => i), ...side.map((_, i) => [i, (i + 1) % N, N])],
        round: [side], root: 1, tree: [[0, 1], ...Array.from({ length: M }, (_, i) => [i + 2, i + 1]), ...Array.from({ length: M }, (_, i) => [N - i, i ? N + 1 - i : 1])],
        marks: [['r', [0, 0, 0], [r, 0, 0], { face: 0 }], ['h', [0, 0, 0], N, { inner: true }], ['s', M + 1, N, { face: M + 1, net: true }]],
      };
    },
    slant: ({ r, h }) => Math.hypot(r, h), slantText: ({ r, h }) => `s = √(${r}² + ${h}²)`,
    vol: ({ r, h }) => [Math.PI * r * r * h / 3, '⅓πr²h', `⅓ × ${PI} × ${r}² × ${h}`], area: ({ r, h }, s) => [Math.PI * r * (r + s), 'πr² + πrs', `${PI} × ${r}² + ${PI} × ${r} × ${round(s)}`] },
  pyramid: { name: 'Square pyramid', dims: { b: ['Base', 4], h: ['Height', 5] },
    make: ({ b, h }) => ({ ...pyramid([[-b / 2, -b / 2, 0], [b / 2, -b / 2, 0], [b / 2, b / 2, 0], [-b / 2, b / 2, 0]], [0, 0, h]), marks: [['b', 0, 1, { face: 1 }], ['h', [0, 0, 0], 4, { inner: true }], ['s', [0, -b / 2, 0], 4, { face: 1, net: true, drop: true }]] }),
    slant: ({ b, h }) => Math.hypot(b / 2, h), slantText: ({ b, h }) => `s = √(${round(b / 2)}² + ${h}²)`,
    vol: ({ b, h }) => [b * b * h / 3, '⅓b²h', `⅓ × ${b}² × ${h}`], area: ({ b, h }, s) => [b * b + 2 * b * s, 'b² + 2bs', `${b}² + 2 × ${b} × ${round(s)}`] },
  tetra: { name: 'Tetrahedron', dims: { a: ['Edge', 5] }, make: ({ a }) => ({ ...pyramid(ring(3, a / Math.sqrt(3), 0, -TURN * 5 / 12), [0, 0, a * Math.sqrt(2 / 3)]), marks: [['a', 0, 1, { face: 1 }]] }),
    vol: ({ a }) => [a ** 3 / (6 * Math.SQRT2), 'a³ ÷ (6√2)', `${a}³ ÷ (6√2)`], area: ({ a }) => [Math.sqrt(3) * a * a, '√3a²', `√3 × ${a}²`] },
  sphere: { name: 'Sphere', dims: { r: ['Radius', 4] }, ball: 2, vol: ({ r }) => [4 / 3 * Math.PI * r ** 3, '⁴⁄₃πr³', `⁴⁄₃ × ${PI} × ${r}³`], area: ({ r }) => [4 * Math.PI * r * r, '4πr²', `4 × ${PI} × ${r}²`] },
  hemisphere: { name: 'Hemisphere', dims: { r: ['Radius', 4] }, ball: 1, vol: ({ r }) => [2 / 3 * Math.PI * r ** 3, '⅔πr³', `⅔ × ${PI} × ${r}³`], area: ({ r }) => [3 * Math.PI * r * r, '3πr²', `3 × ${PI} × ${r}²`] },
};

// ---------- unfolding ----------

const still = p => p;
/** Turning about the line through o along unit k, by angle a. */
function turning(o, k, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return p => { const q = sub(p, o), x = cross(k, q), d = dot(k, q) * (1 - c); return [o[0] + q[0] * c + x[0] * s + k[0] * d, o[1] + q[1] * c + x[1] * s + k[1] * d, o[2] + q[2] * c + x[2] * s + k[2] * d]; };
}
const built = new Map();
/** Corners, faces with outward normals, hinges and drawn edges. Kept, because it is needed for every frame. */
export function solid(kind, dims) {
  const key = kind + JSON.stringify(dims);
  if (built.has(key)) return built.get(key);
  const m = SOLIDS[kind].make(dims), mid = m.v.reduce(add).map(x => x / m.v.length);
  const group = m.f.map((_, i) => { const g = (m.round ?? []).findIndex(r => r.includes(i)); return g < 0 ? i : -1 - g; });
  m.normal = m.f.map(f => { const n = unit(cross(sub(m.v[f[1]], m.v[f[0]]), sub(m.v[f[2]], m.v[f[1]]))); return dot(n, sub(m.v[f[0]], mid)) < 0 ? n.map(x => -x) : n; });
  const pairs = new Map();
  m.f.forEach((f, i) => f.forEach((a, k) => { const b = f[(k + 1) % f.length], e = [Math.min(a, b), Math.max(a, b)].join(); pairs.set(e, [...(pairs.get(e) ?? []), i]); }));
  const joined = new Set(m.tree.map(([a, b]) => [Math.min(a, b), Math.max(a, b)].join()));
  m.edges = [...pairs].map(([e, [i, j]]) => ({ a: +e.split(',')[0], b: +e.split(',')[1], i, j, smooth: group[i] === group[j], cut: !joined.has([Math.min(i, j), Math.max(i, j)].join()) }));
  const kids = new Map(); m.tree.forEach(([c, p]) => kids.set(p, [...(kids.get(p) ?? []), c]));
  m.hinges = []; const walk = p => (kids.get(p) ?? []).forEach(c => {
    const both = m.f[c].filter(q => m.f[p].includes(q)), n0 = m.normal[c], n1 = m.normal[p], axis = cross(n0, n1);
    m.hinges.push({ c, p, o: m.v[both[0]], k: Math.hypot(...axis) > 1e-9 ? unit(axis) : unit(sub(m.v[both[1]], m.v[both[0]])), a: Math.acos(Math.max(-1, Math.min(1, dot(n0, n1)))) });
    walk(c);
  }); walk(m.root);
  if (built.size > 40) built.clear();
  built.set(key, m); return m;
}
/** How each face moves when the shape is unfolded by t, from 0 to 1. */
export function unfolded(m, t) {
  const go = [still]; go[m.root] = still;
  if (!t) return m.f.map(() => still);
  for (const h of m.hinges) { const own = turning(h.o, h.k, h.a * t), up = go[h.p]; go[h.c] = up === still ? own : p => up(own(p)); }
  return go;
}

// ---------- drawing ----------

const W = 440, H = 340, WORK = 62;
const LIGHT = unit([-0.35, -0.75, 0.9]);
/** Turns the shape for the viewer: x to the right, y up, z towards the viewer. Angles in radians. */
const looker = ({ yaw, pitch }) => { const a = Math.cos(yaw), b = Math.sin(yaw), c = Math.cos(pitch), s = Math.sin(pitch); return ([x, y, z]) => { const u = x * a - y * b, w = x * b + y * a; return [u, z * c + w * s, z * s - w * c]; }; };
/** The turn that shows the unfolded net flat on. */
export function flatOn(m) {
  let n = m.normal[m.root]; if (n[2] < -0.5) n = n.map(x => -x);
  const pitch = Math.asin(Math.max(-1, Math.min(1, n[2])));
  return { yaw: Math.abs(n[2]) > 0.99 ? 0 : Math.atan2(-n[0], -n[1]), pitch };
}
const tint = (n, base, even = 0) => { let k = 0.72 + 0.28 * Math.max(0, dot(n, LIGHT)); k += (1 - k) * even; // a net is lit evenly
  return `#${base.map(v => Math.round(v * k).toString(16).padStart(2, '0')).join('')}`; };
const BASE = [178, 211, 248], INSIDE = [205, 224, 246];
const hull = p => {
  p = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = q => { const h = []; for (const r of q) { while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (r[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (r[0] - h.at(-2)[0]) <= 0) h.pop(); h.push(r); } return h.slice(0, -1); };
  return [...half(p), ...half(p.reverse())];
};
const trace = (c, p, close = true) => { c.beginPath(); p.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); if (close) c.closePath(); };
function mark(c, a, b, name, mid, { dash, tick } = {}) {
  if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 12) return; // end on
  if (dash) { c.save(); c.setLineDash([5, 4]); c.strokeStyle = BLUE; c.lineWidth = 1.8; trace(c, [a, b], false); c.stroke(); c.restore(); }
  let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const l = Math.hypot(nx, ny); nx /= l; ny /= l;
  const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; if ((x - mid[0]) * nx + (y - mid[1]) * ny < 0) { nx = -nx; ny = -ny; }
  const wide = widthOf(name, 15, '600') / 2, off = Math.abs(nx) * wide + Math.abs(ny) * 8 + (tick ? 5 : 7), X = x + nx * off, Y = y + ny * off;
  if (dash) { c.fillStyle = PAPER; c.globalAlpha = 0.75; c.fillRect(X - wide - 2, Y - 9, wide * 2 + 4, 18); c.globalAlpha = 1; }
  text(c, name, X, Y, { size: 15, style: '600', colour: dash ? BLUE : INK });
}

/** Of the edges as long as this one and parallel to it, the visible one furthest from the middle. */
function clearest(m, faces, [a, b], at, middle) {
  const way = sub(m.v[b], m.v[a]), long = Math.hypot(...way); let best = null, most = -1;
  for (const e of m.edges) {
    const w = sub(m.v[e.b], m.v[e.a]);
    if (Math.abs(Math.hypot(...w) - long) > 1e-6 * long || Math.hypot(...cross(w, way)) > 1e-6 * long * long || (faces[e.i].front <= 1e-6 && faces[e.j].front <= 1e-6)) continue;
    const p = at(m.v[e.a]), q = at(m.v[e.b]), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const out = Math.abs((q[0] - p[0]) * (middle[1] - p[1]) - (q[1] - p[1]) * (middle[0] - p[0])) / l + (p[1] + q[1]) * 0.01; // lower down if equal
    if (out > most) { most = out; best = [p, q]; }
  }
  return best ?? [at(m.v[a]), at(m.v[b])];
}

function paint(c, d) {
  const look = looker(d), S = SOLIDS[d.s], see = d.see, cx = W / 2, cy = H / 2;
  const tag = (name, v) => (d.labels === 'letters' ? name : `${round(v)}${d.unit ? ` ${d.unit}` : ''}`);
  if (S.ball) {
    const { r } = d.dims, half = S.ball === 1, k = 138 / r, at = p => { const q = look([p[0], p[1], p[2] - (half ? r * 0.38 : 0)]); return [cx + q[0] * k, cy - q[1] * k, q[2]]; };
    const rim = ring(72, r, 0).map(at), centre = at([0, 0, 0]);
    let outline = null;
    if (half) { const all = [...rim]; for (let i = 1; i <= 12; i++) all.push(...ring(48, r * Math.cos(i / 12 * TURN / 4), r * Math.sin(i / 12 * TURN / 4)).map(at)); outline = hull(all); trace(c, outline); } else { c.beginPath(); c.arc(cx, cy, r * k, 0, TURN); }
    c.fillStyle = tint(LIGHT, BASE); c.fill();
    const under = half && d.pitch < 0; // the flat side faces the viewer
    if (under) { trace(c, rim); c.fillStyle = tint([0, 0, -1], BASE); c.fill(); }
    c.strokeStyle = INK; c.lineWidth = 1.8;
    for (let i = 0; i < 72; i++) {
      const a = rim[i], b = rim[(i + 1) % 72], hidden = !under && (a[2] + b[2]) / 2 < centre[2] - 1e-9;
      if (hidden && (!see || i % 3 === 2)) continue;
      c.globalAlpha = hidden ? 0.6 : 1; c.lineWidth = half && !hidden ? 1.8 : 1.2; trace(c, [a, b], false); c.stroke();
    }
    c.globalAlpha = 1; c.lineWidth = 1.8;
    if (half) trace(c, outline); else { c.beginPath(); c.arc(cx, cy, r * k, 0, TURN); }
    c.stroke();
    if (d.labels !== 'off') { c.fillStyle = BLUE; c.beginPath(); c.arc(centre[0], centre[1], 3, 0, 7); c.fill(); mark(c, centre, at([r * Math.cos(d.yaw), -r * Math.sin(d.yaw), 0]), tag('r', r), [centre[0], centre[1] + 40], { dash: true }); }
    return;
  }
  const m = solid(d.s, d.dims), t = d.fold, move = unfolded(m, t);
  const faces = m.f.map((f, i) => ({ i, p: f.map(q => move[i](m.v[q])) }));
  // Centred and sized by what is showing, but the same however it is turned.
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const f of faces) for (const p of f.p) { lo = lo.map((v, k) => Math.min(v, p[k])); hi = hi.map((v, k) => Math.max(v, p[k])); }
  const mid = add(lo, hi).map(v => v / 2); let far = 0, sideways = 0, upward = 0;
  const flat = looker(flatOn(m));
  for (const f of faces) for (const p of f.p) { const q = sub(p, mid); far = Math.max(far, Math.hypot(...q)); const w = flat(q); sideways = Math.max(sideways, Math.abs(w[0])); upward = Math.max(upward, Math.abs(w[1])); }
  const solidK = (H / 2 - 22) / far, netK = Math.min((W / 2 - 30) / sideways, (H / 2 - 26) / upward), k = solidK + (Math.min(netK, solidK * 1.6) - solidK) * t;
  const at = p => { const q = look(sub(p, mid)); return [cx + q[0] * k, cy - q[1] * k, q[2]]; };
  const facing = i => { const f = m.f[i], n = sub(move[i](add(m.v[f[0]], m.normal[i])), move[i](m.v[f[0]])); return { n, front: look(n)[2] }; };
  for (const f of faces) { f.q = f.p.map(at); f.z = f.q.reduce((a, q) => a + q[2], 0) / f.q.length; Object.assign(f, facing(f.i)); }
  const shown = t ? [...faces].sort((a, b) => a.z - b.z) : faces.filter(f => f.front > 1e-6);
  const edge = (a, b, w = 1.8) => { c.strokeStyle = INK; c.lineWidth = w; trace(c, [a, b], false); c.stroke(); };
  const mine = t ? m.f.map(() => []) : null;
  if (t) for (const e of m.edges) if (!e.smooth || e.cut) { mine[e.i].push(e); mine[e.j].push(e); }
  for (const f of shown) {
    trace(c, f.q); const colour = c.fillStyle = tint(f.front > 0 ? f.n : f.n.map(x => -x), f.front > 0 ? BASE : INSIDE, t);
    if (t && see && !m.round) c.globalAlpha = 0.86;
    c.fill(); c.globalAlpha = 1;
    if (m.round) { c.strokeStyle = colour; c.lineWidth = 0.7; c.stroke(); } // hides the joins in a curved side
    if (t) for (const e of mine[f.i]) edge(at(move[f.i](m.v[e.a])), at(move[f.i](m.v[e.b])));
  }
  if (!t) {
    const p = m.v.map(at);
    const hard = m.edges.filter(e => !e.smooth), back = e => faces[e.i].front <= 1e-6 && faces[e.j].front <= 1e-6;
    if (see) { c.globalAlpha = 0.65; hard.forEach((e, i) => { if (!back(e) || (m.round && i % 3 === 2)) return; if (!m.round) c.setLineDash([6, 5]); edge(p[e.a], p[e.b], 1.4); c.setLineDash([]); }); c.globalAlpha = 1; }
    for (const e of hard) if (!back(e)) edge(p[e.a], p[e.b]);
    if (m.round) { trace(c, hull(p)); c.strokeStyle = INK; c.lineWidth = 1.8; c.stroke(); }
  }
  if (d.labels === 'off') return;
  const values = { ...d.dims, s: d.dims.s ?? S.slant?.(d.dims), '2πr': TURN * (d.dims.r ?? 0) }, middle = at(mid), spot = q => (Array.isArray(q) ? q : m.v[q]);
  for (const [name, a, b, how] of m.marks) {
    if ((how.net && t < 0.98) || (how.inner && t)) continue;
    const fa = how.inner ? still : move[how.face], fb = how.inner ? still : move[how.face2 ?? how.face];
    let pa = at(fa(spot(a))), pb = at(fb(spot(b)));
    if (!t && !how.inner && !how.net && !Array.isArray(a)) [pa, pb] = clearest(m, faces, [a, b], at, middle);
    if (name === '2πr') pb = pb.map((v, i) => pa[i] + (v - pa[i]) * 0.34); // beside the circle, not on it
    const f = !how.inner && faces[how.face], away = how.face === undefined || t < 0.02 ? middle : [f.q.reduce((s, q) => s + q[0], 0) / f.q.length, f.q.reduce((s, q) => s + q[1], 0) / f.q.length];
    if (how.drop && !t && f.front <= 0) continue;
    mark(c, pa, pb, tag(name, values[name]), name === 'r' ? [pa[0], pa[1] + 40] : name === '2πr' ? middle : how.drop ? [pa[0] - 40, (pa[1] + pb[1]) / 2] : away, { dash: how.inner || how.drop || name === 'r' });
  }
}
function working(c, d, y) {
  const S = SOLIDS[d.s], u = d.unit, s = S.slant?.(d.dims), put = (name, [v, letters, numbers], power, at) => {
    const all = `${name} = ${letters} = ${numbers} = ${round(v)}${u ? ` ${u}${power}` : ''}`, size = Math.min(15, 15 * (W - 20) / widthOf(all, 15));
    text(c, all, 12, at, { size, align: 'left' });
  };
  put('Volume', S.vol(d.dims, s), '³', y + 16);
  if (s) text(c, `${S.slantText(d.dims)} = ${round(s)}${u ? ` ${u}` : ''}`, 12, y + 42, { size: 15, align: 'left' });
  put('Surface area', S.area(d.dims, s), '²', y + (s ? 68 : 42));
}
const size = d => ({ w: W, h: H + (d.work ? WORK + (SOLIDS[d.s].slant ? 26 : 0) : 0) });
const all = (c, d) => { paint(c, d); if (d.work) working(c, d, H); };

const START = { yaw: -0.5, pitch: 0.36 };
let kept = { s: 'cuboid', dims: { l: 6, b: 4, h: 3 }, ...START, fold: 0, see: true, labels: 'numbers', work: false, unit: 'cm' };
export function open(app, item) {
  const d = item ? structuredClone(item.d) : kept; if (item) kept = d;
  let b, run = 0;
  const kinds = app.make('div', { className: 'bits', role: 'group', 'aria-label': 'Shape' }), sizes = app.make('div', { className: 'fields two' });
  const slider = app.make('input', { type: 'range', min: 0, max: 100, step: 1, value: d.fold * 100, 'aria-label': 'Unfold' });
  const foldTo = (to, hold) => { // the view swings round so that the finished net is seen flat on
    const m = solid(d.s, d.dims), end = flatOn(m), from = d.fold, k = to > from ? (to - from) / (1 - from) : from ? (from - to) / from : 0, aim = to > from ? end : START;
    let turn = aim.yaw - d.yaw; turn -= Math.round(turn / TURN) * TURN;
    d.yaw += turn * k; d.pitch += (aim.pitch - d.pitch) * k; d.fold = to;
    if (!hold) slider.value = to * 100;
  };
  slider.addEventListener('input', () => { run++; foldTo(slider.value / 100, true); b.later(); });
  const glide = to => { const mine = ++run, from = d.fold; animate(b, 1100, t => { if (mine !== run) return; const e = t * t * (3 - 2 * t); foldTo(from + (to - from) * e); b.draw(); }); };
  const foldRow = app.make('div', { className: 'bits' }, app.make('button', { textContent: 'Solid', press: () => glide(0) }), slider, app.make('button', { textContent: 'Net', press: () => glide(1) }));
  const fill = () => {
    kinds.replaceChildren(...Object.entries(SOLIDS).map(([k, q]) => app.make('button', { textContent: q.name, 'aria-pressed': k === d.s, press: () => {
      if (k === d.s) return;
      run++; d.s = k; d.dims = Object.fromEntries(Object.entries(q.dims).map(([n, [, v]]) => [n, v])); Object.assign(d, START, { fold: 0 }); slider.value = 0; fill(); b.draw();
    } })));
    foldRow.hidden = !!SOLIDS[d.s].ball;
    sizes.replaceChildren(...Object.entries(SOLIDS[d.s].dims).map(([k, [name]]) => {
      const input = app.make('input', { type: 'text', inputMode: 'decimal', autocomplete: 'off', enterKeyHint: 'done', value: d.dims[k], 'aria-label': name });
      input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); });
      input.addEventListener('input', () => { const v = Number(input.value.replace(',', '.')); if (v > 0 && v < 1e5) { d.dims = { ...d.dims, [k]: v }; b.say(); b.draw(); } else b.say(`${name} must be a number above 0.`, true); });
      return app.make('label', {}, app.make('span', { textContent: name }), input);
    }));
  };
  fill();
  b = bench(app, {
    id: 'solids', title: '3D shapes', w: 484, item, size: () => size(d), paint: c => all(c, d),
    put: () => ({ t: 'w', kind: 'solids', d: structuredClone(d), ...size(d) }),
    controls: [
      kinds, foldRow, sizes,
      bits(app, ...choice(app, [['numbers', 'Lengths'], ['letters', 'Letters'], ['off', 'No labels']], () => d.labels, v => { d.labels = v; b.draw(); }).childNodes, ...choice(app, [['mm', 'mm'], ['cm', 'cm'], ['m', 'm']], () => d.unit, v => { d.unit = v; b.draw(); }).childNodes),
      bits(app, toggle(app, 'Hidden edges', () => d.see, v => { d.see = v; b.draw(); }), toggle(app, 'Volume and surface area', () => d.work, v => { d.work = v; b.draw(); })),
    ],
  });
  let last;
  drag(b.canvas, {
    start(e) { run++; last = [e.clientX, e.clientY]; },
    move(e) {
      d.yaw += (e.clientX - last[0]) * 0.011; d.pitch = Math.max(-TURN / 4, Math.min(TURN / 4, d.pitch + (e.clientY - last[1]) * 0.011));
      last = [e.clientX, e.clientY]; b.later();
    },
  });
}
export const edit = (item, app) => open(app, item);
export function draw(c, it) { fit(c, it, size(it.d), () => all(c, it.d)); }

