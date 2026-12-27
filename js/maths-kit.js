// Shared by the probability tools, algebra tiles, fraction bars and 3D shapes:
// exact fractions, canvas text, and the window with a picture on top and controls below.
import { shaded } from './dark.js';

export const INK = '#1f2a37', QUIET = '#5b6876', BLUE = '#257de0', PAPER = '#fff';
export const SLICES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#6a4ce2', '#008a17', '#ec4647'];

const style = document.createElement('style');
style.textContent = `
.mk { display: flex; flex-direction: column; gap: 8px; max-height: calc(100vh - 212px); } /* the picture and the last row stay; what is between them scrolls */
.mk .mid { flex: 0 1 auto; min-height: 44px; overflow: auto; display: grid; gap: 8px; margin: 0 -3px; padding: 2px 3px; touch-action: pan-y; }
.mk canvas { display: block; flex: none; align-self: center; border-radius: 9px; box-shadow: 0 0 0 1px var(--line); touch-action: none; }
.mk .bits { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.mk .bits button { min-height: 44px; min-width: 44px; padding: 0 12px; font-size: 14px; background: var(--soft); }
.mk .bits button[aria-pressed=true] { background: var(--tint); color: var(--accent); box-shadow: inset 0 0 0 1.5px var(--accent); }
.mk .bits button.main { background: var(--accent); color: var(--on); font-size: 15px; }
.mk .bits button:disabled { opacity: .4; }
.mk .bits .end { margin-left: auto; }
.mk .foot-row { flex: none; }
.mk .count { display: inline-flex; align-items: center; gap: 2px; }
.mk .count output { min-width: 74px; text-align: center; font-size: 14px; }
.mk .count button { font-size: 20px; }
.mk label { display: flex; align-items: center; gap: 8px; font-size: 14px; color: var(--quiet); }
.mk label > span { flex: none; min-width: 72px; }
.mk label.small > span { min-width: 0; }
.mk input:not([type=range]) { font: 16px/1.2 -apple-system, system-ui, sans-serif; flex: 1; width: 100%; min-width: 0; height: 44px; padding: 0 10px; color: var(--ink); background: var(--card); border: 1px solid var(--edge); border-radius: 9px; -webkit-user-select: text; user-select: text; touch-action: auto; }
.mk label.small input { width: 64px; flex: none; }
.mk input[type=range] { flex: 1; height: 44px; accent-color: var(--accent); touch-action: none; }
.mk .fields { display: grid; gap: 6px; }
.mk .fields.two { grid-template-columns: 1fr 1fr; }
.mk .fields.two label > span { min-width: 58px; }
.mk .say { margin: 0; font-size: 14px; color: var(--quiet); }
.mk .say:empty { display: none; }
.mk .say.bad { color: var(--bad); }`;
document.head.append(style);

// ---------- fractions ----------

const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
export const frac = (n, d = 1) => ({ n, d });
export const lowest = ({ n, d }) => { const g = gcd(n, d); return { n: n / g, d: d / g }; };
export const times = (a, b) => ({ n: a.n * b.n, d: a.d * b.d, dec: a.dec && b.dec });
export const plus = (a, b) => ({ ...lowest({ n: a.n * b.d + b.n * a.d, d: a.d * b.d }), dec: a.dec && b.dec });
/** Reads 3/8, 0.25 or 25%. Null if it is not a number. */
export function readFrac(s) {
  s = s.trim().replace(',', '.');
  let m = /^(\d+)\s*\/\s*(\d+)$/.exec(s);
  if (m) return +m[2] ? { n: +m[1], d: +m[2] } : null;
  m = /^(\d*\.?\d+|\d+\.)(%?)$/.exec(s);
  if (!m) return null;
  const places = (m[1].split('.')[1] ?? '').length;
  return { ...lowest({ n: Math.round(+m[1] * 10 ** places), d: 10 ** places * (m[2] ? 100 : 1) }), dec: true };
}
export const round = (v, places = 2) => String(+v.toFixed(places)).replace('-', '−');

// ---------- drawing ----------

