import { parseFormula } from './formula.js';
import { uid } from './geometry.js';
import { CHARTS, drawChart } from './charts.js';
import { zeros, turns, slope, area, show, pair, lineText } from './analyse.js';

// graph: { id, t:'g', x, y, w, h, x0, x1, xs, y0, y1, ys, even, deg?, line?, fns:[{ e, c }], vars?:{ a: 1 } }
//   marks?:{ roots, turns, cross, yint }: points to point at; tan?:{ x, i }: tangent to function i; area?:{ a, b, i, how }: shading
//   dots?:[{ x, y, c }]: points from a table of values
//   xs, ys: spacing of the numbers; even: x and y units are the same size; line: number line

export const PRESETS = {
  four: { name: 'Four quadrants', x0: -10, x1: 10, xs: 2, y0: -10, y1: 10, ys: 2, even: true },
  small: { name: 'Small, −5 to 5', x0: -5, x1: 5, xs: 1, y0: -5, y1: 5, ys: 1, even: true },
  first: { name: 'First quadrant', x0: 0, x1: 10, xs: 1, y0: 0, y1: 10, ys: 1, even: true },
  trig: { name: 'Trig, in degrees', x0: -360, x1: 360, xs: 90, y0: -2, y1: 2, ys: 1, deg: true },
  line: { name: 'Number line', x0: -10, x1: 10, xs: 1, y0: -1, y1: 1, ys: 1, line: true },
};
const DEFAULT_W = { four: 480, small: 400, first: 440, trig: 760, line: 720 };
const PAD = { l: 14, r: 26, t: 26, b: 14 };

function placeChart(key, a, b) {
  const { a: da, b: db, xl, yl, fit, w: dw, h: dh } = CHARTS[key];
  let w = Math.abs(b[0] - a[0]), h = Math.abs(b[1] - a[1]), x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]);
  if (Math.max(w, h) < 30) { w = dw; h = dh; x = a[0] - w / 2; y = a[1] - h / 2; }
  return { id: uid(), t: 'g', chart: key, x, y, w: Math.max(w, 220), h: Math.max(h, key === 'box' ? 130 : 180), a: da, b: db, xl, yl, fit };
}

export function placeGraph(key, a, b) {
  if (key in CHARTS) return placeChart(key, a, b);
  const { name, ...p } = PRESETS[key];
  let w = Math.abs(b[0] - a[0]), h = Math.abs(b[1] - a[1]);
  const tapped = Math.max(w, h) < 30;
  if (tapped) { w = DEFAULT_W[key]; h = p.even ? w : w * 0.42; }
  if (p.even) w = h = Math.max(w, h, 160);
  w = Math.max(w, 160); h = Math.max(h, 120);
  if (p.line) h = 64;
  const x = tapped ? a[0] - w / 2 : b[0] < a[0] ? a[0] - w : a[0];
  const y = tapped ? a[1] - h / 2 : b[1] < a[1] ? a[1] - h : a[1];
  return { id: uid(), t: 'g', x, y, w, h, ...p, fns: [] };
}

/** Converts between page position and graph coordinates. */
export function scales(g) {
  const L = g.x + PAD.l, R = g.x + g.w - PAD.r, T = g.y + PAD.t, B = g.y + g.h - PAD.b;
  let kx = (R - L) / (g.x1 - g.x0), ky = (B - T) / (g.y1 - g.y0), l = L, b = B;
  if (g.even) {
    kx = ky = Math.min(kx, ky);
    l = (L + R - kx * (g.x1 - g.x0)) / 2; b = (T + B + ky * (g.y1 - g.y0)) / 2;
  }
  return {
    X: v => l + (v - g.x0) * kx, Y: v => b - (v - g.y0) * ky,
    U: x => g.x0 + (x - l) / kx, V: y => g.y0 + (b - y) / ky, kx, ky,
  };
}

