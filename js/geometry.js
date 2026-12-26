// Items on the page are plain objects and are never changed in place:
//   stroke: { id, t:'s', tool:'pen'|'hl', c, pts:[x,y,w, x,y,w, …], poly?, dash?, pencil? }
//   graph:  { id, t:'g', … } (see graph.js)
//   others: boxes such as pictures and text (see items.js)
// Every item also has `at`, the time it was written, for playing back with sound.
// Because of that, undo only has to keep old versions of the item list.

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

const cache = new WeakMap();
const WIDTH_STEP = 0.12; // smallest width change worth starting a new path for

/** Paths (one per stretch of equal width) and bounding box for a stroke. */
export function shapeOf(item) {
  let c = cache.get(item);
  if (!c) cache.set(item, (c = { runs: buildRuns(item), box: strokeBox(item) }));
  return c;
}

export function boxOf(item) {
  if (item.t !== 's') return { x0: item.x, y0: item.y, x1: item.x + item.w, y1: item.y + item.h };
  return shapeOf(item).box;
}

function strokeBox({ pts }) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < pts.length; i += 3) {
    const r = pts[i + 2] / 2;
    x0 = Math.min(x0, pts[i] - r); x1 = Math.max(x1, pts[i] + r);
    y0 = Math.min(y0, pts[i + 1] - r); y1 = Math.max(y1, pts[i + 1] + r);
  }
  return { x0, y0, x1, y1 };
}

function buildRuns({ pts, poly }) {
  const n = pts.length / 3;
  let path = new Path2D(), w = pts[2];
  const runs = [{ w, path }];
  path.moveTo(pts[0], pts[1]);
  if (n === 1) { path.lineTo(pts[0] + 0.01, pts[1]); return runs; }
  if (poly) {
    for (let i = 3; i < pts.length; i += 3) path.lineTo(pts[i], pts[i + 1]);
    return runs;
  }
  // Curve through the midpoints, with the recorded points as control points.
  let mx = (pts[0] + pts[3]) / 2, my = (pts[1] + pts[4]) / 2;
  path.lineTo(mx, my);
  for (let i = 1; i < n - 1; i++) {
    const k = i * 3;
    if (Math.abs(pts[k + 2] - w) > WIDTH_STEP) {
      w = pts[k + 2];
      path = new Path2D();
      path.moveTo(mx, my);
      runs.push({ w, path });
    }
    mx = (pts[k] + pts[k + 3]) / 2; my = (pts[k + 1] + pts[k + 4]) / 2;
    path.quadraticCurveTo(pts[k], pts[k + 1], mx, my);
  }
  path.lineTo(pts[pts.length - 3], pts[pts.length - 2]);
  return runs;
}

export const HIGHLIGHT_ALPHA = 0.38;

// Pencil strokes are drawn with a speckled colour, which looks like graphite on paper.
const grains = new Map();
export function inkStyle(ctx, { c, pencil }) {
  if (!pencil) return c;
  if (ctx.shade) c = ctx.shade(c); // dark pages
  if (!grains.has(c)) {
    const n = 256, tile = document.createElement('canvas'), t = tile.getContext('2d');
    tile.width = tile.height = n;
    t.fillStyle = c; t.fillRect(0, 0, n, n);
    t.fillStyle = 'rgba(255,255,255,.28)'; t.fillRect(0, 0, n, n);
    const img = t.getImageData(0, 0, n, n);
    // Each speck is fully on or off, so going over it twice does not darken it.
    for (let i = 3; i < img.data.length; i += 4) img.data[i] = Math.random() < 0.74 ? 255 : 0;
    t.putImageData(img, 0, 0);
    const p = ctx.createPattern(tile, 'repeat');
    p.setTransform(new DOMMatrix().scale(0.45));
    grains.set(c, p);
  }
  return grains.get(c);
}

export function drawStroke(ctx, item) {
  const { runs } = shapeOf(item);
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.strokeStyle = inkStyle(ctx, item);
  if (item.tool === 'hl') {
    ctx.globalAlpha = HIGHLIGHT_ALPHA;
    ctx.globalCompositeOperation = 'multiply';
  }
  if (item.dash) ctx.setLineDash([runs[0].w * 3.2, runs[0].w * 3]);
  for (const r of runs) { ctx.lineWidth = r.w; ctx.stroke(r.path); }
  ctx.restore();
}