export const font = (size, style = '') => `${style} ${size}px -apple-system, system-ui, sans-serif`;
export function text(c, s, x, y, { size = 15, align = 'center', base = 'middle', colour = INK, style = '' } = {}) {
  c.font = font(size, style); c.textAlign = align; c.textBaseline = base; c.fillStyle = colour; c.fillText(s, x, y);
}
export function line(c, x0, y0, x1, y1, colour = INK, w = 1.5) {
  c.strokeStyle = colour; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
}
const measure = document.createElement('canvas').getContext('2d');
export function widthOf(s, size, style = '') { measure.font = font(size, style); return measure.measureText(s).width; }

/** A probability as people write it: decimals stay decimals, the rest are stacked fractions. */
export const isStacked = f => typeof f !== 'string' && !f.dec && f.d !== 1;
const flat = f => (typeof f === 'string' ? f : f.dec ? round(f.n / f.d, 6) : String(f.n));
/** A row of words and fractions. Returns its width; draws only when c is given. */
export function run(c, parts, x, y, { size = 15, colour = INK, style = '' } = {}) {
  let at = 0;
  for (const p of parts) {
    if (isStacked(p)) {
      const small = size * 0.86, w = Math.max(widthOf(String(p.n), small, style), widthOf(String(p.d), small, style)) + 4;
      if (c) {
        text(c, String(p.n), x + at + w / 2, y - size * 0.52, { size: small, colour, style });
        text(c, String(p.d), x + at + w / 2, y + size * 0.6, { size: small, colour, style });
        line(c, x + at, y, x + at + w, y, colour, size / 12);
      }
      at += w;
    } else {
      const s = flat(p);
      if (c) text(c, s, x + at, y, { size, colour, style, align: 'left' });
      at += widthOf(s, size, style);
    }
  }
  return at;
}

/** Draws a picture made in its own units into an item's box on the page. */
export function fit(c, item, size, paint) {
  c.save(); c.translate(item.x, item.y); c.scale(item.w / size.w, item.h / size.h); c.lineCap = c.lineJoin = 'round';
  paint(c); c.restore();
}

// ---------- the window ----------

/**
 * A window with a picture and controls.
 *   size(): { w, h } of the picture in its own units;  paint(c)
 *   put(): the item to place, without x and y, or null;  controls: elements;  foot: element beside the last buttons
 *   stay: the window stays open after something is put on the page
 * Returns { draw, canvas, at(event), putButton }.
 */
export function bench(app, { id, title, w = 480, size, paint, controls = [], put, item, foot, stay = false }) {
  const canvas = app.make('canvas', {}), c = shaded(canvas.getContext('2d'));
  let live = item && app.find(item.id) ? item.id : null, frame = 0;
  const say = app.make('p', { className: 'say', role: 'status' });
  const places = put ? [
    live && app.make('button', { textContent: 'Save changes', className: 'main', tap: () => {
      const now = app.find(live), next = put();
      if (!next) return;
      if (!now) { app.toast('That is no longer on the page.'); return; }
      const k = now.w / (item.nw ?? now.w); // keep the size it was given on the page
      app.update(live, { ...next, w: next.w * k, h: next.h * k, nw: next.w }); panel.close();
    } }),
    app.make('button', { textContent: live ? 'Add as new' : 'Put on page', className: live ? '' : 'main', tap: () => {
      const next = put();
      if (next) { const k = Math.min(1, 754 / next.w, 1060 / next.h); app.place([{ ...next, nw: next.w, w: next.w * k, h: next.h * k, x: 0, y: 0 }], { select: true }); if (!stay) panel.close(); } // no wider than the page
    } }),
  ].filter(Boolean) : [];
  const root = app.make('div', { className: 'mk' }, canvas, app.make('div', { className: 'mid' }, say, ...controls), app.make('div', { className: 'bits foot-row' }, ...places, foot));
  const panel = app.panel(title, [root], { id, w });
  if (!panel.body.contains(root)) panel.body.replaceChildren(root); // it was open already
  const draw = () => {
    cancelAnimationFrame(frame); frame = 0;
    const s = size(), wide = Math.min(root.clientWidth || w - 24, innerHeight * 0.55 * s.w / s.h), dpr = Math.min(3, devicePixelRatio || 1);
    canvas.style.width = `${wide}px`; canvas.style.height = `${wide * s.h / s.w}px`;
    const W = Math.round(wide * dpr), H = Math.round(wide * s.h / s.w * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = PAPER; c.fillRect(0, 0, W, H);
    c.setTransform(W / s.w, 0, 0, W / s.w, 0, 0); c.lineCap = c.lineJoin = 'round';
    c.save(); paint(c); c.restore();
  };
  const b = {
    canvas, panel, root, draw,
    later() { if (!frame) frame = requestAnimationFrame(draw); },
    at(e) { const r = canvas.getBoundingClientRect(), s = size(); return [(e.clientX - r.left) * s.w / r.width, (e.clientY - r.top) * s.h / r.height]; },
    say(s = '', bad = false) { say.textContent = s; say.classList.toggle('bad', bad); },
    get showing() { return canvas.isConnected && canvas.offsetParent !== null; },
  };
  draw();
  return b;
}

/** Drag on a canvas: start(e) returns false to ignore; move and end follow the same pointer. */
export function drag(canvas, { start, move, end }) {
  let id = null;
  canvas.addEventListener('pointerdown', e => {
    if (id !== null || (e.pointerType === 'mouse' && e.button)) return;
    e.preventDefault(); e.stopPropagation(); document.activeElement?.blur?.();
    if (start(e) === false) return;
    id = e.pointerId; canvas.setPointerCapture?.(id);
  });
  canvas.addEventListener('pointermove', e => { if (e.pointerId === id) move?.(e); });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, e => { if (e.pointerId === id) { id = null; end?.(e, n === 'pointercancel'); } });
}

