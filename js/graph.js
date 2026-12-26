import { parseFormula } from './formula.js';
import { uid } from './geometry.js';
import { CHARTS, drawChart } from './charts.js';

// graph: { id, t:'g', x, y, w, h, x0, x1, xs, y0, y1, ys, even, deg?, line?, fns:[{ e, c }], vars?:{ a: 1 } }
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
