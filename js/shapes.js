// Ready-made shapes, and "draw it, then hold still" shape recognition.

const flat = (points, w) => points.flatMap(([x, y]) => [x, y, w]);

function ellipse(cx, cy, rx, ry, w) {
  const pts = [], n = 72;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push(cx + rx * Math.cos(a), cy + ry * Math.sin(a), w);
  }
  return pts;
}

/** Pull a nearly level or nearly upright line exactly level or upright. */
export function levelled([ax, ay], [bx, by]) {
  const a = Math.abs(Math.atan2(by - ay, bx - ax)) * 180 / Math.PI;
  if (a < 3 || a > 177) return [bx, ay];
  if (Math.abs(a - 90) < 3) return [ax, by];
  return [bx, by];
}

/** Stroke parts for a shape dragged from a to b. */
export function makeShape(kind, a, b, w) {
  const [ax, ay] = a, [bx, by] = b;
  switch (kind) {
    case 'arrow': {
      const t = Math.atan2(by - ay, bx - ax);
      const h = Math.min(8 + w * 3, Math.hypot(bx - ax, by - ay) / 2);
      const barb = s => [bx - h * Math.cos(t + s * 0.45), by - h * Math.sin(t + s * 0.45)];
      return { poly: true, pts: flat([a, b, barb(1), b, barb(-1)], w) };
    }
    case 'rect': return { poly: true, pts: flat([a, [bx, ay], b, [ax, by], a], w) };
    case 'triangle': return { poly: true, pts: flat([[ax, by], b, [(ax + bx) / 2, ay], [ax, by]], w) };
    case 'right': return { poly: true, pts: flat([a, [ax, by], b, a], w) };
    case 'ellipse': {
      let rx = Math.abs(bx - ax) / 2, ry = Math.abs(by - ay) / 2;
      if (Math.abs(rx - ry) < 0.12 * Math.max(rx, ry)) rx = ry = (rx + ry) / 2;
      const cx = ax + Math.sign(bx - ax) * rx, cy = ay + Math.sign(by - ay) * ry;
      return { pts: ellipse(cx, cy, rx, ry, w) };
    }
    case 'dot': return { pts: [bx, by, 5 + w * 1.6] };
    default: return { poly: true, pts: flat([a, b], w) };
  }
}

/** True for a tight back-and-forth scribble (five or more passes over the same spot). */
export function isScribble(pts) {
  const n = pts.length / 3;
  if (n < 12) return false;
  let mx = 0, my = 0, xx = 0, xy = 0, yy = 0, length = 0;
  for (let i = 0; i < pts.length; i += 3) { mx += pts[i] / n; my += pts[i + 1] / n; }
  for (let i = 0; i < pts.length; i += 3) {
    const dx = pts[i] - mx, dy = pts[i + 1] - my;
    xx += dx * dx; xy += dx * dy; yy += dy * dy;
    if (i) length += Math.hypot(pts[i] - pts[i - 3], pts[i + 1] - pts[i - 2]);
  }
  // A scribble may run along or across its long side, so look for turns both ways.
  const t = Math.atan2(2 * xy, xx - yy) / 2;
  const passes = a => {
    const u = [], c = Math.cos(a), s = Math.sin(a);
    for (let i = 0; i < pts.length; i += 3) u.push(pts[i] * c + pts[i + 1] * s);
    const span = Math.max(...u) - Math.min(...u), least = span * 0.4;
    let turns = 0, dir = 0, end = u[0];
    for (const v of u) {
      if (dir >= 0 && v > end || dir <= 0 && v < end) { if (!dir && Math.abs(v - end) < least) continue; dir ||= Math.sign(v - end); end = v; }
      else if (Math.abs(v - end) > least) { turns++; dir = -dir; end = v; }
    }
    return { turns, span };
  };
  const along = passes(t), across = passes(t + Math.PI / 2);
  const size = Math.hypot(along.span, across.span);
  return Math.max(along.turns, across.turns) >= 4 && length > 3 * size;
}

function simplify(p, eps) {
  if (p.length < 3) return p;
  const [ax, ay] = p[0], [bx, by] = p[p.length - 1];
  const len = Math.hypot(bx - ax, by - ay);
  const loop = len < 1e-6; // starts and ends at the same point, so there is no line to measure from
  let far = 0, at = 0;
  for (let i = 1; i < p.length - 1; i++) {
    const dx = p[i][0] - ax, dy = p[i][1] - ay;
    const d = loop ? Math.hypot(dx, dy) : Math.abs((by - ay) * dx - (bx - ax) * dy) / len;
    if (d > far) { far = d; at = i; }
  }
  if (far <= eps) return [p[0], p[p.length - 1]];
  return [...simplify(p.slice(0, at + 1), eps).slice(0, -1), ...simplify(p.slice(at), eps)];
}