export const overlaps = (a, b) => a.x0 <= b.x1 && a.x1 >= b.x0 && a.y0 <= b.y1 && a.y1 >= b.y0;

export function unionBox(items) {
  const u = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const it of items) {
    const b = boxOf(it);
    u.x0 = Math.min(u.x0, b.x0); u.y0 = Math.min(u.y0, b.y0);
    u.x1 = Math.max(u.x1, b.x1); u.y1 = Math.max(u.y1, b.y1);
  }
  return u;
}

export function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

export function strokeHit(item, x, y, r) {
  const b = shapeOf(item).box;
  if (x < b.x0 - r || x > b.x1 + r || y < b.y0 - r || y > b.y1 + r) return false;
  const p = item.pts;
  if (p.length === 3) return Math.hypot(p[0] - x, p[1] - y) <= r + p[2] / 2;
  for (let i = 3; i < p.length; i += 3) {
    if (segDist(x, y, p[i - 3], p[i - 2], p[i], p[i + 1]) <= r + p[i + 2] / 2) return true;
  }
  return false;
}

/** Rub out the part of a stroke within r of (x, y). Returns the pieces left. */
export function cutStroke(item, x, y, r) {
  const p = item.pts, pieces = [];
  let cur = [];
  const step = Math.max(0.8, r / 4);
  const put = (px, py, w) => {
    if (Math.hypot(px - x, py - y) <= r + w / 2) { if (cur.length) pieces.push(cur); cur = []; }
    else cur.push(px, py, w);
  };
  put(p[0], p[1], p[2]);
  for (let i = 3; i < p.length; i += 3) {
    const ax = p[i - 3], ay = p[i - 2], aw = p[i - 1], bx = p[i], by = p[i + 1], bw = p[i + 2];
    // Only the stretch near the eraser needs extra points.
    const near = segDist(x, y, ax, ay, bx, by) <= r + Math.max(aw, bw);
    const n = near ? Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step)) : 1;
    for (let k = 1; k <= n; k++) put(ax + (bx - ax) * k / n, ay + (by - ay) * k / n, aw + (bw - aw) * k / n);
  }
  if (cur.length) pieces.push(cur);
  // A leftover speck is what remains of a rubbed-out end, so drop it.
  return pieces.filter(q => q.length > 3).map(pts => ({ ...item, id: uid(), pts }));
}

/** Smallest convex outline around a flat [x, y, w, …] list. */
export function hull(pts) {
  const p = [];
  for (let i = 0; i < pts.length; i += 3) p.push([pts[i], pts[i + 1]]);
  p.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = list => {
    const h = [];
    for (const q of list) {
      while (h.length > 1) {
        const [ax, ay] = h[h.length - 2], [bx, by] = h[h.length - 1];
        if ((bx - ax) * (q[1] - ay) - (by - ay) * (q[0] - ax) > 0) break;
        h.pop();
      }
      h.push(q);
    }
    return h.slice(0, -1);
  };
  return [...half(p), ...half(p.reverse())];
}

export function inPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function lassoHits(item, poly) {
  if (item.t !== 's') return inPolygon(item.x + item.w / 2, item.y + item.h / 2, poly);
  const p = item.pts;
  let hit = 0, all = 0;
  // Sample by length, so straight lines with two points count properly.
  for (let i = 0; i < p.length; i += 3) {
    const j = Math.min(i + 3, p.length - 3);
    const n = item.poly ? 12 : 1;
    for (let k = 0; k < n; k++) {
      all++;
      if (inPolygon(p[i] + (p[j] - p[i]) * k / n, p[i + 1] + (p[j + 1] - p[i + 1]) * k / n, poly)) hit++;
    }
  }
  return hit / all > 0.6;
}

/** Copy of an item scaled by k about (ox, oy), then moved by (dx, dy). */
export function transformed(item, { ox = 0, oy = 0, k = 1, dx = 0, dy = 0 }) {
  const X = x => ox + (x - ox) * k + dx, Y = y => oy + (y - oy) * k + dy;
  if (item.t !== 's') return { ...item, x: X(item.x), y: Y(item.y), w: item.w * k, h: item.h * k, ...(item.size && { size: item.size * k }) };
  const pts = new Array(item.pts.length);
  for (let i = 0; i < pts.length; i += 3) {
    pts[i] = X(item.pts[i]); pts[i + 1] = Y(item.pts[i + 1]); pts[i + 2] = item.pts[i + 2] * k;
  }
  return { ...item, pts };
}
