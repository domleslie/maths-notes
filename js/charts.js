// Statistics charts. A chart is a graph item with extra fields:
//   { …, chart:'bar'|'hist'|'pie'|'box'|'scatter', a, b, xl, yl, fit? }
// a and b hold exactly what was typed; xl and yl are the axis names.

const BLUE = '#257de0', INK = '#1f2a37', QUIET = '#5b6876', GRID = '#dbe3eb';
const SLICES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];

export const CHARTS = {
  bar: {
    name: 'Bar chart', w: 460, h: 320, a: 'Walk, Bus, Car, Bike', b: '12, 9, 6, 4', xl: '', yl: 'Frequency',
    fields: [['a', 'Labels'], ['b', 'Values'], ['xl', 'Across'], ['yl', 'Up']],
  },
  hist: {
    name: 'Histogram', w: 460, h: 320, a: '3 5 6 7 8 8 9 11 12 12 13 14 14 15 17 18 21 23', b: '5', xl: 'Marks', yl: 'Frequency',
    fields: [['a', 'Data'], ['b', 'Class width'], ['xl', 'Across'], ['yl', 'Up']],
  },
  pie: { name: 'Pie chart', w: 380, h: 300, a: 'Walk, Bus, Car, Bike', b: '12, 9, 6, 4', fields: [['a', 'Labels'], ['b', 'Values']] },
  box: {
    name: 'Box and whisker', w: 520, h: 190, a: '3 5 6 7 8 9 11 12 14 18', b: '', xl: 'Marks',
    fields: [['a', 'Data'], ['b', 'Second set'], ['xl', 'Across']],
    tip: 'Type the raw data. The five numbers are worked out for you. Quartiles are the medians of the lower and upper halves.',
  },
  scatter: {
    name: 'Scatter plot', w: 440, h: 360, a: '1 2 3 4 5 6 7 8', b: '3 4 4 6 7 7 9 10', xl: 'x', yl: 'y', fit: true,
    fields: [['a', 'x values'], ['b', 'y values'], ['xl', 'Across'], ['yl', 'Up']],
  },
};

/** Numbers separated by spaces, commas or semicolons. With semicolons, 3,5 means 3.5. */
export function numbers(s) {
  const parts = s.includes(';') ? s.replace(/,/g, '.').split(/[\s;]+/) : s.split(/[\s,]+/);
  return parts.filter(Boolean).map(p => Number(p.replace(/[−–]/g, '-'))).filter(Number.isFinite);
}
const words = s => s.split(/[,;]/).map(w => w.trim());
const show = v => String(+v.toFixed(2)).replace('-', '−');

function niceStep(span, count) {
  const raw = span / count || 1, p = 10 ** Math.floor(Math.log10(raw)), f = raw / p;
  return p * (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10);
}
function axis(lo, hi, count) {
  if (lo === hi) hi = lo + 1;
  const step = niceStep(hi - lo, count);
  return { lo: Math.floor(lo / step + 1e-9) * step, hi: Math.ceil(hi / step - 1e-9) * step, step };
}
const marks = ({ lo, hi, step }) => Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step);

const median = v => { const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
export function fiveNumbers(data) {
  const v = [...data].sort((a, b) => a - b), n = v.length;
  if (!n) return null;
  if (n === 1) return [v[0], v[0], v[0], v[0], v[0]];
  return [v[0], median(v.slice(0, n >> 1)), median(v), median(v.slice(Math.ceil(n / 2))), v[n - 1]];
}
export function bestFit(xs, ys) {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return null;
  let mx = 0, my = 0, sxy = 0, sxx = 0;
  for (let i = 0; i < n; i++) { mx += xs[i] / n; my += ys[i] / n; }
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; }
  return sxx ? { b: sxy / sxx, a: my - (sxy / sxx) * mx } : null;
}
export function classes(data, width) {
  if (!data.length) return [];
  const w = width > 0 ? width : niceStep(Math.max(...data) - Math.min(...data), 6);
  const from = Math.floor(Math.min(...data) / w + 1e-9), to = Math.floor(Math.max(...data) / w + 1e-9);
  if (to - from > 60) return [];
  const out = Array.from({ length: to - from + 1 }, (_, i) => ({ x0: (from + i) * w, x1: (from + i + 1) * w, n: 0 }));
  for (const v of data) out[Math.floor(v / w + 1e-9) - from].n++;
  return out;
}

const font = (size, style = '') => `${style} ${size}px -apple-system, system-ui, sans-serif`;

