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

/** Middle stroke size, the unit everything else is measured in. */
function unit(strokes) {
  const sizes = strokes.map(boxOf).map(b => Math.max(b.x1 - b.x0, b.y1 - b.y0)).sort((a, b) => a - b), s = sizes[sizes.length >> 1];
  return s > 1e-6 ? s : sizes.at(-1) > 1e-6 ? sizes.at(-1) : 1;
}

/** Points further than tol from the line through their neighbours (Ramer, Douglas and Peucker). */
function thin(p, tol) {
  const keep = new Set([0, p.length - 1]), todo = [[0, p.length - 1]];
  while (todo.length) {
    const [i, j] = todo.pop(), [ax, ay] = p[i], dx = p[j][0] - ax, dy = p[j][1] - ay, l2 = dx * dx + dy * dy || 1e-9;
    let far = tol, at = -1;
    for (let k = i + 1; k < j; k++) {
      const f = Math.max(0, Math.min(1, ((p[k][0] - ax) * dx + (p[k][1] - ay) * dy) / l2)), d = Math.hypot(p[k][0] - ax - f * dx, p[k][1] - ay - f * dy);
      if (d > far) { far = d; at = k; }
    }
    if (at > 0) { keep.add(at); todo.push([i, at], [at, j]); }
  }
  return p.filter((_, i) => keep.has(i));
}

/**
 * iPad Safari can send the last few points a second time, so the stroke jumps back and retraces itself.
 * Two points in a row that are exactly the same as two just before give it away. App versions up to 10 saved such ink.
 */
function unrepeated(strokes) {
  const same = (a, b) => a && b && a[0] === b[0] && a[1] === b[1], recent = 40;
  const repeats = strokes.some(p => p.some((q, i) => {
    for (let k = Math.max(0, i - recent); k < i; k++) if (same(p[k], q) && same(p[k + 1], p[i + 1]) && !same(q, p[i + 1])) return true;
    return false;
  }));
  return !repeats ? strokes : strokes.map(st => {
    const p = [];
    for (const q of st) {
      let k = p.length - 1;
      while (k >= 0 && k > p.length - recent && !same(p[k], q)) k--;
      if (k >= 0 && same(p[k], q)) p.length = k + 1; else p.push(q);
    }
    return p;
  });
}

/** Drops repeated points, points that are not numbers, and specks left on top of other ink. */
export function tidied(strokes) {
  const out = unrepeated(strokes.map(st => st.filter(q => Number.isFinite(q[0]) && Number.isFinite(q[1])))).filter(p => p.length);
  if (!out.length) return out;
  const s = unit(out), speck = out.map(p => { const b = boxOf(p); return Math.max(b.x1 - b.x0, b.y1 - b.y0) < s * 0.08; });
  const touches = (p, o) => o.some(([x, y], i) => {
    const [bx, by] = o[i + 1] ?? [x, y], dx = bx - x, dy = by - y, f = Math.max(0, Math.min(1, ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy || 1e-9)));
    return Math.hypot(p[0] - x - f * dx, p[1] - y - f * dy) < s * 0.08;
  });
  const left = out.filter((p, i) => !speck[i] || !out.some((o, k) => !speck[k] && touches(p[0], o)));
  return left.length ? left : out;
}

/**
 * Takes out points that jump back along the stroke. The maths model follows the path of the
 * Pencil, so these confuse it even when they cannot be seen on the page.
 */
export function forward(strokes) {
  const s = unit(strokes);
  return strokes.map(st => {
    const p = [];
    for (const q of st) {
      // Back near a recent point after a very short trip: forget the trip.
      let trip = p.length ? Math.hypot(q[0] - p.at(-1)[0], q[1] - p.at(-1)[1]) : 0;
      for (let k = p.length - 2; k >= 0 && k > p.length - 24 && trip < s * 0.3; k--) {
        trip += Math.hypot(p[k + 1][0] - p[k][0], p[k + 1][1] - p[k][1]);
        if (trip < s * 0.3 && Math.hypot(q[0] - p[k][0], q[1] - p[k][1]) < Math.min(s * 0.04, trip * 0.35)) { p.length = k + 1; break; }
      }
      p.push(q);
    }
    return thin(p, s * 0.02);
  });
}

