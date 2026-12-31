// A small sheet to write a function on with the Pencil, for when typing is slower.
import { make } from './ui.js';
import { readMaths } from './reader.js';
import { hand } from './hand.js';

const H = 170, PAUSE = 650; // how long the Pencil must rest (ms) before the writing is read

/** panel: opens a floating window. preview(text): a picture of it. check(text): throws if it cannot be used. done(text): use it. */
export function writePad({ panel, preview, check, done, finger }) {
  const w = Math.min(600, innerWidth - 32), inner = w - 24, dpr = Math.min(3, devicePixelRatio || 1);
  const canvas = make('canvas', { width: inner * dpr, height: H * dpr, className: 'pad', style: `width:${inner}px;height:${H}px` }), c = canvas.getContext('2d');
  const read = make('div', { className: 'read' }), use = make('button', { className: 'main', textContent: 'Use it', disabled: true, tap: () => { if (text) { win.close(); done(text); } } });
  let strokes = [], now = null, timer = 0, run = 0, text = '';
  c.scale(dpr, dpr); c.lineCap = c.lineJoin = 'round'; c.lineWidth = 2.6; c.strokeStyle = '#1f2a37';
  const line = p => { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 3; i < p.length; i += 3) c.lineTo(p[i], p[i + 1]); if (p.length < 6) c.lineTo(p[0] + 0.1, p[1]); c.stroke(); };
  const redraw = () => { c.clearRect(0, 0, inner, H); strokes.forEach(line); };
  const say = (s, ...more) => { text = ''; use.disabled = true; read.replaceChildren(make('p', { className: 'tip', textContent: s }), ...more); };
  const hello = () => say('Write the function here with the Pencil, such as y = 2x + 1.');
  const show = (value, others) => {
    text = value; use.disabled = false;
    read.replaceChildren(preview(value), make('div', { className: 'chips' }, ...others.filter(o => o !== value).slice(0, 3).map(o => make('button', { className: 'chip', textContent: o, tap: () => show(o, [value, ...others]) }))));
  };
  const look = async () => {
    const mine = ++run;
    if (!strokes.length) return hello();
    if (!text) say('Reading…');
    let r;
    try { r = await readMaths(strokes.map((pts, i) => ({ id: `p${i}`, t: 's', tool: 'pen', w: 2.6, c: '#1f2a37', pts }))); } catch {
      if (mine === run) say('The handwriting reader could not start. The first time, it needs internet to download.');
      return;
    }
    if (mine !== run || now) return;
    const good = [r, ...(r.candidates ?? [])].filter(q => { if (!q.text) return false; try { check(q.text); return true; } catch { return false; } }).map(q => q.text);
    if (good.length) show(good[0], [...new Set(good)]); else say('I could not read a function yet. Carry on, or clear it and write it again.');
  };
  const at = e => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  canvas.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (now || (e.pointerType === 'touch' && (hand.seen || !finger()))) return;
    clearTimeout(timer); run++;
    canvas.setPointerCapture?.(e.pointerId);
    now = { id: e.pointerId, p: [...at(e), 2.6] }; line(now.p);
  });
  canvas.addEventListener('pointermove', e => {
    if (now?.id !== e.pointerId) return;
    const p = now.p, from = p.length - 3, many = e.getCoalescedEvents?.() ?? [];
    for (const q of many.length ? many : [e]) { const [x, y] = at(q); if (Math.hypot(x - p.at(-3), y - p.at(-2)) > 0.4) p.push(x, y, 2.6); }
    if (p.length > from + 3) line(p.slice(from));
  });
  const end = e => { if (now?.id !== e.pointerId) return; strokes.push(now.p); now = null; clearTimeout(timer); timer = setTimeout(look, PAUSE); };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  const again = list => { strokes = list; run++; text = ''; clearTimeout(timer); redraw(); if (strokes.length) timer = setTimeout(look, 200); else hello(); };
  hello();
  const win = panel('Write a function', [canvas, read, make('div', { className: 'act' },
    make('button', { className: 'plain', textContent: 'Undo', tap: () => again(strokes.slice(0, -1)) }), make('button', { className: 'plain', textContent: 'Clear', tap: () => again([]) }), use)], { id: 'pad', w });
  win.closed = () => { clearTimeout(timer); run++; };
  return win;
}