function resample(p, n) {
  const d = [0];
  for (let i = 1; i < p.length; i++) d.push(d[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const L = d[d.length - 1], out = [];
  for (let k = 0, i = 1; k < n; k++) {
    const t = (L * k) / (n - 1);
    while (i < p.length - 1 && d[i] < t) i++;
    const f = d[i] > d[i - 1] ? (t - d[i - 1]) / (d[i] - d[i - 1]) : 0;
    out.push([p[i - 1][0] + (p[i][0] - p[i - 1][0]) * f, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * f]);
  }
  return { points: out, length: L };
}

/** Least-squares y = a u² + b u + c, with u = x - x̄. */
function fitQuadratic(p) {
  const n = p.length, m = p.reduce((s, q) => s + q[0], 0) / n;
  let s1 = 0, s2 = 0, s3 = 0, s4 = 0, t0 = 0, t1 = 0, t2 = 0;
  for (const [x, y] of p) {
    const u = x - m, u2 = u * u;
    s1 += u; s2 += u2; s3 += u2 * u; s4 += u2 * u2; t0 += y; t1 += u * y; t2 += u2 * y;
  }
  const det3 = (a, b, c, d, e, f, g, h, i) => a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  const D = det3(s4, s3, s2, s3, s2, s1, s2, s1, n);
  if (Math.abs(D) < 1e-6) return null;
  const a = det3(t2, s3, s2, t1, s2, s1, t0, s1, n) / D;
  const b = det3(s4, t2, s2, s3, t1, s1, s2, t0, n) / D;
  const c = det3(s4, s3, t2, s3, s2, t1, s2, s1, t0) / D;
  const f = x => a * (x - m) ** 2 + b * (x - m) + c;
  return { f, rms: Math.sqrt(p.reduce((s, [x, y]) => s + (f(x) - y) ** 2, 0) / n) };
}

const cornerAngle = (a, b, c) => {
  const t = Math.abs(Math.atan2(a[1] - b[1], a[0] - b[0]) - Math.atan2(c[1] - b[1], c[0] - b[0])) * 180 / Math.PI;
  return t > 180 ? 360 - t : t;
};

/**
 * Tidy a freehand stroke into the shape it looks like, or return null.
 * Knows lines, circles, ellipses, triangles, rectangles, other
 * quadrilaterals, two-line corners and parabolas.
 */
export function recognise(pts, w) {
  const raw = [];
  for (let i = 0; i < pts.length; i += 3) raw.push([pts[i], pts[i + 1]]);
  if (raw.length < 4) return null;
  let { points: p, length: L } = resample(raw, 80);
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const bw = x1 - x0, bh = y1 - y0, diag = Math.hypot(bw, bh);
  const a = p[0], b = p[p.length - 1], gap = Math.hypot(b[0] - a[0], b[1] - a[1]);

  // Trembling, most of all while holding still at the end, must not count against a straight line.
  const near = Math.min(8, 0.15 * gap), n = raw.findLastIndex(q => Math.hypot(q[0] - b[0], q[1] - b[1]) > near) + 1, rest = raw.slice(n);
  const end = [0, 1].map(k => rest.reduce((t, q) => t + q[k], 0) / rest.length), way = [...raw.slice(0, n), end], span = Math.hypot(end[0] - a[0], end[1] - a[1]);
  const calm = simplify(way, Math.max(2, 0.03 * span)), long = calm.reduce((t, q, k) => t + (k ? Math.hypot(q[0] - calm[k - 1][0], q[1] - calm[k - 1][1]) : 0), 0);
  const off = Math.max(...way.map(q => Math.abs((q[0] - a[0]) * (end[1] - a[1]) - (q[1] - a[1]) * (end[0] - a[0])) / (span || 1)));
  if (span > 0.9 * long && off < Math.max(0.075 * span, Math.min(5, 0.12 * span))) {
    return { kind: 'line', start: a, poly: true, pts: flat([a, levelled(a, end)], w) };
  }

  if (gap < 0.2 * L) {
    if (Math.min(bw, bh) < 0.12 * diag) return null;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const uneven = p.reduce((s, [x, y]) => s + Math.abs(Math.hypot((x - cx) / (bw / 2), (y - cy) / (bh / 2)) - 1), 0) / p.length;
    const round = () => {
      const r = (bw + bh) / 4, circle = Math.abs(bw - bh) < 0.2 * Math.max(bw, bh);
      return { kind: circle ? 'circle' : 'ellipse', pts: ellipse(cx, cy, circle ? r : bw / 2, circle ? r : bh / 2, w) };
    };
    if (uneven < 0.07) return round();
    // Start from the point furthest from the middle: it is always a corner.
    let s = 0, far = 0;
    p.forEach(([x, y], i) => { const d = Math.hypot(x - cx, y - cy); if (d > far) { far = d; s = i; } });
    const ring = [...p.slice(s), ...p.slice(0, s), p[s]];
    let v = simplify(ring, 0.07 * diag).slice(0, -1);
    v = v.filter((q, i) => cornerAngle(v[(i + v.length - 1) % v.length], q, v[(i + 1) % v.length]) < 155);
    if (v.length === 3) return { kind: 'triangle', poly: true, pts: flat([...v, v[0]], w) };
    if (v.length === 4) {
      const square = v.every((q, i) => Math.abs(cornerAngle(v[(i + 3) % 4], q, v[(i + 1) % 4]) - 90) < 16);
      const tilt = Math.abs(((Math.atan2(v[1][1] - v[0][1], v[1][0] - v[0][0]) * 180 / Math.PI + 405) % 90) - 45);
      if (square && tilt < 10) v = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
      return { kind: 'quad', poly: true, pts: flat([...v, v[0]], w) };
    }
    return uneven < 0.14 ? round() : null;
  }

  const bend = simplify(p, 0.035 * diag);
  if (bend.length === 3) return { kind: 'corner', poly: true, pts: flat(bend, w) };

  const dir = Math.sign(b[0] - a[0]);
  const oneWay = p.every((q, i) => !i || (q[0] - p[i - 1][0]) * dir > -0.01 * diag);
  const q = oneWay && fitQuadratic(p);
  if (q && q.rms < 0.03 * diag) {
    const out = [];
    for (let i = 0; i <= 60; i++) { const x = a[0] + (b[0] - a[0]) * i / 60; out.push(x, q.f(x), w); }
    return { kind: 'parabola', pts: out };
  }
  return null;
}