/** Evens out shaking, which matters most in small writing: neighbours closer than `reach` become one point. */
export function steadied(strokes, reach) {
  const r = unit(strokes) * reach;
  return strokes.map(st => {
    const out = [];
    let group = [];
    const flush = () => { if (group.length) out.push([0, 1].map(k => group.reduce((a, q) => a + q[k], 0) / group.length)); group = []; };
    for (const q of st) {
      if (group.length && Math.hypot(q[0] - group[0][0], q[1] - group[0][1]) > r) flush();
      group.push(q);
    }
    flush();
    return out;
  });
}

/** The same strokes from left to right, for writing that was added to afterwards. */
export const across = strokes => strokes.map(p => [boxOf(p), p]).sort(([a], [b]) => a.x0 + a.x1 - b.x0 - b.x1).map(v => v[1]);

const STEP = 1 / 8;
export const FEATURES = 7;

/** Must match features() in training/feat.py exactly, or accuracy collapses. */
export function mathsInput(strokes) {
  const boxes = strokes.map(boxOf);
  const s = unit(strokes);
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

/**
 * Groups strokes into lines of maths, top to bottom, keeping fractions, powers and roots whole.
 * Strokes stay in the order they were written. Returns [{ box, strokes }].
 */
export function mathsLines(strokes) {
  const s = strokes.map((p, i) => ({ p, i, b: boxOf(p) }));
  if (!s.length) return [];
  const w = v => v.b.x1 - v.b.x0, h = v => v.b.y1 - v.b.y0, tall = s.map(h).filter(x => x > 4).sort((a, b) => a - b);
  const H = tall[Math.floor(tall.length * 0.6)] ?? 12;
  const up = s.map((_, i) => i), root = i => { while (up[i] !== i) i = up[i]; return i; }, tie = (a, b) => { up[root(a.i)] = root(b.i); };
  const over = (a, b) => Math.min(a.b.x1, b.b.x1) - Math.max(a.b.x0, b.b.x0), beside = (a, b) => -over(a, b);
  const flat = v => h(v) < Math.max(H * 0.35, w(v) * 0.25), big = s.filter(v => !flat(v) && Math.max(w(v), h(v)) > H * 0.3);
  // Neighbours at about the same height.
  for (const a of big) for (const b of big) {
    if (b.i <= a.i || beside(a, b) > H * 3) continue;
    const shared = Math.min(a.b.y1, b.b.y1) - Math.max(a.b.y0, b.b.y0), low = Math.min(h(a), h(b)), mid = Math.abs(a.b.y0 + a.b.y1 - b.b.y0 - b.b.y1) / 2;
    if (shared > low * 0.45 && mid < Math.max(H * 0.8, Math.max(h(a), h(b)) * 0.55)) tie(a, b);
  }
  // A fraction bar has ink close above and below it.
  const middle = v => [(v.b.x0 + v.b.x1) / 2, (v.b.y0 + v.b.y1) / 2], barred = new Set();
  for (const r of s.filter(v => flat(v) && w(v) > H * 0.4)) {
    const [, y] = middle(r), at = s.filter(v => v !== r && middle(v)[0] > r.b.x0 - H * 0.1 && middle(v)[0] < r.b.x1 + H * 0.1);
    const near = far => [at.filter(v => !flat(v) && y - v.b.y1 > -H * 0.35 && y - v.b.y1 < far && middle(v)[1] < y), at.filter(v => !flat(v) && v.b.y0 - y > -H * 0.35 && v.b.y0 - y < far && middle(v)[1] > y)];
    const parts = ([above, below], room) => above.length && below.length
      && Math.min(...below.map(v => v.b.y0)) - Math.max(...above.map(v => v.b.y1)) < room
      && [...above, ...below].every(v => v.b.x0 > r.b.x0 - H * 0.5 && v.b.x1 < r.b.x1 + H * 0.5);
    // Two lines of working with a minus sign between them are further apart than the parts of a fraction,
    // unless the bar was written straight after what is above it and straight before what is below it.
    let [above, below] = near(H * 0.75);
    if (w(r) < H * 0.55 || !parts([above, below], H * 1.3)) {
      [above, below] = near(H * 1.1);
      if (!parts([above, below], H * 1.75) || !above.some(v => v.i < r.i && v.i > r.i - 3) || !below.some(v => v.i > r.i && v.i < r.i + 4)) continue;
    }
    for (const v of [...above, ...below]) tie(v, r);
    barred.add(r);
  }
  // Signs, dots and other small marks belong to the nearest writing, first of all to the side.
  const homes = [...big, ...barred];
  for (const v of s) {
    if (homes.includes(v) || !homes.length) continue;
    const [x, y] = middle(v);
    let best = null, far = Infinity;
    for (const o of homes) {
      const dx = Math.max(o.b.x0 - v.b.x1, 0, v.b.x0 - o.b.x1), dy = Math.max(o.b.y0 - y, 0, y - o.b.y1), d = dx * 0.5 + dy * 2 + Math.abs(middle(o)[1] - y) * 0.2 + Math.abs(middle(o)[0] - x) * 0.01;
      if (d < far) { far = d; best = o; }
    }
    tie(v, best);
  }
  const boxes = () => { const m = new Map(); for (const v of s) { const r = root(v.i), g = m.get(r); m.set(r, g ? { box: join(g.box, v.b), v: [...g.v, v] } : { box: v.b, v: [v] }); } return [...m.values()]; };
  // A power sits up and to the right of its base. It starts further right than its line does,
  // which tells it from the end of the line above; or its base is alone under a fraction bar.
  const power = (a, b) => b.box.x0 > a.box.x0 + H * 0.3
    ? b.v.filter(v => v.b.x0 < b.box.x0 + H * 0.4)
    : a.box.x0 > b.box.x0 && a.box.x1 < b.box.x1 + H * 0.5 && b.v.some(v => barred.has(v) && v.b.x0 < a.box.x0 + H * 0.4 && v.b.x1 > a.box.x1 - H * 0.6 && v.b.y1 < a.box.y1) ? b.v : [];
  const equals = g => g.v.some(a => flat(a) && !barred.has(a) && g.v.some(b => b.i === a.i + 1 && flat(b) && over(a, b) > w(a) * 0.5 && Math.abs(middle(a)[1] - middle(b)[1]) < H * 0.6));
  for (let again = true; again;) {
    again = false;
    const g = boxes();
    outer: for (const a of g) for (const b of g) {
      if (a === b || b.box.y0 > a.box.y1 || (b.box.x0 > a.box.x0 && equals(b))) continue;
      const lead = b.v.filter(v => !flat(v)).sort((u, v) => u.b.x0 - v.b.x0)[0], far = H * (b.box.x1 - b.box.x0 < H * 5 ? 0.6 : 0.3);
      const fits = lead && power(a, b).some(q => { const y = flat(q) ? lead : q; return a.v.some(o => !flat(o) && q.b.x0 > middle(o)[0] - H * 0.1 && q.b.x0 - o.b.x1 < H * 0.9
        && y.b.y1 > o.b.y0 - far && middle(y)[1] < middle(o)[1] && y.b.y0 < o.b.y0 + H * 0.2); });
      if (fits) { tie(a.v[0], b.v[0]); again = true; break outer; }
    }
  }
  // A lone mark further right than the line it nearly touches is a part of that line, not a new one.
  for (const g of boxes()) {
    if (g.v.length > 3 || g.box.x1 - g.box.x0 > H * 1.6 || equals(g) || g.v.every(flat)) continue;
    let best = null, far = H * 0.45;
    for (const o of boxes()) {
      if (o.v.includes(g.v[0]) || o.box.x0 > g.box.x0 - H * 0.5) continue;
      for (const v of o.v) for (const q of g.v) {
        const d = Math.hypot(Math.max(0, v.b.x0 - q.b.x1, q.b.x0 - v.b.x1), Math.max(0, v.b.y0 - q.b.y1, q.b.y0 - v.b.y1));
        if (d < far) { far = d; best = v; }
      }
    }
    if (best) tie(g.v[0], best);
  }
  // Pieces of one line that did not touch: powers, limits, and what stands beside a fraction.
  for (let again = true; again;) {
    again = false;
    const g = boxes();
    outer: for (const a of g) for (const b of g) {
      if (a === b) continue;
      const shared = Math.min(a.box.y1, b.box.y1) - Math.max(a.box.y0, b.box.y0), low = Math.min(a.box.y1 - a.box.y0, b.box.y1 - b.box.y0);
      const side = Math.max(a.box.x0, b.box.x0) - Math.min(a.box.x1, b.box.x1);
      if (shared > low * (side > 0 ? 0.35 : 0.55) && side < H * 6) { tie(a.v[0], b.v[0]); again = true; break outer; }
    }
  }
  return boxes().sort((a, b) => a.box.y0 + a.box.y1 - b.box.y0 - b.box.y1).map(g => ({ box: g.box, strokes: g.v.sort((a, b) => a.i - b.i).map(v => v.p) }));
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