function text(c, s, x, y, align = 'center', base = 'middle', colour = INK, size = 13) {
  c.font = font(size); c.textAlign = align; c.textBaseline = base; c.fillStyle = colour; c.fillText(s, x, y);
}
function clipped(c, s, room, size = 13) {
  c.font = font(size);
  if (c.measureText(s).width <= room) return s;
  while (s.length > 1 && c.measureText(s + '…').width > room) s = s.slice(0, -1);
  return s + '…';
}
function line(c, x0, y0, x1, y1, colour = INK, w = 1.5) {
  c.strokeStyle = colour; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
}

/** Upright axis with numbers and faint lines. Returns the drawing area and y position function. */
function frame(c, g, ax) {
  c.font = font(13);
  const numbersW = Math.max(...marks(ax).map(v => c.measureText(show(v)).width));
  const L = g.x + 12 + (g.yl ? 20 : 0) + numbersW + 8, R = g.x + g.w - 16;
  const T = g.y + 18, B = g.y + g.h - 32 - (g.xl ? 20 : 0);
  const Y = v => B - ((v - ax.lo) / (ax.hi - ax.lo)) * (B - T);
  for (const v of marks(ax)) { line(c, L, Y(v), R, Y(v), GRID, 1); text(c, show(v), L - 8, Y(v), 'right', 'middle', QUIET); }
  if (g.xl) text(c, clipped(c, g.xl, R - L), (L + R) / 2, g.y + g.h - 12);
  if (g.yl) {
    c.save(); c.translate(g.x + 14, (T + B) / 2); c.rotate(-Math.PI / 2);
    text(c, clipped(c, g.yl, B - T), 0, 0); c.restore();
  }
  return { L, R, T, B, Y };
}

function bars(c, rects, base) {
  c.fillStyle = BLUE;
  for (const [x, y, w] of rects) {
    const h = base - y, r = Math.min(4, Math.abs(h), w / 2);
    if (!h) continue;
    c.beginPath(); c.roundRect(x, Math.min(y, base), w, Math.abs(h), h > 0 ? [r, r, 0, 0] : [0, 0, r, r]); c.fill();
  }
}