const parsed = new Map();
function formula(e, deg, values) {
  // With letters in it, a formula depends on the graph's sliders.
  if (values) { try { const p = parseFormula(e, deg, values); if (p.letters.length) return p; } catch { return null; } }
  const k = deg + e;
  if (!parsed.has(k)) { let r = null; try { r = parseFormula(e, deg); } catch { /* shown in the panel */ } parsed.set(k, r); }
  return parsed.get(k);
}

const nice = v => String(+v.toFixed(6)).replace('-', '−');

export function* ticks(from, to, step) {
  for (let i = Math.ceil(from / step - 1e-9); i * step <= to + step * 1e-6; i++) yield i * step;
}

export function drawGraph(ctx, g) {
  if (g.chart) return drawChart(ctx, g);
  const { X, Y, kx, ky } = scales(g);
  const l = X(g.x0), r = X(g.x1), t = Y(g.y1), b = Y(g.y0);
  const ax = Math.min(Math.max(0, g.x0), g.x1), ay = Math.min(Math.max(0, g.y0), g.y1);
  const ink = '#1f2a37';
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';

  if (!g.line) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(l, t, r - l, b - t);
    const lines = (sx, sy, style) => {
      if (kx * sx < 5 || ky * sy < 5) return;
      ctx.beginPath();
      for (const v of ticks(g.x0, g.x1, sx)) { ctx.moveTo(X(v), t); ctx.lineTo(X(v), b); }
      for (const v of ticks(g.y0, g.y1, sy)) { ctx.moveTo(l, Y(v)); ctx.lineTo(r, Y(v)); }
      ctx.strokeStyle = style; ctx.lineWidth = 0.8; ctx.stroke();
    };
    lines(g.xs / 2, g.ys / 2, '#e4eaf1');
    lines(g.xs, g.ys, '#c3cfdc');
  }

  // Axes with arrowheads
  ctx.strokeStyle = ctx.fillStyle = ink;
  ctx.lineWidth = 1.7;
  const head = (x, y, dx, dy) => {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - dx * 8 - dy * 4, y - dy * 8 - dx * 4);
    ctx.lineTo(x - dx * 8 + dy * 4, y - dy * 8 + dx * 4);
    ctx.fill();
  };
  ctx.beginPath();
  ctx.moveTo(g.line ? l - 10 : l, Y(ay)); ctx.lineTo(r + 8, Y(ay));
  if (!g.line) { ctx.moveTo(X(ax), b); ctx.lineTo(X(ax), t - 8); }
  ctx.stroke();
  head(r + 13, Y(ay), 1, 0);
  if (g.line) head(l - 13, Y(ay), -1, 0); else head(X(ax), t - 13, 0, -1);

  // Numbers
  const size = Math.max(8, Math.min(13, kx * g.xs * 0.42, g.line ? 99 : ky * g.ys * 0.55));
  ctx.font = `${size}px -apple-system, system-ui, sans-serif`;
  const label = (s, x, y) => {
    if (!g.line) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.strokeText(s, x, y); }
    ctx.fillText(s, x, y);
  };
  ctx.beginPath();
  for (const v of ticks(g.x0, g.x1, g.xs)) { ctx.moveTo(X(v), Y(ay) - 4); ctx.lineTo(X(v), Y(ay) + 4); }
  if (!g.line) for (const v of ticks(g.y0, g.y1, g.ys)) { ctx.moveTo(X(ax) - 4, Y(v)); ctx.lineTo(X(ax) + 4, Y(v)); }
  ctx.lineWidth = 1.2; ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  for (const v of ticks(g.x0, g.x1, g.xs)) {
    if (g.line || Math.abs(v) > 1e-9) label(nice(v) + (g.deg ? '°' : ''), X(v), Y(ay) + 6);
  }
  if (!g.line) {
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (const v of ticks(g.y0, g.y1, g.ys)) if (Math.abs(v) > 1e-9) label(nice(v), X(ax) - 6, Y(v));
    ctx.textBaseline = 'top';
    label('0', X(ax) - 5, Y(ay) + 5);
    ctx.font = 'italic 16px Georgia, serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('x', r + 14, Y(ay) - 11);
    ctx.fillText('y', X(ax) + 9, t - 13);

    // Curves
    ctx.beginPath(); ctx.rect(l, t, r - l, b - t); ctx.clip();
    shadeArea(ctx, g, X, Y, kx);
    ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    for (const { e, c } of g.fns) {
      const p = formula(e, !!g.deg, g.vars);
      if (!p) continue;
      ctx.strokeStyle = c;
      ctx.beginPath();
      if ('vertical' in p) { ctx.moveTo(X(p.vertical), t); ctx.lineTo(X(p.vertical), b); }
      else plot(ctx, p.f, g, X, Y, kx);
      ctx.stroke();
    }
    drawMarks(ctx, g, X, Y, { l, r, t, b });
  }
  ctx.restore();
}

