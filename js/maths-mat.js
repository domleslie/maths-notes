// A mat with pieces that are dragged, snapped together, turned and taken away. Algebra tiles and fraction bars use it.
import { BLUE, bench, button, drag } from './maths-kit.js';

export const W = 640, TRAY = 62, H = 400; // the tray of pieces is along the top
const SNAP = 9;

/**
 * spec: {
 *   kind, title, d: what is kept (plain data with `pieces`: [{ k, x, y, … }])
 *   tray: [{ k, … }] pieces to take;  trayPicture(c, piece, x, y, w)  draws one in the tray, centred
 *   size(piece): [w, h];  piece(c, p);  back?(c), over?(c): drawn under and over the pieces
 *   tools(b, change): elements above;  picked: [[name, fn(piece) → changed piece or null, when(piece)]]
 *   moved?(): something was changed by hand;  put()
 * }
 */
export function mat(app, spec, item) {
  const { d } = spec, past = [];
  let sel = null, held = null, b = null;
  const box = p => { const [w, h] = spec.size(p); return { x0: p.x, y0: p.y, x1: p.x + w, y1: p.y + h, w, h }; };
  const hitAt = (x, y, slack) => d.pieces.findLast(p => { const q = box(p); return x >= q.x0 - slack && x <= q.x1 + slack && y >= q.y0 - slack && y <= q.y1 + slack; });
  const keep = p => { const [w, h] = spec.size(p); p.x = Math.max(0, Math.min(W - w, p.x)); p.y = Math.max(TRAY, Math.min(H - h, p.y)); };
  const remember = () => { past.push(JSON.stringify(d)); if (past.length > 60) past.shift(); };
  const slot = W / spec.tray.length;

  /** Pull the edges of a piece onto its neighbours'. */
  const snap = p => {
    const a = box(p); let dx = null, dy = null;
    const near = (now, v) => (Math.abs(v) < SNAP && (now === null || Math.abs(v) < Math.abs(now)) ? v : now);
    for (const q of d.pieces) {
      if (q === p) continue;
      const o = box(q);
      if (a.x0 > o.x1 + SNAP || a.x1 < o.x0 - SNAP || a.y0 > o.y1 + SNAP || a.y1 < o.y0 - SNAP) continue;
      for (const v of [o.x0 - a.x0, o.x1 - a.x0, o.x0 - a.x1, o.x1 - a.x1]) dx = near(dx, v);
      for (const v of [o.y0 - a.y0, o.y1 - a.y0, o.y0 - a.y1, o.y1 - a.y1]) dy = near(dy, v);
    }
    p.x += dx ?? 0; p.y += dy ?? 0;
  };

  const chosen = app.make('div', { style: 'display:contents' });
  const drawChosen = () => {
    const p = sel;
    chosen.replaceChildren(
      ...spec.picked.filter(([, , when]) => p && (!when || when(p))).map(([name, fn]) => button(app, name, () => { remember(); fn(p); keep(p); spec.moved?.(); draw(); })),
      ...(p ? [
        button(app, 'Copy', () => { remember(); const q = { ...p, x: p.x + 16, y: p.y + 16 }; keep(q); d.pieces.push(q); sel = q; spec.moved?.(); draw(); }),
        button(app, 'Remove', () => { remember(); d.pieces.splice(d.pieces.indexOf(p), 1); sel = null; spec.moved?.(); draw(); }),
      ] : []),
      app.make('button', { textContent: 'Undo', className: 'end', disabled: !past.length, press: () => { if (past.length) { Object.assign(d, JSON.parse(past.pop())); sel = null; draw(); } } }),
      app.make('button', { textContent: 'Clear', disabled: !d.pieces.length, press: () => { remember(); d.pieces = []; sel = null; spec.moved?.(); draw(); } }));
  };
  const paint = c => {
    c.fillStyle = '#eef1f3'; c.fillRect(0, 0, W, TRAY);
    spec.tray.forEach((p, i) => spec.trayPicture(c, p, slot * (i + 0.5), TRAY / 2, slot));
    spec.back?.(c);
    for (const p of d.pieces) if (p !== held?.p) spec.piece(c, p);
    spec.over?.(c);
    if (held) { c.save(); c.globalAlpha = held.p.y < TRAY - 12 && held.moved ? 0.35 : 0.9; spec.piece(c, held.p); c.restore(); }
    if (sel) { const q = box(sel); c.strokeStyle = BLUE; c.lineWidth = 3; c.strokeRect(q.x0 - 2, q.y0 - 2, q.w + 4, q.h + 4); }
  };
  const draw = () => { b.draw(); drawChosen(); };

  b = bench(app, {
    id: spec.kind, title: spec.title, w: 664, item, size: () => ({ w: W, h: H }), paint,
    foot: chosen, controls: [...spec.tools(() => { sel = null; draw(); }, remember)],
    put: () => { if (!d.pieces.length) { b.say('Put some pieces on the mat first.'); return null; } return spec.put(); },
  });
  drag(b.canvas, {
    start(e) {
      const [x, y] = b.at(e); b.say();
      if (y < TRAY) {
        const kind = spec.tray[Math.max(0, Math.min(spec.tray.length - 1, Math.floor(x / slot)))], [w, h] = spec.size(kind);
        remember();
        const p = { ...kind, x: x - w / 2, y: y - h / 2 };
        d.pieces.push(p); sel = p; held = { p, dx: w / 2, dy: h / 2, x, y, fresh: true };
      } else {
        const p = hitAt(x, y, 0) ?? hitAt(x, y, e.pointerType === 'touch' ? 9 : 4);
        if (!p) { sel = null; draw(); return false; }
        remember(); sel = p; held = { p, dx: x - p.x, dy: y - p.y, x, y };
        d.pieces.splice(d.pieces.indexOf(p), 1); d.pieces.push(p); // on top
      }
      draw(); return true;
    },
    move(e) {
      const [x, y] = b.at(e);
      if (!held.moved && Math.hypot(x - held.x, y - held.y) < 5) return;
      held.moved = true; held.p.x = x - held.dx; held.p.y = y - held.dy; b.later();
    },
    end(e, lost) {
      const { p, fresh, moved } = held; held = null;
      if (fresh && (!moved || lost)) { // a tap in the tray puts one on the mat, beside the last
        const [w, h] = spec.size(p); let spot = null;
        for (let y = TRAY + 12; !spot && y + h < H - 34; y += 12) for (let x = 12; !spot && x + w < W - 8; x += 12) if (!d.pieces.some(q => { if (q === p) return false; const o = box(q); return x < o.x1 + 6 && x + w > o.x0 - 6 && y < o.y1 + 6 && y + h > o.y0 - 6; })) spot = [x, y];
        [p.x, p.y] = spot ?? [12, TRAY + 12]; spec.moved?.();
      } else if (moved) {
        if (p.y + spec.size(p)[1] / 2 < TRAY) { d.pieces.splice(d.pieces.indexOf(p), 1); sel = null; } else { snap(p); keep(p); }
        spec.moved?.();
      } else past.pop(); // only a tap
      draw();
    },
  });
  drawChosen(); if (!d.pieces.length) b.say('Drag pieces from the top row. Tap one to change it. Drag it back to the top to remove it.');
  return { b, draw, remember };
}

/** Pieces moved so that they start at 0, 0, for the page. */
export function cropped(d, size, room = [0, 0, 0, 0]) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of d.pieces) { const [w, h] = size(p); x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x + w); y1 = Math.max(y1, p.y + h); }
  const [l, t, r, b] = room;
  return { x: x0 - l, y: y0 - t, w: x1 - x0 + l + r, h: y1 - y0 + t + b };
}

