// Turns the app's strokes into what the two recognisers read.
// Maths reads the path of the Pencil. Words reads a small picture of each line.

/** App strokes ({ t:'s', tool, pts:[x,y,w,…] }) to lists of [x, y] points. Highlighter is left out. */
export function inkOf(items) {
  return items.filter(i => i.t === 's' && i.tool !== 'hl' && i.pts.length).map(({ pts }) => {
    const p = [];
    for (let i = 0; i < pts.length; i += 3) p.push([pts[i], pts[i + 1]]);
    return p;
  });
}

export function boxOf(stroke) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of stroke) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { x0, y0, x1, y1 };
}
const join = (a, b) => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) });

// ---------- maths ----------

const STEP = 1 / 8;
export const FEATURES = 7;

/** Must match features() in training/feat.py exactly, or accuracy collapses. */
export function mathsInput(strokes) {
  const boxes = strokes.map(boxOf);
  const sizes = boxes.map(b => Math.max(b.x1 - b.x0, b.y1 - b.y0)).sort((a, b) => a - b);
  let s = sizes[sizes.length >> 1];
  if (s <= 1e-6) s = sizes.at(-1) > 1e-6 ? sizes.at(-1) : 1;
  const all = boxes.reduce(join), cy = (all.y0 + all.y1) / 2;
  const out = [];
  let last = null;
  for (const st of strokes) {
    const p = st.map(([x, y]) => [x / s, (y - cy) / s]);
    const c = [0];
    for (let i = 1; i < p.length; i++) c.push(c[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const L = c.at(-1), n = Math.max(1, Math.ceil(L / STEP - 1e-6));
    let k = 0, prev = null;
    for (let i = 0; i <= n; i++) {
      const d = L * i / n;
      while (k < p.length - 2 && c[k + 1] < d) k++;
      const a = p[k], b = p[k + 1] ?? a, len = (c[k + 1] ?? c[k]) - c[k], f = len > 0 ? Math.min(1, (d - c[k]) / len) : 0;
      const q = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      const clip = v => Math.max(-4, Math.min(4, v));
      out.push(
        prev ? (q[0] - prev[0]) / STEP : 0, prev ? (q[1] - prev[1]) / STEP : 0,
        !prev && last ? clip(q[0] - last[0]) : 0, !prev && last ? clip(q[1] - last[1]) : 0,
        prev ? 0 : 1, i === n ? 1 : 0, q[1] * 0.5);
      prev = q;
    }
    last = prev;
  }
  return Float32Array.from(out);
}

// ---------- words ----------

/** Groups strokes into written lines. Returns [{ box, strokes }], top to bottom. */
export function linesOf(strokes) {
  const s = strokes.map(p => ({ p, b: boxOf(p) }));
  const heights = s.map(v => v.b.y1 - v.b.y0).filter(h => h > 4).sort((a, b) => a - b);
  if (!heights.length) return [];
  const H = heights[Math.floor(heights.length * 0.6)];
  // Long rules, boxes round answers and sketches are not writing.
  const writing = s.filter(v => v.b.y1 - v.b.y0 < H * 4 && v.b.x1 - v.b.x0 < H * 14 && !(v.b.x1 - v.b.x0 > H * 5 && v.b.y1 - v.b.y0 < H * 0.5));
  const flat = v => v.b.y1 - v.b.y0 < H * 0.45;
  const big = writing.filter(v => !flat(v)), small = writing.filter(flat);
  big.sort((a, b) => a.b.x0 - b.b.x0);
  const up = big.map((_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < big.length; i++) for (let j = i + 1; j < big.length; j++) {
    const a = big[i].b, b = big[j].b;
    if (b.x0 - a.x1 > H * 3) continue;
    const shared = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0), low = Math.max(H * 0.3, Math.min(a.y1 - a.y0, b.y1 - b.y0));
    const centres = Math.abs((a.y0 + a.y1) - (b.y0 + b.y1)) / 2;
    if (shared > low * 0.5 && centres < H * 0.75) up[root(j)] = root(i);
  }
  const groups = new Map();
  big.forEach((v, i) => { const r = root(i); groups.has(r) ? groups.get(r).push(v) : groups.set(r, [v]); });
  const lines = [...groups.values()].map(g => ({ g, box: g.map(v => v.b).reduce(join) }));
  for (const v of small) { // dots, dashes and the bars of t join the nearest line
    const x = (v.b.x0 + v.b.x1) / 2, y = (v.b.y0 + v.b.y1) / 2;
    let best = null, far = H * 1.2;
    for (const l of lines) for (const o of l.g) {
      const d = Math.hypot(Math.max(o.b.x0 - x, 0, x - o.b.x1), Math.max(o.b.y0 - y, 0, y - o.b.y1));
      if (d < far) { far = d; best = l; }
    }
    if (best) best.extra = [...(best.extra ?? []), v];
  }
  return lines.map(l => {
    const all = [...l.g, ...(l.extra ?? [])];
    return { strokes: all.map(v => v.p), box: all.map(v => v.b).reduce(join) };
  }).sort((a, b) => a.box.y0 - b.box.y0 || a.box.x0 - b.box.x0);
}

export const LINE_H = 48;
/** Draws a line of writing 48 pixels high, dark on white. Returns the picture and how it maps to the page. */
export function linePicture({ strokes, box }) {
  const h = Math.max(box.y1 - box.y0, 6), pad = h * 0.12, k = LINE_H / (h + pad * 2);
  const w = Math.max(32, Math.ceil((box.x1 - box.x0 + pad * 2) * k)), ink = new Float32Array(w * LINE_H);
  const r = 1.15;
  for (const st of strokes) {
    const p = st.map(([x, y]) => [(x - box.x0 + pad) * k, (y - box.y0 + pad) * k]);
    for (let i = 0; i < Math.max(1, p.length - 1); i++) {
      const [ax, ay] = p[i], [bx, by] = p[i + 1] ?? p[i], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1e-9;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - 2)), x1 = Math.min(w - 1, Math.ceil(Math.max(ax, bx) + 2));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by) - 2)), y1 = Math.min(LINE_H - 1, Math.ceil(Math.max(ay, by) + 2));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5 - ax, py = y + 0.5 - ay, f = Math.max(0, Math.min(1, (px * dx + py * dy) / l2));
        const a = Math.max(0, Math.min(1, r + 0.5 - Math.hypot(px - f * dx, py - f * dy)));
        if (a > ink[y * w + x]) ink[y * w + x] = a;
      }
    }
  }
  const data = new Float32Array(3 * w * LINE_H);
  for (let c = 0; c < 3; c++) for (let i = 0; i < ink.length; i++) data[c * ink.length + i] = 1 - 1.8 * ink[i];
  return { data, w, x: px => box.x0 - pad + px / k };
}