function plot(ctx, f, g, X, Y, kx) {
  const range = g.y1 - g.y0, dx = 0.75 / kx;
  let drawing = false, last = NaN;
  for (let x = g.x0; x <= g.x1 + dx / 2; x += dx) {
    let y = f(x);
    // Break at gaps and at asymptotes, such as in tan x and 1/x.
    const jump = (last > g.y1 && y < g.y0) || (last < g.y0 && y > g.y1);
    last = y;
    if (!Number.isFinite(y)) { drawing = false; continue; }
    y = Math.max(g.y0 - range, Math.min(g.y1 + range, y));
    if (drawing && !jump) ctx.lineTo(X(x), Y(y)); else ctx.moveTo(X(x), Y(y));
    drawing = true;
  }
}

// ---------- pointing at things on a curve ----------

/** The function with this number, or null if it is a vertical line or cannot be read. */
export function curve(g, i) { const fn = g.fns[i], p = fn && formula(fn.e, !!g.deg, g.vars); return p?.f ?? null; }

const found = new WeakMap(); // graph → its points, worked out once
export function points(g) {
  if (found.has(g)) return found.get(g);
  const out = [], m = g.marks ?? {}, fs = g.fns.map(fn => ({ c: fn.c, p: formula(fn.e, !!g.deg, g.vars) })), inside = y => y >= g.y0 && y <= g.y1;
  const add = (x, y, c) => { if (Number.isFinite(y) && inside(y) && !out.some(o => Math.abs(o.x - x) < (g.x1 - g.x0) / 500 && Math.abs(o.y - y) < (g.y1 - g.y0) / 500)) out.push({ x, y, c }); };
  fs.forEach(({ c, p }, i) => {
    if (!p) return;
    if (p.f) {
      if (m.turns) for (const q of turns(p.f, g.x0, g.x1)) add(q.x, q.y, c);
      if (m.roots) for (const x of zeros(p.f, g.x0, g.x1)) add(x, 0, c);
      if (m.yint && g.x0 <= 0 && g.x1 >= 0) add(0, p.f(0), c);
    } else if (m.roots) add(p.vertical, 0, c);
    if (m.cross) for (const { p: q } of fs.slice(i + 1)) {
      if (!q || (!p.f && !q.f)) continue;
      if (p.f && q.f) for (const x of zeros(v => p.f(v) - q.f(v), g.x0, g.x1)) add(x, p.f(x), '#1f2a37');
      else { const x = p.f ? q.vertical : p.vertical; if (x >= g.x0 && x <= g.x1) add(x, (p.f ?? q.f)(x), '#1f2a37'); }
    }
  });
  found.set(g, out);
  return out;
}