const draw = {
  bar(c, g) {
    const names = words(g.a), v = numbers(g.b), n = Math.max(names.length, v.length, 1);
    const f = frame(c, g, axis(Math.min(0, ...v), Math.max(0, ...v) || 10, 5)), slot = (f.R - f.L) / n, w = Math.min(slot * 0.66, 72);
    const rects = v.map((q, i) => [f.L + slot * (i + 0.5) - w / 2, f.Y(q), w]);
    bars(c, rects, f.Y(0));
    line(c, f.L, f.Y(0), f.R, f.Y(0));
    names.forEach((s, i) => text(c, clipped(c, s, slot - 6), f.L + slot * (i + 0.5), f.B + 10, 'center', 'top'));
  },
  hist(c, g) {
    const k = classes(numbers(g.a), numbers(g.b)[0]);
    const f = frame(c, g, axis(0, Math.max(1, ...k.map(q => q.n)), Math.min(5, Math.max(1, ...k.map(q => q.n)))));
    if (k.length) {
      const X = v => f.L + ((v - k[0].x0) / (k.at(-1).x1 - k[0].x0)) * (f.R - f.L);
      bars(c, k.map(q => [X(q.x0) + 0.75, f.Y(q.n), X(q.x1) - X(q.x0) - 1.5]), f.B);
      const edges = [k[0].x0, ...k.map(q => q.x1)], every = Math.ceil(edges.length * 34 / (f.R - f.L));
      edges.forEach((v, i) => { line(c, X(v), f.B, X(v), f.B + 5); if (i % every === 0) text(c, show(v), X(v), f.B + 9, 'center', 'top', QUIET); });
    }
    line(c, f.L, f.B, f.R, f.B);
  },
  pie(c, g) {
    const names = words(g.a), v = numbers(g.b).map(q => Math.max(0, q)), sum = v.reduce((a, b) => a + b, 0);
    const cx = g.x + g.w / 2, cy = g.y + g.h / 2, r = Math.max(30, Math.min(g.w / 2 - 84, g.h / 2 - 26));
    if (!sum) { c.strokeStyle = INK; c.lineWidth = 1.5; c.beginPath(); c.arc(cx, cy, r, 0, 7); c.stroke(); return; }
    let a = -Math.PI / 2;
    // Past eight slices the colours would repeat, so the rest are left white with an outline.
    v.forEach((q, i) => {
      if (!q) return;
      const b = a + (q / sum) * Math.PI * 2, m = (a + b) / 2, side = Math.cos(m);
      c.beginPath(); if (q < sum) c.moveTo(cx, cy); c.arc(cx, cy, r, a, b); c.closePath();
      c.fillStyle = SLICES[i] ?? '#fff'; c.fill();
      c.strokeStyle = i < SLICES.length ? '#fff' : QUIET; c.lineWidth = 2; c.stroke();
      const x = cx + Math.cos(m) * (r + 9), y = cy + Math.sin(m) * (r + 13), room = side > 0 ? g.x + g.w - x : x - g.x;
      const align = Math.abs(side) < 0.2 ? 'center' : side > 0 ? 'left' : 'right';
      const label = `${names[i] ?? ''} ${show(100 * q / sum)}%`.trim();
      text(c, clipped(c, label, align === 'center' ? g.w : room), x, y, align);
      a = b;
    });
  },
  box(c, g) {
    const sets = [g.a, g.b].map(s => fiveNumbers(numbers(s))).filter(Boolean);
    const all = sets.flat(), ax = axis(Math.min(...all, all.length ? Infinity : 0), Math.max(...all, all.length ? -Infinity : 10), 8);
    const L = g.x + 22, R = g.x + g.w - 22, B = g.y + g.h - 30 - (g.xl ? 20 : 0), T = g.y + 8;
    const X = v => L + ((v - ax.lo) / (ax.hi - ax.lo)) * (R - L);
    line(c, L - 8, B, R + 8, B);
    for (const v of marks(ax)) { line(c, X(v), B - 4, X(v), B + 4); text(c, show(v), X(v), B + 9, 'center', 'top', QUIET); }
    if (g.xl) text(c, clipped(c, g.xl, R - L), (L + R) / 2, g.y + g.h - 11);
    const slot = (B - 10 - T) / Math.max(1, sets.length);
    sets.forEach((s, i) => {
      const h = Math.min(46, slot - 26), y0 = T + slot * i + 20, m = y0 + h / 2;
      line(c, X(s[0]), m, X(s[1]), m); line(c, X(s[3]), m, X(s[4]), m);
      for (const v of [s[0], s[4]]) line(c, X(v), m - h / 4, X(v), m + h / 4);
      c.fillStyle = '#cce3fd'; c.fillRect(X(s[1]), y0, X(s[3]) - X(s[1]), h);
      c.strokeStyle = INK; c.lineWidth = 1.5; c.strokeRect(X(s[1]), y0, X(s[3]) - X(s[1]), h);
      line(c, X(s[2]), y0, X(s[2]), y0 + h, INK, 2.6);
      let end = -Infinity;
      for (const v of s) { // skip a number that would sit on top of the one before
        c.font = font(12); const w = c.measureText(show(v)).width / 2;
        if (X(v) - w > end + 4) { text(c, show(v), X(v), y0 - 9, 'center', 'middle', INK, 12); end = X(v) + w; }
      }
    });
  },
  scatter(c, g) {
    const xs = numbers(g.a), ys = numbers(g.b), n = Math.min(xs.length, ys.length);
    const px = xs.slice(0, n), py = ys.slice(0, n);
    const ax = axis(Math.min(0, ...px), Math.max(1, ...px), 8), f = frame(c, g, axis(Math.min(0, ...py), Math.max(1, ...py), 6));
    const X = v => f.L + ((v - ax.lo) / (ax.hi - ax.lo)) * (f.R - f.L);
    for (const v of marks(ax)) { line(c, X(v), f.T, X(v), f.B, GRID, 1); text(c, show(v), X(v), f.B + 9, 'center', 'top', QUIET); }
    line(c, f.L, f.Y(0), f.R, f.Y(0)); line(c, X(0), f.T, X(0), f.B);
    const fit = g.fit && bestFit(px, py);
    if (fit) {
      c.save(); c.beginPath(); c.rect(f.L, f.T, f.R - f.L, f.B - f.T); c.clip();
      line(c, X(ax.lo), f.Y(fit.a + fit.b * ax.lo), X(ax.hi), f.Y(fit.a + fit.b * ax.hi), '#cf2f2f', 2);
      c.restore();
      const eq = `y = ${show(fit.b)}x ${fit.a < 0 ? '−' : '+'} ${show(Math.abs(fit.a))}`;
      c.font = font(13); const w = c.measureText(eq).width;
      c.fillStyle = '#fff'; c.fillRect(f.L + 8, f.T + 3, w + 8, 19);
      text(c, eq, f.L + 12, f.T + 13, 'left');
    }
    for (let i = 0; i < n; i++) {
      c.beginPath(); c.arc(X(px[i]), f.Y(py[i]), 4.5, 0, 7);
      c.fillStyle = BLUE; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.stroke();
    }
  },
};

export function drawChart(c, g) {
  c.save(); c.lineCap = 'butt';
  c.fillStyle = '#fff'; c.fillRect(g.x, g.y, g.w, g.h);
  draw[g.chart](c, g);
  c.restore();
}
