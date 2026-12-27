// Finds what is worth pointing at on a curve: roots, turning points, intersections, gradients and areas.
const STEPS = 900;

/** Where fn crosses or touches zero between a and b. */
export function zeros(fn, a, b) {
  const out = [], h = (b - a) / STEPS, y = [];
  for (let i = 0; i <= STEPS; i++) y.push(fn(a + i * h));
  const size = Math.max(...y.filter(Number.isFinite).map(Math.abs).sort((p, q) => p - q).slice(0, Math.ceil(STEPS * 0.8)), 1e-9);
  const add = x => { if (!out.some(q => Math.abs(q - x) < h * 1.5)) out.push(tidy(x, fn)); };
  if (y.every(v => Math.abs(v) < 1e-9)) return []; // the same line twice: everywhere, so nothing to mark
  for (let i = 0; i <= STEPS && out.length < 40; i++) {
    const x = a + i * h, p = y[i], q = y[i + 1];
    if (!Number.isFinite(p)) continue;
    if (Math.abs(p) < size * 1e-10 && !(Math.abs(y[i - 1]) < Math.abs(p)) && !(Math.abs(q) < Math.abs(p))) { add(x); continue; }
    if (Number.isFinite(q) && p * q < 0) {
      let l = x, r = x + h;
      for (let k = 0; k < 60; k++) { const m = (l + r) / 2, v = fn(m); if (v * p > 0) l = m; else r = m; }
      if (Math.abs(fn(l)) < Math.min(Math.abs(p), Math.abs(q)) + size * 1e-6 && Math.abs(fn(l) - fn(r)) < size * 0.01) add((l + r) / 2); // not an asymptote
    } else if (i && Number.isFinite(q) && Math.abs(p) <= Math.abs(y[i - 1]) && Math.abs(p) <= Math.abs(q)) {
      // A curve that only touches the axis, such as (x − 2)².
      const m = lowest(t => Math.abs(fn(t)), x - h, x + h);
      if (Math.abs(fn(m)) < size * 1e-7) add(m);
    }
  }
  return out;
}
function lowest(fn, l, r) {
  const g = (Math.sqrt(5) - 1) / 2;
  for (let k = 0; k < 70; k++) { const p = r - g * (r - l), q = l + g * (r - l); if (fn(p) < fn(q)) r = q; else l = p; }
  return (l + r) / 2;
}
/** 2.9999999 is 3, if the function agrees. */
function tidy(x, fn) {
  const n = Math.round(x * 1e4) / 1e4;
  return Math.abs(n - x) < 2e-5 && Math.abs(fn(n)) <= Math.abs(fn(x)) + 1e-6 ? n : x;
}
export function slope(fn, x) {
  const h = 1e-4 * Math.max(1, Math.abs(x)), m = (fn(x + h) - fn(x - h)) / (2 * h);
  const l = (fn(x) - fn(x - h)) / h, r = (fn(x + h) - fn(x)) / h;
  return Math.abs(l - r) > 0.05 * (1 + Math.abs(m)) ? NaN : Math.abs(m - Math.round(m * 1e4) / 1e4) < 1e-5 ? Math.round(m * 1e4) / 1e4 : m; // NaN at a corner
}
export function turns(fn, a, b) {
  const out = [], h = (b - a) / STEPS;
  for (let i = 1; i < STEPS && out.length < 40; i++) {
    const x = a + i * h, p = fn(x - h), q = fn(x), r = fn(x + h);
    if (![p, q, r].every(Number.isFinite)) continue;
    const kind = q > p && q >= r ? 1 : q < p && q <= r ? -1 : 0;
    if (!kind) continue;
    const m = lowest(t => -kind * fn(t), x - h, x + h), v = fn(m);
    // Near an asymptote the values run away instead of levelling off.
    if (!Number.isFinite(v) || Math.abs(v - q) > Math.abs(q - p) + Math.abs(q - r) + 1e-9) continue;
    const n = Math.round(m * 1e3) / 1e3, at = Math.abs(n - m) < 2e-4 && kind * (fn(n) - v) > -1e-6 * (1 + Math.abs(v)) ? n : m;
    if (!out.some(o => Math.abs(o.x - at) < h * 1.5)) out.push({ x: at, y: fn(at), kind });
  }
  return out;
}
/** Area between two curves from a to b, counted as positive everywhere. */
export function area(f, g, a, b) {
  const n = 2000, h = (b - a) / n;
  let s = 0;
  for (let i = 0; i <= n; i++) { const v = Math.abs(f(a + i * h) - g(a + i * h)); if (!Number.isFinite(v)) return NaN; s += v * (i === 0 || i === n ? 1 : i % 2 ? 4 : 2); }
  return Math.abs(s * h / 3);
}

export const show = (v, d = 2) => (Number.isFinite(v) ? String(+v.toFixed(d) || 0).replace('-', '−') : '–');
export const pair = (x, y, deg) => `(${show(x)}${deg ? '°' : ''}; ${show(y)})`;
/** y = mx + c the way it is written by hand. */
export function lineText(m, c) {
  const a = +m.toFixed(2) || 0, b = +c.toFixed(2) || 0;
  const x = a === 0 ? '' : `${a === 1 ? '' : a === -1 ? '−' : show(a)}x`;
  return `y = ${x}${b || !x ? (x ? (b < 0 ? ' − ' : ' + ') + show(Math.abs(b)) : show(b)) : ''}`;
}