/** Handles that can be dragged along the graph: [{ part, x, y }] in graph units. */
export function handles(g) {
  if (g.t !== 'g' || g.chart || g.line) return [];
  const out = [], f = g.tan && curve(g, g.tan.i ?? 0);
  if (f) { const y = f(g.tan.x); if (y >= g.y0 && y <= g.y1) out.push({ part: 'tan', x: g.tan.x, y }); }
  if (g.area && !['up', 'down'].includes(g.area.how)) for (const k of ['a', 'b']) out.push({ part: k, x: g.area[k], y: Math.min(Math.max(0, g.y0), g.y1) });
  return out;
}
/** The graph after a handle is dragged to x. */
export function dragHandle(g, part, x) {
  const step = g.xs / 20, v = Math.min(g.x1, Math.max(g.x0, +(Math.round(x / step) * step).toFixed(6)));
  return part === 'tan' ? { ...g, tan: { ...g.tan, x: v } } : { ...g, area: { ...g.area, [part]: v } };
}

function shadeArea(ctx, g, X, Y, kx) {
  const { area: s } = g, i = s?.i ?? 0, f = s && curve(g, i);
  if (!f) return;
  const half = s.how === 'up' || s.how === 'down', other = s.how === 'curve' ? curve(g, g.fns.findIndex((_, k) => k !== i && curve(g, k))) : null;
  const a = half ? g.x0 : Math.min(s.a, s.b), b = half ? g.x1 : Math.max(s.a, s.b), range = g.y1 - g.y0;
  const keep = y => Math.max(g.y0 - range, Math.min(g.y1 + range, y)), edge = half ? () => (s.how === 'up' ? g.y1 : g.y0) : other ?? (() => 0);
  const n = Math.max(2, Math.ceil((b - a) * kx / 1.5));
  ctx.save(); ctx.fillStyle = g.fns[i].c; ctx.globalAlpha = 0.2;
  ctx.beginPath();
  for (let k = 0; k < n; k++) {
    // Thin upright slices, so gaps and asymptotes need no special care.
    const x0 = a + (b - a) * k / n, x1 = a + (b - a) * (k + 1) / n, p = f(x0), q = f(x1), u = edge(x0), v = edge(x1);
    if (![p, q, u, v].every(Number.isFinite) || (p > g.y1 && q < g.y0) || (p < g.y0 && q > g.y1)) continue;
    if (half && ((s.how === 'up' && p > g.y1 && q > g.y1) || (s.how === 'down' && p < g.y0 && q < g.y0))) continue;
    ctx.moveTo(X(x0), Y(keep(p))); ctx.lineTo(X(x1) + 0.3, Y(keep(q))); ctx.lineTo(X(x1) + 0.3, Y(keep(v))); ctx.lineTo(X(x0), Y(keep(u))); ctx.closePath();
  }
  ctx.fill(); ctx.restore();
}
/** The size of the shaded area, or null if there is none to give. */
export function shadedArea(g) {
  const { area: s } = g, i = s?.i ?? 0, f = s && curve(g, i);
  if (!f || s.how === 'up' || s.how === 'down') return null;
  const other = s.how === 'curve' ? curve(g, g.fns.findIndex((_, k) => k !== i && curve(g, k))) : null;
  return area(f, other ?? (() => 0), Math.min(s.a, s.b), Math.max(s.a, s.b));
}