export const bits = (app, ...kids) => app.make('div', { className: 'bits' }, ...kids);
export const button = (app, name, press, props = {}) => app.make('button', { textContent: name, press, ...props });
/** Buttons of which one is chosen. choices: [value, name] */
export function choice(app, choices, get, set, label) {
  const list = choices.map(([v, name]) => app.make('button', { textContent: name, 'aria-pressed': get() === v, press: () => { set(v); mark(); } }));
  const mark = () => list.forEach((b, i) => b.setAttribute('aria-pressed', get() === choices[i][0]));
  const el = app.make('div', { className: 'bits', role: 'group', 'aria-label': label ?? '' }, ...list);
  el.mark = mark;
  return el;
}
export function toggle(app, name, get, set) {
  const b = app.make('button', { textContent: name, 'aria-pressed': !!get(), press: () => { set(!get()); b.setAttribute('aria-pressed', !!get()); } });
  return b;
}
export function counter(app, get, set, [lo, hi], name) {
  const out = app.make('output', {}), limit = () => (typeof hi === 'function' ? hi() : hi);
  const step = by => () => { const v = Math.max(lo, Math.min(limit(), get() + by)); if (v !== get()) set(v); mark(); };
  const less = app.make('button', { textContent: '−', 'aria-label': 'Fewer', press: step(-1) }), more = app.make('button', { textContent: '+', 'aria-label': 'More', press: step(1) });
  const mark = () => { out.textContent = name(get()); less.disabled = get() <= lo; more.disabled = get() >= limit(); };
  mark();
  const el = app.make('span', { className: 'count' }, less, out, more);
  el.mark = mark;
  return el;
}
export function field(app, name, value, change, props = {}) {
  const input = app.make('input', { type: 'text', autocapitalize: 'off', autocomplete: 'off', spellcheck: false, enterKeyHint: 'done', value, 'aria-label': name, ...props });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); });
  input.addEventListener('input', () => change(input.value));
  return app.make('label', {}, app.make('span', { textContent: name }), input);
}

/** Runs step(0…1) every frame for ms, unless the window has gone or the device asks for less motion. */
export function animate(b, ms, step, done) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { step(1); done?.(); return; }
  const t0 = performance.now(), run = now => {
    const t = Math.max(0, Math.min(1, (now - t0) / ms));
    if (!b.showing) { done?.(); return; }
    step(t); if (t < 1) requestAnimationFrame(run); else done?.();
  };
  requestAnimationFrame(run);
}
