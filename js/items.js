// Boxed things that sit on a page besides ink. All have x, y, w, h.
//   picture: { t:'i', file }
//   text:    { t:'x', text, c, size }
//   equation: { t:'e', src, c, size }
//   video:   { t:'v', file, poster? } or { t:'v', yt: YouTube id }
//   cover:   { t:'k', open?, set?, n? }  hides whatever is under it until tapped; covers of one set open in order of n
//   tool:    { t:'w', kind, … }  drawn by the module js/<kind>.js, see PLUGINS.md
import { drawStroke } from './geometry.js';
import { drawGraph } from './graph.js';
import { picture } from './assets.js';
import { drawEquation } from './equation.js';
import { drawExtra, extra } from './extras.js';

export const LINE = 1.35;
const font = size => `${size}px -apple-system, system-ui, sans-serif`;
let ruler;

export function wrap(text, w, size) {
  ruler ??= document.createElement('canvas').getContext('2d');
  ruler.font = font(size);
  const out = [];
  for (const para of text.split('\n')) {
    let row = '';
    for (const word of para.split(/(?<=\s)/)) {
      if (row && ruler.measureText((row + word).trimEnd()).width > w) { out.push(row.trimEnd()); row = ''; }
      row += word;
      while (ruler.measureText(row.trimEnd()).width > w && row.length > 1) { // a word wider than the box
        let n = row.length - 1;
        while (n > 1 && ruler.measureText(row.slice(0, n)).width > w) n--;
        out.push(row.slice(0, n)); row = row.slice(n);
      }
    }
    out.push(row.trimEnd());
  }
  return out;
}
export const textHeight = (text, w, size) => Math.ceil(wrap(text, w, size).length * size * LINE);

export function playSpot(v) { return { x: v.x + v.w / 2, y: v.y + v.h / 2, r: Math.min(34, v.h / 3) }; }
export function coverTab(k) { return { x: k.x + k.w - 26, y: k.y, w: 26, h: 26 }; }

const draw = {
  s: drawStroke,
  g: drawGraph,
  e: drawEquation,
  w: drawExtra,
  i(c, it) {
    const img = picture(it.file);
    if (img) c.drawImage(img, it.x, it.y, it.w, it.h);
    else { c.fillStyle = '#e8ebee'; c.fillRect(it.x, it.y, it.w, it.h); }
  },
  x(c, it) {
    c.font = font(it.size); c.fillStyle = it.c; c.textAlign = 'left'; c.textBaseline = 'middle';
    wrap(it.text, it.w, it.size).forEach((s, i) => c.fillText(s, it.x, it.y + (i + 0.5) * it.size * LINE));
  },
  v(c, it) {
    const p = it.poster && picture(it.poster), s = playSpot(it);
    c.fillStyle = '#1f2a37'; c.fillRect(it.x, it.y, it.w, it.h);
    if (p) c.drawImage(p, it.x, it.y, it.w, it.h);
    c.fillStyle = 'rgba(255,255,255,.94)'; c.beginPath(); c.arc(s.x, s.y, s.r, 0, 7); c.fill();
    c.fillStyle = '#0f766e'; c.beginPath();
    c.moveTo(s.x - s.r * 0.3, s.y - s.r * 0.45); c.lineTo(s.x + s.r * 0.5, s.y); c.lineTo(s.x - s.r * 0.3, s.y + s.r * 0.45); c.fill();
    if (it.yt) {
      c.font = font(14); c.fillStyle = '#fff'; c.textAlign = 'left'; c.textBaseline = 'bottom';
      c.fillText('YouTube, needs internet', it.x + 12, it.y + it.h - 10);
    }
  },
  k(c, it) {
    const t = coverTab(it);
    if (it.open && it.set) { // a step already shown: only a small mark to hide it again
      c.strokeStyle = '#c3ccd4'; c.lineWidth = 1.6; c.lineCap = 'round';
      c.beginPath(); c.moveTo(t.x + 9, t.y + 15); c.lineTo(t.x + 14, t.y + 10); c.lineTo(t.x + 19, t.y + 15); c.stroke();
      return;
    }
    if (it.open) {
      c.strokeStyle = '#8b98a5'; c.lineWidth = 1; c.setLineDash([5, 4]);
      c.strokeRect(it.x, it.y, it.w, it.h); c.setLineDash([]);
      c.fillStyle = '#5b6876'; c.fillRect(t.x, t.y, t.w, t.h);
      c.strokeStyle = '#fff'; c.lineWidth = 1.8;
      c.beginPath(); c.moveTo(t.x + 8, t.y + 11); c.lineTo(t.x + 13, t.y + 16); c.lineTo(t.x + 18, t.y + 11); c.stroke();
      return;
    }
    c.fillStyle = '#f2cf6b'; c.fillRect(it.x, it.y, it.w, it.h);
    c.strokeStyle = '#d9b246'; c.lineWidth = 1.2; c.strokeRect(it.x, it.y, it.w, it.h);
    if (it.h > 24 && it.w > 110) {
      c.font = font(Math.min(15, it.h * 0.5)); c.fillStyle = '#6b5312'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(it.set ? `Step ${it.n}` : 'Tap to reveal', it.x + it.w / 2, it.y + it.h / 2);
    }
  },
};

export function drawItem(c, it) { c.save(); draw[it.t]?.(c, it); c.restore(); }

/** What a tap at (x, y) would work: a cover or a video's play button. Topmost first. */
export function tapTarget(items, x, y) {
  const inside = b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if (it.t === 'k' && inside(it.open ? coverTab(it) : it)) return it;
  }
  return items.findLast(it => { if (it.t === 'w') return inside(it) && extra(it.kind)?.hit?.(it, x, y); if (it.t !== 'v') return false; const s = playSpot(it); return Math.hypot(x - s.x, y - s.y) <= s.r; }) ?? null;
}