function drawMarks(ctx, g, X, Y, { l, r, t, b }) {
  const size = Math.max(11, Math.min(15, g.w / 30)), taken = [];
  ctx.font = `600 ${size}px -apple-system, system-ui, sans-serif`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  /** Writes next to a point, on the side where there is room. */
  const say = (s, x, y, c) => {
    const w = ctx.measureText(s).width, h = size * 1.2, m = 8;
    const spots = [[x + m, y - m - h / 2], [x - m - w, y - m - h / 2], [x + m, y + m + h / 2], [x - m - w, y + m + h / 2], [x - w / 2, y - m - h * 1.4], [x - w / 2, y + m + h * 1.4]];
    const bad = ([u, v]) => Math.max(0, l + 2 - u) * 9 + Math.max(0, u + w + 2 - r) * 9 + Math.max(0, t - v + h / 2) * 9 + Math.max(0, v + h / 2 - b) * 9
      + taken.reduce((q, o) => q + Math.max(0, Math.min(u + w, o[2]) - Math.max(u, o[0])) * Math.max(0, Math.min(v + h / 2, o[3]) - Math.max(v - h / 2, o[1])), 0);
    const [u, v] = spots.reduce((p, q) => (bad(q) < bad(p) ? q : p));
    taken.push([u, v - h / 2, u + w, v + h / 2]);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.strokeText(s, u, v);
    ctx.fillStyle = c; ctx.fillText(s, u, v);
  };
  const dot = (x, y, c, big) => {
    ctx.beginPath(); ctx.arc(x, y, big ? 7 : 4.5, 0, 7);
    ctx.fillStyle = c; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = big ? 2.4 : 1.5; ctx.stroke();
  };
  const f = g.tan && curve(g, g.tan.i ?? 0), marks = points(g);
  for (const q of [...marks, ...(g.dots ?? [])]) taken.push([X(q.x) - 5, Y(q.y) - 5, X(q.x) + 5, Y(q.y) + 5]);
  for (const q of g.dots ?? []) dot(X(q.x), Y(q.y), q.c);
  if (f) {
    const { x } = g.tan, y = f(x), m = slope(f, x);
    if (Number.isFinite(m)) {
      ctx.strokeStyle = '#d9480f'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(g.x0), Y(y + m * (g.x0 - x))); ctx.lineTo(X(g.x1), Y(y + m * (g.x1 - x))); ctx.stroke();
    }
    dot(X(x), Y(y), '#d9480f', true);
    if (y >= g.y0 && y <= g.y1 && g.tan.label !== false) say(Number.isFinite(m) ? `m = ${show(m, Math.abs(m) < 0.1 ? 4 : 2)}` : 'no tangent here', X(x), Y(y), '#d9480f');
  }
  for (const q of marks) dot(X(q.x), Y(q.y), q.c);
  for (const q of marks) say(pair(q.x, q.y, g.deg), X(q.x), Y(q.y), q.c);
  for (const h of handles(g)) if (h.part !== 'tan') {
    dot(X(h.x), Y(h.y), g.fns[g.area.i ?? 0].c, true);
  }
  const A = g.area && g.area.label !== false ? shadedArea(g) : null;
  if (A !== null && Number.isFinite(A)) {
    const mid = (g.area.a + g.area.b) / 2, k = curve(g, g.area.i ?? 0)(mid);
    say(`Area = ${show(A)}`, X(mid) - 40, Y(Math.max(g.y0, Math.min(g.y1, (Number.isFinite(k) ? k : 0) / 2))), '#1f2a37');
  }
}
/** Equation of the tangent, for the panel. */
export function tangentText(g) {
  const f = g.tan && curve(g, g.tan.i ?? 0);
  if (!f) return '';
  const y = f(g.tan.x), m = slope(f, g.tan.x);
  return Number.isFinite(m) ? `${lineText(m, y - m * g.tan.x)} at ${pair(g.tan.x, y, g.deg)}` : 'There is no single tangent at this point.';
}

/** Nearest point on a graph's grid, if (x, y) is within reach of one. */
export function snapToGraph(items, x, y, reach) {
  for (let i = items.length - 1; i >= 0; i--) {
    const g = items[i];
    if (g.t !== 'g' || g.chart || x < g.x || x > g.x + g.w || y < g.y || y > g.y + g.h) continue;
    const s = scales(g), hx = g.xs / 2, hy = g.ys / 2;
    const sx = s.X(Math.round(s.U(x) / hx) * hx);
    const sy = g.line ? s.Y(0) : s.Y(Math.round(s.V(y) / hy) * hy);
    if (Math.hypot(sx - x, sy - y) <= reach) return [sx, sy];
  }
  return [x, y];
}
