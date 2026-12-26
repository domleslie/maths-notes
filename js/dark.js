// Dark pages: colours are changed as they are drawn, so writing is as quick as on white pages.
// Lessons keep their own colours. Only the screen is dark: shared pages and pictures stay white.
export const night = { on: false };

const PAPER = '#1c2024', DESK = '#0c0e10';
const known = new Map([['#d5dade', DESK]]);
/** The same hue with light and dark swapped. */
export function shade(c) {
  if (!night.on || typeof c !== 'string') return c;
  let out = known.get(c);
  if (out) return out;
  const hex = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(c)?.[1], nums = hex ? null : /^rgba?\(([^)]+)\)$/.exec(c)?.[1].split(',').map(Number);
  if (!hex && !nums) return c;
  const [r, g, b, a = 1] = nums ?? (hex.length === 3 ? [...hex].map(d => parseInt(d + d, 16)) : [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16)));
  const hi = Math.max(r, g, b) / 255, lo = Math.min(r, g, b) / 255, light = (hi + lo) / 2, d = hi - lo;
  const sat = d ? d / (1 - Math.abs(2 * light - 1)) : 0;
  const hue = !d ? 0 : hi === r / 255 ? ((g - b) / 255 / d + 6) % 6 : hi === g / 255 ? (b - r) / 255 / d + 2 : (r - g) / 255 / d + 4;
  out = hi === 1 && lo === 1 && a === 1 ? PAPER : `hsla(${(hue * 60).toFixed(1)}, ${(sat * 100).toFixed(1)}%, ${(12 + 82 * (1 - light)).toFixed(1)}%, ${a})`;
  known.set(c, out);
  return out;
}

/** Makes a canvas follow `night`. Set `raw` on the context to draw with true colours. */
export function shaded(ctx) {
  const proto = Object.getPrototypeOf(ctx);
  const change = (name, fn) => {
    const own = Object.getOwnPropertyDescriptor(proto, name);
    Object.defineProperty(ctx, name, { get() { return own.get.call(ctx); }, set(v) { own.set.call(ctx, night.on && !ctx.raw ? fn(v) : v); } });
  };
  change('fillStyle', shade); change('strokeStyle', shade);
  // Highlighter darkens white paper, so on dark paper it has to lighten.
  change('globalCompositeOperation', v => (v === 'multiply' ? 'screen' : v));
  ctx.shade = shade;
  return ctx;
}

/** Turns a drawn PDF page dark, keeping its hues. */
export function darken(canvas) {
  const c = canvas.getContext('2d'), { width: w, height: h } = canvas;
  const was = document.createElement('canvas');
  was.width = w; was.height = h; was.getContext('2d').drawImage(canvas, 0, 0);
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1;
  const wash = (how, colour) => { c.globalCompositeOperation = how; c.fillStyle = colour; c.fillRect(0, 0, w, h); };
  wash('difference', '#fff');
  c.globalCompositeOperation = 'color'; c.drawImage(was, 0, 0);
  wash('multiply', '#d6d6d6'); wash('lighter', PAPER);
  c.restore(); was.width = was.height = 0;
}
