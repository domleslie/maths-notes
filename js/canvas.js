// The writing surface: draws the pages and turns Pencil and finger input into strokes.
//
// Speed notes
// - Ink is drawn straight from the pointer event, never queued for a later frame.
// - `base` holds everything finished. `top` holds only the last few millimetres of
//   the current stroke (plus the predicted tip) and whatever is being dragged.
// - Lifting the Pencil never redraws the page, so quick writing stays quick.

import {
  uid, shapeOf, boxOf, drawStroke, overlaps, unionBox, strokeHit, cutStroke,
  lassoHits, transformed, inkStyle, hull, HIGHLIGHT_ALPHA,
} from './geometry.js';
import { makeShape, levelled, recognise, isScribble } from './shapes.js';
import { placeGraph, snapToGraph } from './graph.js';
import { drawItem, tapTarget } from './items.js';
import { hand, inHand, besidePencil, pencilBusy } from './hand.js';
import { sheet } from './assets.js';
import { night, shaded } from './dark.js';
import { drift, settle, typing, wasTyping } from './viewport.js';

export const A4 = { w: 794, h: 1123 };
const GAP = 44, EDGE = 14;
const WIDTH_STEP = 0.12;
const HOLD_MS = 420, STILL = 9; // how long the Pencil must rest, and how far (CSS px) it may tremble meanwhile
// Just after writing, a contact wider than this (CSS px) is a palm. At other times size says nothing:
// Safari on iPad reports 42 px for a light fingertip and over 80 for a flat one.
const PALM = 100;

// How each pen turns pressure, direction and tilt into thickness.
//   press: how strongly pressure counts, compared with the pressure setting
const PENS = {
  pen: { press: 1 },
  fountain: { press: 1.1, nib: true },
  brush: { press: 2.1 },
  pencil: { press: 0.7, tilt: true },
  dash: { press: 0 },
};
const LASER_MS = 1100;

export const newPage = paper => ({ id: uid(), ...A4, paper, items: [] });
// Covers always sit on top of whatever they hide.
const inOrder = items => (items.some(it => it.t === 'k') ? [...items.filter(it => it.t !== 'k'), ...items.filter(it => it.t === 'k')] : items);

// Where the page's corner is in the browser's own measure: 0, 0 unless iPadOS has moved the app.
const corner = { x: 0, y: 0 };
const X = e => e.clientX - corner.x, Y = e => e.clientY - corner.y;
const all = new Set();
const writing = () => { for (const s of all) if (s.act) return true; return false; };

export class Surface {
  /**
   * opts: live settings object (tool, colours, sizes, switches)
   * on:   callbacks { change, view, select, placed, stats, hint, tap }
   * tools: ruler, protractor and compass
   * frame: an element the size of the window, if `host` shows only a part of it
   */
  constructor(host, opts, on, tools, frame = host) {
    this.host = host; this.frame0 = frame; this.opts = opts; this.on = on; this.tools = tools;
    this.replay = null;    // { from, to, now }: ink written later than `now` is faded
    [this.base, this.top] = host.querySelectorAll('canvas');
    this.b = shaded(this.base.getContext('2d', { alpha: false }));
    this.t = shaded(this.top.getContext('2d'));
    this.pages = [newPage('grid')];
    this.view = { s: 1, x: 0, y: 0 };
    this.past = []; this.future = [];
    this.sel = null;       // { page: id, ids: Set }
    this.act = null;       // what the Pencil is doing now
    this.fingers = new Map();
    this.ignored = new Set();
    all.add(this);
    this.inset = 56;       // height covered by the toolbar
    this.foot = 0;         // height covered at the bottom
    this.pad = [0, 0];     // width covered at the left and right
    this.port = null;      // the only part that shows, as [x0, y0, x1, y1]
    this.bind();
    this.resize(true);
  }

  // The hand is the same whichever page it writes on.
  get lastPen() { return hand.last; }
  set lastPen(t) { hand.last = t; }
  get penSeen() { return hand.seen; }
  set penSeen(v) { hand.seen = v; }

  /** The space the bars leave has changed. */
  room({ inset, pad, foot }) {
    if (this.act) { this.waiting = { inset, pad, foot }; return; } // never move the page under the Pencil
    const same = inset === this.inset && pad.join() === this.pad.join();
    Object.assign(this, { inset, pad, foot });
    if (same) { this.clampView(); this.redraw(); } else this.fit();
  }
  /** The middle of the part of the page that shows. */
  get middle() { return [(this.W + this.pad[0] - this.pad[1]) / 2, (this.H - this.foot + this.inset) / 2]; }

  // ---------- pages, history ----------

  load(pages, at = 0) {
    if (this.act) this.up({ pointerId: this.act.id, type: 'pointercancel' });
    this.pages = pages; this.past = []; this.future = []; this.sel = null; this.replay = null;
    this.layout(); this.current = Math.min(at, pages.length - 1); this.fit(); this.on.select();
  }
  /** True when the Pencil has been up for a moment, so slower work will not be felt. */
  get idle() { return !writing() && performance.now() - this.lastPen > 400; }

  /** Replace the pages, remembering `before` for undo. */
  commit(pages, before = this.pages) {
    this.past.push(before);
    if (this.past.length > 200) this.past.shift();
    this.future = [];
    this.pages = pages;
    this.layout();
    this.on.change();
  }
  step(from, to) {
    if (!from.length || this.act) return;
    to.push(this.pages);
    this.pages = from.pop();
    this.select(null);
    this.layout(); this.clampView(); this.redraw(); this.on.change();
  }
  undo() { this.step(this.past, this.future); }
  redo() { this.step(this.future, this.past); }

  withItems(i, items) { return this.pages.map((p, k) => (k === i ? { ...p, items } : p)); }
  addItem(i, item) { this.commit(this.withItems(i, [...this.pages[i].items, { at: Date.now(), ...item }])); }
  /** Swap one item for a changed copy without adding an undo step. */
  preview(item) {
    this.pages = this.pages.map(p => (p.items.some(it => it.id === item.id) ? { ...p, items: p.items.map(it => (it.id === item.id ? item : it)) } : p));
    this.later();
  }

  insertPages(at, pages) {
    const p = [...this.pages]; p.splice(at, 0, ...pages);
    this.select(null); this.commit(p); this.goTo(at);
  }
  /** The same pages in another order, or fewer or more of them. */
  arrange(pages) {
    const at = this.pages[this.current ?? 0]?.id;
    this.select(null); this.commit(pages);
    this.goTo(Math.max(0, pages.findIndex(p => p.id === at)));
  }
  insertPage(at, paper) { this.insertPages(at, [newPage(paper)]); }
  removePage(i) {
    if (this.pages.length === 1) return;
    this.select(null); this.commit(this.pages.filter((_, k) => k !== i));
    this.clampView(); this.redraw();
  }
  /** Change the paper on some pages; PDF pages keep their own. */
  setPaper(paper, which = () => true) {
    this.select(null);
    this.commit(this.pages.map((p, k) => (which(k) && !p.pdf && p.paper !== paper ? { ...p, paper } : p)));
    this.redraw();
  }
  updatePage(i, change) {
    this.select(null);
    this.commit(this.pages.map((p, k) => (k === i ? { ...p, ...change } : p)));
    this.redraw();
  }

  // ---------- layout and view ----------

  layout() {
    let y = 0;
    this.tops = this.pages.map(p => { const t = y; y += p.h + GAP; return t; });
    this.docW = Math.max(...this.pages.map(p => p.w));
    this.docH = y;
  }
  left(i) { return (this.docW - this.pages[i].w) / 2; }

  resize(first) {
    if (this.act) this.up({ pointerId: this.act.id, type: 'pointercancel' });
    const mid = first ? null : this.toDoc(this.W / 2, this.inset), wide = this.W;
    this.dpr = Math.min(3, window.devicePixelRatio || 1);
    this.W = this.frame0.clientWidth; this.H = this.frame0.clientHeight;
    if (!this.host.clientWidth) { for (const c of [this.base, this.top]) c.width = c.height = 1; return; } // not showing
    for (const c of [this.base, this.top]) {
      if (this.frame0 !== this.host) Object.assign(c.style, { width: this.W + 'px', height: this.H + 'px' });
      c.width = Math.round(this.W * this.dpr); c.height = Math.round(this.H * this.dpr);
    }
    this.layout();
    if (!first && wide === this.W) { this.clampView(); this.redraw(); return; } // only the height changed, so stay where we were
    this.fit();
    if (mid) { this.view.y = this.inset - mid[1] * this.view.s; this.clampView(); this.redraw(); }
  }
  fitScale() { return (this.W - this.pad[0] - this.pad[1] - EDGE * 2) / this.docW; }
  /** How far in the page is, where 1 fits the width. */
  get zoom() { return this.view.s / Math.min(this.fitScale(), 2); }
  fit() {
    const at = this.current ?? 0;
    this.view.s = Math.min(this.fitScale(), 2);
    this.view.x = (this.W - this.docW * this.view.s) / 2;
    this.goTo(Math.min(at, this.pages.length - 1));
  }
  goTo(i) { this.stopGlide(); this.view.y = this.inset + EDGE - this.tops[i] * this.view.s; this.clampView(); this.redraw(); }
  zoomTo(s, cx = this.middle[0], cy = this.middle[1]) {
    s = Math.max(Math.min(0.4, this.fitScale()), Math.min(8, s));
    const [dx, dy] = this.toDoc(cx, cy);
    this.view = { s, x: cx - dx * s, y: cy - dy * s };
    this.clampView(); this.redraw();
  }
  /** Scrolls just enough to show an item. */
  reveal(i, it) {
    this.stopGlide();
    const top = (this.tops[i] + it.y) * this.view.s + this.view.y, over = top + it.h * this.view.s + 16 - (this.H - this.foot), under = this.inset + 12 - top;
    if (over > 0) this.view.y -= Math.min(over, -under); else if (under > 0) this.view.y += under; else return;
    this.clampView(); this.redraw();
  }
  clampView() {
    const v = this.view;
    v.s = Math.max(Math.min(0.4, this.fitScale()), Math.min(8, v.s));
    this.tools.draw();
    const w = this.docW * v.s, h = this.docH * v.s;
    const [l, r] = this.pad, free = this.W - l - r;
    v.x = w + EDGE * 2 <= free ? l + (free - w) / 2 : Math.min(l + EDGE, Math.max(this.W - r - w - EDGE, v.x));
    const top = this.inset + EDGE;
    v.y = Math.min(top, Math.max(Math.min(top, (this.H - this.foot) * 0.6 - h), v.y));
    const mid = this.toDoc(0, this.middle[1])[1];
    this.current = this.pageAtY(mid);
    this.on.view();
  }
  toDoc(x, y) { return [(x - this.view.x) / this.view.s, (y - this.view.y) / this.view.s]; }
  pageAtY(y) {
    let i = this.tops.length - 1;
    while (i > 0 && y < this.tops[i] - GAP / 2) i--;
    return i;
  }
  toPage(i, x, y) { const [dx, dy] = this.toDoc(x, y); return [dx - this.left(i), dy - this.tops[i]]; }

  // ---------- drawing ----------

  aim(ctx, i) {
    const k = this.dpr * this.view.s;
    ctx.setTransform(k, 0, 0, k,
      this.dpr * (this.view.x + this.left(i) * this.view.s),
      this.dpr * (this.view.y + this.tops[i] * this.view.s));
  }
  clipPage(ctx, i) { const p = this.pages[i]; ctx.beginPath(); ctx.rect(0, 0, p.w, p.h); ctx.clip(); }

  redraw() {
    cancelAnimationFrame(this.frame); this.frame = 0;
    // A stroke being written lives only on `base`, so wait until it is finished.
    if (this.act?.kind === 'ink' && !this.act.snap) { this.stale = true; return; }
    this.stale = false;
    const c = this.b;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#d5dade';
    c.fillRect(0, 0, this.base.width, this.base.height);
    const [l, t, r, b] = this.port ?? [0, 0, this.W, this.H], [vx0, vy0] = this.toDoc(l, t), [vx1, vy1] = this.toDoc(r, b);
    this.pages.forEach((p, i) => {
      const top = this.tops[i], left = this.left(i);
      if (top > vy1 || top + p.h < vy0) return;
      const seen = { x0: vx0 - left, y0: vy0 - top, x1: vx1 - left, y1: vy1 - top };
      c.save();
      this.aim(c, i);
      c.fillStyle = 'rgba(30,41,55,.14)'; c.fillRect(-1, 0, p.w + 2, p.h + 2.5);
      c.fillStyle = '#fff'; c.fillRect(0, 0, p.w, p.h);
      this.clipPage(c, i);
      if (p.pdf) {
        const s = sheet(p.pdf, p.w * this.view.s * this.dpr);
        if (s) c.drawImage(s, 0, 0, p.w, p.h);
      }
      drawPaper(c, p);
      // Lines that a tool points at, such as Check my working. They are never saved or shared.
      for (const m of this.marks ?? []) if (m.page === p.id) { c.fillStyle = 'rgba(217, 119, 6, .18)'; c.fillRect(m.box.x0 - 8, m.box.y0 - 6, m.box.x1 - m.box.x0 + 16, m.box.y1 - m.box.y0 + 12); }
      const items = this.act?.items && this.act.page === i ? this.act.items : p.items;
      const lifted = this.act?.lift && this.act.page === i ? this.sel.ids : null;
      const r = this.replay;
      for (const it of inOrder(items)) {
        if (lifted?.has(it.id) || !overlaps(boxOf(it), seen)) continue;
        const faded = r && it.at > r.now && it.at <= r.to;
        if (faded) { c.save(); c.globalAlpha = 0.12; c.beginPath(); }
        if (faded && it.t === 's') for (const q of shapeOf(it).runs) { c.lineWidth = q.w; c.strokeStyle = it.c; c.stroke(q.path); }
        else if (!faded) drawItem(c, it);
        if (faded) c.restore();
      }
      c.restore();
    });
    if ((!this.act || this.act.kind === 'move') && !this.laser) this.drawTop();
  }
  later() { if (!this.frame) this.frame = requestAnimationFrame(() => this.redraw()); }

  clearTop() { this.t.setTransform(1, 0, 0, 1, 0, 0); this.t.clearRect(0, 0, this.top.width, this.top.height); }

  /** Selection outline, and the selected items while they are being moved. */
  drawTop(move) {
    this.clearTop();
    if (!this.sel) return;
    const i = this.pages.findIndex(p => p.id === this.sel.page);
    if (i < 0) return;
    const chosen = this.selected(), c = this.t;
    c.save();
    this.aim(c, i);
    if (move) {
      c.save(); this.clipPage(c, i);
      for (const it of chosen) drawItem(c, transformed(it, move));
      c.restore();
    }
    const b = this.selBox(move), px = 1 / this.view.s;
    c.strokeStyle = '#0f766e'; c.lineWidth = 1.5 * px; c.setLineDash([6 * px, 5 * px]);
    c.strokeRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
    if (this.opts.tool === 'lasso') {
      c.setLineDash([]); c.fillStyle = '#fff';
      c.beginPath(); c.arc(b.x1, b.y1, 8 * px, 0, 7); c.fill(); c.stroke();
    }
    c.restore();
  }

  // ---------- selection ----------

  select(sel) { this.sel = sel; this.drawTop(); this.on.select(); }
  selPage() { return this.sel ? this.pages.findIndex(p => p.id === this.sel.page) : -1; }
  selected() { const p = this.pages[this.selPage()]; return p ? p.items.filter(it => this.sel.ids.has(it.id)) : []; }
  selBox(move) {
    const b = unionBox(this.selected()), m = 8 / this.view.s;
    const { ox = 0, oy = 0, k = 1, dx = 0, dy = 0 } = move ?? {};
    return {
      x0: ox + (b.x0 - ox) * k + dx - m, y0: oy + (b.y0 - oy) * k + dy - m,
      x1: ox + (b.x1 - ox) * k + dx + m, y1: oy + (b.y1 - oy) * k + dy + m,
    };
  }
  /** Selection box in screen coordinates, for placing the button strip. */
  selScreenBox() {
    return this.screenBox(this.selPage(), this.selBox());
  }
  screenBox(i, b) {
    const { s, x, y } = this.view, L = this.left(i), T = this.tops[i];
    return { x0: x + (b.x0 + L) * s, y0: y + (b.y0 + T) * s, x1: x + (b.x1 + L) * s, y1: y + (b.y1 + T) * s };
  }
  editSelection(fn) {
    const i = this.selPage(); if (i < 0) return;
    this.commit(this.withItems(i, this.pages[i].items.flatMap(it => (this.sel.ids.has(it.id) ? fn(it) : [it]))));
    if (!this.selected().length) this.sel = null;
    this.redraw(); this.on.select();
  }
  deleteSelection() { this.editSelection(() => []); }
  duplicateSelection() {
    const i = this.selPage();
    const copies = this.selected().map(it => ({ ...transformed(it, { dx: 24, dy: 24 }), id: uid(), at: Date.now() }));
    this.commit(this.withItems(i, [...this.pages[i].items, ...copies]));
    this.sel = { page: this.sel.page, ids: new Set(copies.map(c => c.id)) };
    this.redraw(); this.on.select();
  }

  // ---------- input ----------

  bind() {
    const h = this.host, on = (n, f) => h.addEventListener(n, f, { passive: false });
    on('pointerdown', e => this.down(e));
    on('pointermove', e => this.move(e));
    on('pointerup', e => this.up(e));
    on('pointercancel', e => this.up(e));
    on('wheel', e => this.wheel(e));
    on('contextmenu', e => e.preventDefault());
    // Stops Scribble, the magnifier and page zoom from swallowing quick strokes.
    for (const n of ['touchstart', 'touchmove', 'touchend']) on(n, e => { if (e.cancelable) e.preventDefault(); });
    // When no finger is left on the glass, forget any whose lift was never reported (a system swipe can take it).
    const lost = () => { this.fingers.clear(); this.ignored.clear(); this.pan = null; };
    let touches = 0;
    for (const n of ['touchstart', 'touchend', 'touchcancel']) {
      on(n, e => { touches = e.touches.length; if (!touches) setTimeout(() => { if (!touches && this.act?.type !== 'touch') lost(); }, 100); });
    }
    addEventListener('visibilitychange', () => { if (document.hidden) lost(); }, true);
    let from = null; // pinching on a Mac trackpad in Safari
    for (const n of ['gesturestart', 'gesturechange']) {
      document.addEventListener(n, e => {
        e.preventDefault();
        if (navigator.maxTouchPoints || this.act || !h.contains(e.target)) return;
        if (n === 'gesturestart') from = this.view.s; else if (from) this.zoomTo(from * e.scale, X(e), Y(e));
      }, { passive: false });
    }
    window.addEventListener('resize', () => this.resize());
    // Turning the iPad can report the new size only after `resize`. The old picture would be stretched, with ink beside the Pencil.
    new ResizeObserver(() => { if (!this.act) this.check(); }).observe(this.frame0);
    // iPadOS can throw away canvas contents while the app is in the background.
    for (const n of ['visibilitychange', 'pageshow']) addEventListener(n, () => document.hidden || this.later(), true);
  }

  down(e) {
    e.preventDefault();
    // The first touch after typing only finishes the text.
    if (document.activeElement !== document.body) document.activeElement?.blur?.();
    if (wasTyping()) return;
    this.check();
    if (e.pointerType === 'touch') {
      if (!this.opts.finger || this.penSeen || this.fingers.size) return this.fingerDown(e);
      // Drawing with a finger: a second finger soon after the first means scroll or zoom, not draw.
      if (this.act?.type === 'touch') {
        if (performance.now() - this.act.t0 > 600) { this.ignored.add(e.pointerId); return; }
        const { id, screen } = this.act;
        this.abandon();
        this.fingers.set(id, { x: screen[0], y: screen[1] });
        return this.fingerDown(e);
      }
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.pointerType === 'pen') this.penSeen = true;
    if (this.act) this.up({ pointerId: this.act.id, type: 'pointerup' });
    for (const s of all) s.dropFingers(); // the hand may rest on the page beside
    this.stopGlide();
    if (this.laser && this.opts.tool !== 'laser') this.laserOff();
    this.host.setPointerCapture?.(e.pointerId);
    const part = this.tools.grabs(X(e), Y(e), false);
    if (part) {
      this.act = { id: e.pointerId, kind: 'tool' };
      this.tools.start(e.pointerId, X(e), Y(e), part);
      return;
    }
    this.lastPen = performance.now();
    const page = this.pageAtY(this.toDoc(X(e), Y(e))[1]);
    const act = { id: e.pointerId, page, type: e.pointerType, sx: X(e), sy: Y(e), screen: [X(e), Y(e)], t0: performance.now() };
    const p = this.toPage(page, X(e), Y(e));
    act.from = act.to = p;
    this.act = act;
    if (this.takeHold(act, p, 15)) return;
    // With any other tool the Pencil writes, even on top of a selected graph.
    if (this.sel && this.opts.tool === 'lasso' && this.grabSelection(act, p)) return;
    if (this.sel) this.select(null);
    if (this.opts.tool !== 'eraser' && this.opts.tool !== 'laser') act.tap = tapTarget(this.pages[page].items, ...p);
    // Button 32 is the eraser end of styluses that have one.
    const tool = e.buttons & 32 ? 'eraser' : this.opts.tool;
    act.kind = { pen: 'ink', hl: 'ink', eraser: 'erase', lasso: 'lasso', shape: 'shape', graph: 'graph', laser: 'laser', cover: 'cover' }[tool];
    if (tool === 'shape' && this.opts.shape === 'auto') { act.kind = 'ink'; act.auto = true; }
    if (act.kind === 'ink' || act.kind === 'shape') act.guide = this.tools.guide(X(e), Y(e));
    if (act.guide) act.from = act.to = this.at(act, e);
    if (act.guide?.start) { act.kind = 'edge'; act.from = this.toPage(page, ...act.guide.start); }
    if (act.kind === 'ink') this.inkStart(act, tool === 'hl' ? 'hl' : 'pen', e);
    else if (act.kind === 'laser') { this.laser ??= []; this.laser.push([]); this.shine(act.page, [e]); }
    else if (act.kind === 'erase') { act.items = this.pages[page].items; act.before = this.pages; this.erase(act, p); }
    else if (act.kind === 'lasso') act.poly = [p];
    else if (act.kind === 'shape') this.dragShape(act);
  }

  /** Ink must land under the Pencil: put right anything that moved or resized the page without saying so. */
  check() {
    if (typing()) return; // the page is meant to be shifted while the keyboard is open
    const d = drift();
    if (d.scroll || d.view || d.scale) settle(false);
    const r = this.frame0.getBoundingClientRect();
    corner.x = r.left; corner.y = r.top;
    if (!this.act && (this.frame0.clientWidth !== this.W || this.frame0.clientHeight !== this.H)) this.resize();
  }

  /** Something on the page that can be dragged by itself, such as the point of a tangent. */
  takeHold(act, p, reach) {
    if (this.opts.tool === 'eraser' || this.opts.tool === 'laser') return false;
    act.grab = this.on.grab?.(act.page, p, reach / this.view.s);
    if (!act.grab) return false;
    act.kind = 'grab'; act.guide = null;
    return true;
  }

  /** Page position of an event, following a ruler or compass edge if the stroke started on one. */
  at(act, e) { return act.guide ? this.toPage(act.page, ...act.guide.to(X(e), Y(e))) : this.toPage(act.page, X(e), Y(e)); }

  /** The Pencil positions an event brings, each one once and in order. */
  samples(act, e) {
    let list = e.getCoalescedEvents?.() ?? [];
    if (!list.length) return [e];
    // Positions reported in another frame than the event itself are moved to where the Pencil is.
    const end = list.at(-1), dx = X(e) - X(end), dy = Y(e) - Y(end);
    if (Math.hypot(dx, dy) > (Math.abs(e.timeStamp - end.timeStamp) < 1 ? 12 : 60)) {
      this.moved = (this.moved ?? 0) + 1;
      list = list.map(c => ({ clientX: c.clientX + dx, clientY: c.clientY + dy, pressure: c.pressure, altitudeAngle: c.altitudeAngle, tiltX: c.tiltX, tiltY: c.tiltY, timeStamp: c.timeStamp }));
    }
    // Safari on iPad can send the same positions again with the next event, which makes a stroke jump back and retrace itself.
    const all = list.length;
    list = list.filter(c => { if (c.timeStamp < act.newest) return false; act.newest = c.timeStamp; return true; });
    this.repeats = (this.repeats ?? 0) + all - list.length;
    return list.length ? list : [e];
  }

  move(e) {
    if (e.pointerType === 'touch' && this.act?.id !== e.pointerId) return this.fingerMove(e);
    const act = this.act;
    if (!act || act.id !== e.pointerId) return;
    this.lastPen = performance.now();
    act.screen = [X(e), Y(e)];
    const events = this.samples(act, e);
    if (act.kind === 'tool') { this.tools.move(act.id, X(e), Y(e)); return; }
    act.to = this.at(act, e);
    switch (act.kind) {
      case 'ink': this.inkMove(act, events, e); break;
      case 'erase': for (const c of events) this.erase(act, this.toPage(act.page, X(c), Y(c))); break;
      case 'lasso':
        for (const c of events) act.poly.push(this.toPage(act.page, X(c), Y(c)));
        this.drawLasso(act); break;
      case 'edge': this.drawEdge(act); break;
      case 'grab': act.grab.move(...act.to); break;
      case 'laser': this.shine(act.page, events); break;
      case 'shape': this.dragShape(act); break;
      case 'cover':
      case 'graph': this.dragGraph(act); break;
      case 'move': act.moved ||= Math.hypot(X(e) - act.sx, Y(e) - act.sy) > 4;
        if (act.moved) {
          if (!act.lift) { act.lift = true; this.redraw(); this.on.select(); }
          this.drawTop(this.moveOf(act));
        }
    }
    this.on.stats?.(e, events.length);
  }

  /** Drop what is being drawn, as if it had never started. */
  abandon() {
    const { act } = this;
    clearTimeout(act.hold);
    this.act = null; this.lastPen = -1e9;
    if (act.kind === 'ink') this.inkRelease();
    if (act.kind === 'grab') act.grab.end();
    if (act.kind === 'tool') this.tools.end(act.id);
    if (act.guide) this.tools.say(null);
    this.clearTop(); this.redraw();
  }

  up(e) {
    if (this.tools.end(e.pointerId) && this.act?.id !== e.pointerId) return;
    if (this.fingers.has(e.pointerId) || this.ignored.has(e.pointerId)) return this.fingerUp(e);
    const act = this.act;
    if (!act || act.id !== e.pointerId) return;
    this.lastPen = performance.now();
    clearTimeout(act.hold);
    this.act = null;
    if (this.waiting) { const w = this.waiting; this.waiting = null; setTimeout(() => this.room(w)); }
    if (act.kind === 'tool') { this.tools.end(act.id); return; }
    if (act.guide) this.tools.say(null);
    if (act.tap && Math.hypot(act.to[0] - act.from[0], act.to[1] - act.from[1]) * this.view.s < 6 && !(act.pts && strokeSpan(act.pts) * this.view.s > 6)) {
      if (act.kind === 'ink') this.inkRelease();
      act.done = true; this.clearTop(); this.redraw();
      this.on.tap(act.page, act.tap, act.from);
      return;
    }
    const { page } = act, items = this.pages[page].items;
    switch (act.kind) {
      case 'ink': this.inkEnd(act); act.done = true; break;
      case 'erase':
        if (act.items !== items) this.commit(this.withItems(page, act.items), act.before);
        this.clearTop(); if (this.frame) this.redraw(); break;
      case 'lasso': this.lassoEnd(act); break;
      case 'grab': act.grab.end(); break;
      case 'edge':
      case 'shape': {
        this.clearTop();
        const s = act.kind === 'edge' ? this.edgeLine(act) : this.shapeOf(act);
        if (s) { this.addItem(page, s); this.paint(page, s); }
        break;
      }
      case 'graph': {
        const g = this.keepOnPage(page, placeGraph(this.opts.graph, act.from, act.to));
        this.addItem(page, g); this.redraw();
        this.on.placed(this.pages[page].id, g); break;
      }
      case 'cover': {
        const k = this.coverOf(act);
        if (k) { this.addItem(page, k); this.redraw(); }
        this.clearTop(); break;
      }
      case 'move': {
        const m = act.moved && this.moveOf(act);
        if (m) this.editSelection(it => [transformed(it, m)]);
        else { this.redraw(); this.on.select(); }
      }
    }
  }

  /** Draw one new item on top of the finished page. */
  paint(page, item) {
    this.b.save(); this.aim(this.b, page); this.clipPage(this.b, page);
    drawStroke(this.b, item); this.b.restore();
  }

  // ---------- pen and highlighter ----------

  widthFor(act, e) {
    if (act.tool === 'hl') return this.opts.hlSize;
    const pen = PENS[act.pen], k = act.type === 'pen' ? this.opts.pressure * pen.press : 0;
    const feel = 0.35 + 1.3 * (e.pressure || 0) ** 0.7;
    act.feel = act.feel === undefined ? feel : act.feel + (feel - act.feel) * 0.4;
    let w = this.opts.penSize * Math.max(0.2, 1 + k * (act.feel - 1));
    if (pen.nib) {
      // A slanted nib: thick one way, thin the other.
      const n = act.pts?.length, [x, y] = this.toPage(act.page, X(e), Y(e));
      const dx = n ? x - act.pts[n - 3] : 0, dy = n ? y - act.pts[n - 2] : 0, d = Math.hypot(dx, dy);
      const slant = d > 0.3 ? Math.abs(Math.sin(Math.atan2(dy, dx) + Math.PI / 4)) : 0.6;
      act.nib = act.nib === undefined ? 0.6 : act.nib + (slant - act.nib) * 0.25;
      w *= 0.55 + 0.85 * act.nib;
    }
    if (pen.tilt && act.type === 'pen') {
      // Lay the Pencil over to shade with its side.
      const lean = e.altitudeAngle ?? Math.PI / 2 - Math.hypot(e.tiltX || 0, e.tiltY || 0) * Math.PI / 180;
      const side = Math.max(0, Math.min(1, (0.85 - lean) / 0.45));
      act.side = act.side === undefined ? side : act.side + (side - act.side) * 0.25;
      w *= 1 + act.side * 8;
    }
    return w;
  }

  inkStart(act, tool, e) {
    act.tool = tool;
    act.pen = tool === 'pen' && !act.auto ? this.opts.pen : 'pen';
    act.look = act.pen === 'dash' ? { dash: true } : act.pen === 'pencil' ? { pencil: true } : {};
    act.c = tool === 'hl' ? this.opts.hlColour : this.opts.penColour;
    const w = this.widthFor(act, e);
    act.pts = [...act.from, w]; act.rw = w; act.mid = act.from;
    // Pen ink goes straight on the page. Highlighter is see-through, so the whole
    // stroke is kept on the top layer until it is finished.
    this.top.style.opacity = tool === 'hl' ? HIGHLIGHT_ALPHA : 1;
    this.top.style.mixBlendMode = tool !== 'hl' ? '' : night.on ? 'screen' : 'multiply';
    for (const c of [this.b, this.t]) {
      c.save(); this.aim(c, act.page); this.clipPage(c, act.page);
      c.lineCap = c.lineJoin = 'round'; c.strokeStyle = inkStyle(c, { c: act.c, ...act.look });
    }
    act.ctx = tool === 'hl' ? this.t : this.b;
    if (!act.look.dash) this.segment(act.ctx, act.from, null, [act.from[0] + 0.01, act.from[1]], w);
    this.armHold(act, e);
  }

  segment(c, a, ctrl, b, w) {
    c.lineWidth = w; c.beginPath(); c.moveTo(a[0], a[1]);
    if (ctrl) c.quadraticCurveTo(ctrl[0], ctrl[1], b[0], b[1]); else c.lineTo(b[0], b[1]);
    c.stroke();
  }

  inkMove(act, events, e) {
    if (act.snap) return this.snapMove(act);
    const near = 0.5 / this.view.s, P = act.pts;
    for (const c of events) {
      const [x, y] = this.at(act, c);
      const w = this.widthFor(act, c), n = P.length;
      const px = P[n - 3], py = P[n - 2], pw = P[n - 1];
      if (Math.hypot(x - px, y - py) < near) continue;
      const mid = [(px + x) / 2, (py + y) / 2];
      if (n > 3 && Math.abs(pw - act.rw) > WIDTH_STEP) act.rw = pw;
      if (!act.look.dash) this.segment(act.ctx, act.mid, n > 3 ? [px, py] : null, mid, act.rw);
      act.mid = mid;
      P.push(x, y, w);
    }
    if (act.look.dash) this.drawDashes(act);
    else if (act.tool === 'pen') this.drawTip(act, e);
    if (Math.hypot(X(e) - act.hx, Y(e) - act.hy) > STILL) this.armHold(act, e);
  }

  /** Dashes have to be spaced along the whole stroke, so it is drawn afresh each time. */
  drawDashes(act) {
    const c = this.t, w = act.pts[2];
    c.save(); this.clearTop(); c.restore();
    c.setLineDash([w * 3.2, w * 3]); c.lineWidth = w;
    for (const r of shapeOf({ pts: act.pts }).runs) c.stroke(r.path);
  }

  /** The end of the stroke: last recorded point plus where the Pencil is about to be. */
  drawTip(act, e) {
    const c = this.t, P = act.pts, n = P.length;
    this.wipeTip(act);
    const line = [act.mid, [P[n - 3], P[n - 2]]];
    if (this.opts.predict) {
      const ahead = e.getPredictedEvents?.() ?? [];
      for (const a of ahead.slice(0, 3)) if (Math.hypot(a.clientX - e.clientX, a.clientY - e.clientY) < 60) line.push(this.at(act, a));
    }
    c.lineWidth = act.rw; c.beginPath(); c.moveTo(...line[0]);
    for (const q of line.slice(1)) c.lineTo(...q);
    c.stroke();
    const xs = line.map(q => q[0]), ys = line.map(q => q[1]), m = act.rw + 2 / this.view.s;
    act.tip = [Math.min(...xs) - m, Math.min(...ys) - m, Math.max(...xs) + m, Math.max(...ys) + m];
  }
  wipeTip(act) { if (act.tip) this.t.clearRect(act.tip[0], act.tip[1], act.tip[2] - act.tip[0], act.tip[3] - act.tip[1]); act.tip = null; }

  inkRelease() { this.b.restore(); this.t.restore(); this.clearTop(); this.top.style.opacity = 1; this.top.style.mixBlendMode = ''; }

  inkEnd(act) {
    const P = act.pts, n = P.length, { tool, c, page, look } = act;
    if (act.auto && !act.snap && !act.guide && strokeSpan(P) * this.view.s > 24) this.tidy(act);
    if (act.snap) {
      this.inkRelease();
      const item = { id: uid(), t: 's', tool, c, pts: act.snap.pts, ...look, ...(act.snap.poly && { poly: true }) };
      this.addItem(page, item); this.paint(page, item);
      return;
    }
    if (tool === 'pen' && n > 3 && !look.dash) this.segment(this.b, act.mid, null, [P[n - 3], P[n - 2]], act.rw);
    this.inkRelease();
    const item = { id: uid(), t: 's', tool, c, pts: P.map(v => Math.round(v * 100) / 100), ...look };
    const gone = tool === 'pen' && !act.auto && this.scribbled(act);
    this.addItem(page, item);
    if (gone) {
      // Two steps, so one undo brings the ink back and keeps the scribble.
      const drop = new Set([item.id, ...gone]);
      this.commit(this.withItems(page, this.pages[page].items.filter(it => !drop.has(it.id))));
      this.stale = false; this.redraw();
      return;
    }
    if (this.stale) this.redraw();
    else if (tool === 'hl' || look.dash) this.paint(page, item);
    const inside = tool === 'pen' && this.opts.ring && !act.guide && this.ringed(act);
    if (inside) this.on.ring({ page: this.pages[page].id, ring: item.id, ids: inside });
  }

  /** Ids of the writing inside a loop just drawn around it, or null if this was not such a loop. */
  ringed({ pts: P, page }) {
    const n = P.length, b = strokeBox(P), w = b.x1 - b.x0, h = b.y1 - b.y0, s = this.view.s;
    if (Math.max(w, h) * s < 70 || Math.min(w, h) * s < 24) return null;
    if (Math.hypot(P[0] - P[n - 3], P[1] - P[n - 2]) > 0.3 * Math.max(w, h)) return null;
    let long = 0;
    const loop = [[P[0], P[1]]];
    for (let i = 3; i < n; i += 3) { long += Math.hypot(P[i] - P[i - 3], P[i + 1] - P[i - 2]); loop.push([P[i], P[i + 1]]); }
    if (long < 1.7 * Math.max(w, h) || long > 3.2 * (w + h)) return null;
    const ids = this.pages[page].items.slice(0, -1).filter(it => {
      if (it.t !== 's' || it.tool !== 'pen') return false;
      const q = boxOf(it);
      return q.x0 > b.x0 && q.x1 < b.x1 && q.y0 > b.y0 && q.y1 < b.y1 && lassoHits(it, loop);
    }).map(it => it.id);
    return ids.length > 1 ? ids : null; // a single stroke inside is more likely a ringed digit or a diagram
  }
  /** Turn the loop into a selection of what it went around. */
  useRing({ page, ring, ids }) {
    const i = this.pages.findIndex(p => p.id === page);
    if (i < 0) return;
    this.commit(this.withItems(i, this.pages[i].items.filter(it => it.id !== ring)));
    this.redraw(); this.select({ page, ids: new Set(ids) });
  }

  /** Ids of the strokes a scribble was drawn over, or null if it is ordinary writing. */
  scribbled(act) {
    // Pencil is left out because shading looks just like scribbling.
    if (!this.opts.scribble || act.pen === 'pencil' || act.pen === 'dash') return null;
    if (strokeSpan(act.pts) * this.view.s < 16 || !isScribble(act.pts)) return null;
    const area = hull(act.pts), P = act.pts, hit = [];
    const mine = strokeBox(P);
    let crossed = false;
    for (const it of this.pages[act.page].items) {
      if (it.t !== 's' || !overlaps(boxOf(it), mine) || !lassoHits(it, area)) continue;
      hit.push(it.id);
      for (let i = 3; i < P.length && !crossed; i += 3) {
        for (let k = 0; k <= 4 && !crossed; k++) {
          crossed = strokeHit(it, P[i - 3] + (P[i] - P[i - 3]) * k / 4, P[i - 2] + (P[i + 1] - P[i - 2]) * k / 4, 0.5);
        }
      }
    }
    return crossed ? hit : null;
  }

  // ---------- laser pointer ----------

  shine(page, events) {
    const trail = this.laser.at(-1), now = performance.now();
    for (const e of events) trail.push([...this.toPage(page, X(e), Y(e)), now]);
    this.laserPage = page;
    this.drawLaser();
  }
  laserOff() { cancelAnimationFrame(this.glow); this.glow = 0; this.laser = null; this.clearTop(); }
  drawLaser() {
    cancelAnimationFrame(this.glow);
    const now = performance.now(), held = this.act?.kind === 'laser', c = this.t, px = 1 / this.view.s;
    this.laser = this.laser.map(t => t.filter(p => now - p[2] < LASER_MS || (held && p === t.at(-1) && t === this.laser.at(-1)))).filter((t, i, all) => t.length || (held && i === all.length - 1));
    if (!this.laser.length || this.laserPage >= this.pages.length) return this.laserOff();
    this.clearTop();
    c.raw = true;
    c.save(); this.aim(c, this.laserPage); c.lineCap = c.lineJoin = 'round';
    for (const t of this.laser) {
      if (!t.length) continue;
      const age = (now - t.at(-1)[2]) / LASER_MS;
      c.globalAlpha = held && t === this.laser.at(-1) ? 1 : Math.max(0, 1 - age);
      c.beginPath(); c.moveTo(t[0][0], t[0][1]); c.lineTo(t[0][0] + 0.01, t[0][1]);
      for (const p of t) c.lineTo(p[0], p[1]);
      for (const [w, s] of [[15, 'rgba(255,45,45,.22)'], [8, 'rgba(255,45,45,.55)'], [3, '#fff']]) { c.lineWidth = w * px; c.strokeStyle = s; c.stroke(); }
    }
    c.restore(); c.raw = false;
    this.glow = requestAnimationFrame(() => this.drawLaser());
  }

  // Draw a shape, keep the Pencil still for a moment, and it is tidied up.
  armHold(act, e) {
    act.hx = X(e); act.hy = Y(e);
    clearTimeout(act.hold);
    if (this.opts.tidy && !act.guide) act.hold = setTimeout(() => this.tidy(act), HOLD_MS);
  }
  tidy(act) {
    if (act.snap || act.done) return;
    const b = strokeSpan(act.pts);
    if (b * this.view.s < 36) return;
    const w = act.tool === 'hl' ? this.opts.hlSize : this.opts.penSize;
    const snap = recognise(act.pts, w);
    if (!snap) return;
    act.snap = snap;
    this.b.restore(); this.redraw();
    this.b.save();
    this.snapMove(act);
  }
  snapMove(act) {
    // A straight line can still be stretched and turned after it snaps.
    if (act.snap.kind === 'line') {
      const a = act.snap.start, b = levelled(a, act.to), w = act.snap.pts[2];
      act.snap.pts = [...a, w, ...b, w];
    }
    this.t.save(); this.clearTop(); this.t.restore();
    this.t.lineWidth = act.snap.pts[2];
    for (const r of shapeOf({ pts: act.snap.pts, poly: act.snap.poly }).runs) this.t.stroke(r.path);
  }

  // ---------- eraser ----------

  erase(act, p) {
    const r = this.opts.eraserSize / 2 / this.view.s;
    const [ax, ay] = act.last ?? p, n = Math.max(1, Math.ceil(Math.hypot(p[0] - ax, p[1] - ay) / r));
    for (let k = 1; k <= n; k++) {
      const x = ax + (p[0] - ax) * k / n, y = ay + (p[1] - ay) * k / n;
      // Graphs stay put, so a sketch on top of the axes can be rubbed out.
      if (!act.items.some(it => it.t === 's' && strokeHit(it, x, y, r))) continue;
      act.items = act.items.flatMap(it => {
        if (it.t !== 's' || !strokeHit(it, x, y, r)) return [it];
        return this.opts.eraseWhole ? [] : cutStroke(it, x, y, r);
      });
      this.later();
    }
    act.last = p;
    const c = this.t; this.clearTop(); c.save(); this.aim(c, act.page);
    c.beginPath(); c.arc(p[0], p[1], r, 0, 7);
    c.fillStyle = 'rgba(255,255,255,.65)'; c.strokeStyle = '#64748b'; c.lineWidth = 1.2 / this.view.s;
    c.fill(); c.stroke(); c.restore();
  }

  // ---------- lasso, moving ----------

  drawLasso(act) {
    const c = this.t, px = 1 / this.view.s; this.clearTop(); c.save(); this.aim(c, act.page);
    c.beginPath(); act.poly.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.fillStyle = 'rgba(15,118,110,.08)'; c.fill();
    c.setLineDash([6 * px, 5 * px]); c.lineWidth = 1.6 * px; c.strokeStyle = '#0f766e'; c.stroke(); c.restore();
  }
  lassoEnd(act) {
    const items = this.pages[act.page].items, [x, y] = act.from;
    const tapped = strokeSpan(act.poly.flatMap(p => [...p, 0])) * this.view.s < 12;
    let hits;
    if (tapped) {
      // A tap picks the single thing under it, ink before graphs.
      const back = [...items].reverse();
      const one = back.find(it => it.t === 's' && strokeHit(it, x, y, 8 / this.view.s))
        ?? back.find(it => { const b = boxOf(it); return it.t !== 's' && x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1; });
      hits = one ? [one] : [];
    } else hits = items.filter(it => lassoHits(it, act.poly));
    if (tapped && !hits.length) this.on.blank?.(act.page, act.from);
    this.select(hits.length ? { page: this.pages[act.page].id, ids: new Set(hits.map(h => h.id)) } : null);
  }
  grabSelection(act, [x, y]) {
    if (act.page !== this.selPage()) return false;
    const b = this.selBox(), reach = 22 / this.view.s;
    const handle = Math.hypot(x - b.x1, y - b.y1) < reach;
    if (!handle && (x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1)) return false;
    act.kind = 'move'; act.handle = handle; act.box = b;
    return true;
  }
  moveOf(act) {
    const [dx, dy] = [act.to[0] - act.from[0], act.to[1] - act.from[1]];
    if (!act.handle) return { dx, dy };
    const b = act.box, w = b.x1 - b.x0, h = b.y1 - b.y0;
    return { ox: b.x0, oy: b.y0, k: Math.max(0.15, ((w + dx) * w + (h + dy) * h) / (w * w + h * h)) };
  }

  // ---------- shapes, graphs ----------

  shapeOf(act) {
    const { page } = act, o = this.opts, items = this.pages[page].items;
    const reach = 11 / this.view.s, snap = p => snapToGraph(items, p[0], p[1], reach);
    const a = snap(act.from);
    let b = snap(act.to);
    if (o.shape === 'dot') return { id: uid(), t: 's', tool: 'pen', c: o.penColour, ...makeShape('dot', b, b, o.penSize) };
    if (Math.hypot(act.to[0] - act.from[0], act.to[1] - act.from[1]) * this.view.s < 8) return null;
    if ((o.shape === 'line' || o.shape === 'arrow') && b[0] === act.to[0] && b[1] === act.to[1]) b = levelled(a, b);
    return {
      id: uid(), t: 's', tool: 'pen', c: o.penColour, ...makeShape(o.shape, a, b, o.penSize),
      ...(o.dash && o.shape !== 'arrow' && { dash: true }),
    };
  }
  /** A straight line along the ruler, or outwards from the middle of the protractor. */
  edgeLine(act) {
    const o = this.opts, hl = o.tool === 'hl', w = hl ? o.hlSize : o.penSize;
    if (Math.hypot(act.to[0] - act.from[0], act.to[1] - act.from[1]) * this.view.s < 4) return null;
    return {
      id: uid(), t: 's', tool: hl ? 'hl' : 'pen', c: hl ? o.hlColour : o.penColour, ...makeShape('line', act.from, act.to, w),
      ...(o.tool === 'pen' && o.pen === 'dash' && { dash: true }), ...(o.tool === 'pen' && o.pen === 'pencil' && { pencil: true }),
    };
  }
  drawEdge(act) {
    const s = this.edgeLine(act), c = this.t;
    this.clearTop(); if (!s) return;
    c.save(); this.aim(c, act.page); this.clipPage(c, act.page); drawStroke(c, s); c.restore();
  }
  dragShape(act) {
    this.clearTop();
    const s = this.shapeOf(act); if (!s) return;
    const c = this.t; c.save(); this.aim(c, act.page); this.clipPage(c, act.page); drawStroke(c, s); c.restore();
  }
  coverOf({ from: a, to: b }) {
    const w = Math.abs(b[0] - a[0]), h = Math.abs(b[1] - a[1]);
    return w < 12 || h < 8 ? null : { id: uid(), t: 'k', x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w, h };
  }
  dragGraph(act) {
    this.clearTop();
    if (act.kind !== 'cover' && Math.hypot(act.to[0] - act.from[0], act.to[1] - act.from[1]) < 30) return;
    const c = this.t; c.save(); this.aim(c, act.page); this.clipPage(c, act.page);
    const it = act.kind === 'cover' ? this.coverOf(act) : placeGraph(this.opts.graph, act.from, act.to);
    if (it) drawItem(c, it);
    c.restore();
  }
  keepOnPage(i, g) {
    const p = this.pages[i], k = Math.min(1, (p.w - 16) / g.w, (p.h - 16) / g.h);
    const w = g.w * k, h = g.line ? g.h : g.h * k;
    return { ...g, w, h, x: Math.max(8, Math.min(p.w - w - 8, g.x)), y: Math.max(8, Math.min(p.h - h - 8, g.y)) };
  }

  // ---------- fingers: scroll, zoom ----------

  /** True if a touch is the hand that is writing. */
  resting(e) {
    const since = performance.now() - this.lastPen;
    return writing() || pencilBusy(350) || since < 350 || (since < 1000 && Math.max(e.width, e.height) > PALM);
  }
  fingerDown(e) {
    // Touches that start while the Pencil is writing, or just after, are the hand
    // resting on the glass. They stay ignored until they lift.
    const resting = this.resting(e) || besidePencil(e), wide = Math.round(Math.max(e.width, e.height));
    this.touchNote = `${wide} wide, ${resting ? 'ignored as a hand' : `finger ${Math.min(2, this.fingers.size + 1)}`}`;
    const part = !this.act && this.tools.grabs(X(e), Y(e), true);
    if (part) { this.host.setPointerCapture?.(e.pointerId); this.tools.start(e.pointerId, X(e), Y(e), part); return; }
    if (!resting && !this.fingers.size) {
      const page = this.pageAtY(this.toDoc(X(e), Y(e))[1]), at = this.toPage(page, X(e), Y(e));
      const act = { id: e.pointerId, page, type: 'touch', sx: X(e), sy: Y(e), screen: [X(e), Y(e)], t0: performance.now(), from: at, to: at };
      if (this.takeHold(act, at, 26)) { this.host.setPointerCapture?.(e.pointerId); this.act = act; return; }
    }
    if (resting) { this.ignored.add(e.pointerId); return; }
    // With the Pencil in use, a third touch, or two almost on top of each other, are the side of a hand.
    const near = [...this.fingers.values()].some(f => Math.hypot(f.x - X(e), f.y - Y(e)) < 70);
    if (this.fingers.size && inHand() && (this.fingers.size >= 2 || near)) { this.ignored.add(e.pointerId); this.dropFingers(true); return; }
    if (this.fingers.size >= 2) { this.ignored.add(e.pointerId); return; }
    this.stopGlide();
    this.host.setPointerCapture?.(e.pointerId);
    this.fingers.set(e.pointerId, { x: X(e), y: Y(e) });
    this.beginPan();
  }
  beginPan() {
    const f = [...this.fingers.values()];
    this.pan = f.length ? {
      n: f.length, started: this.pan?.started && f.length > 1 ? true : false,
      at: centre(f), gap: spread(f), view: { ...this.view }, zoom: false,
      origin: this.pan?.origin ?? { ...this.view }, t0: this.pan?.t0 ?? performance.now(), v: 0, lt: performance.now(), ly: centre(f)[1],
    } : null;
  }
  fingerMove(e) {
    if (this.tools.move(e.pointerId, X(e), Y(e))) return;
    const f = this.fingers.get(e.pointerId), p = this.pan;
    if (!f || !p || (p.n === 1 && !this.opts.oneFinger)) { if (f) { f.x = X(e); f.y = Y(e); } return; }
    f.x = X(e); f.y = Y(e);
    const all = [...this.fingers.values()], [cx, cy] = centre(all), gap = spread(all);
    const careful = inHand();
    if (this.opts.still) { // locked: fingers can tap, but not move the page
      if (!p.moved && Math.hypot(cx - p.at[0], cy - p.at[1]) > 12) p.moved = true;
      if (!p.told && Math.hypot(cx - p.at[0], cy - p.at[1]) > 90 && !careful) { p.told = true; this.on.locked?.(); }
      return;
    }
    if (!p.started) {
      const slop = careful ? 22 : 8;
      if (Math.hypot(cx - p.at[0], cy - p.at[1]) < slop && Math.abs(gap - p.gap) < slop) return;
      // A hand lies still first and slides later. A finger that wants to scroll moves at once.
      if (careful && performance.now() - p.t0 > 500) { this.dropFingers(); return; }
      p.started = true; p.at = [cx, cy]; p.gap = gap;
      return;
    }
    const lo = Math.min(0.4, this.fitScale());
    if (p.n > 1 && !p.zoom) {
      // Two fingers that scroll never keep exactly the same distance, so zooming has to be meant.
      if (Math.abs(gap - p.gap) > (careful ? Math.max(26, p.gap * 0.14) : 0)) { p.zoom = true; if (careful) { p.gap = gap; p.at = [cx, cy]; p.view = { ...this.view }; } }
    }
    const s = p.n > 1 && p.zoom ? Math.max(lo, Math.min(8, p.view.s * gap / p.gap)) : p.view.s;
    this.view = { s, x: cx - (p.at[0] - p.view.x) * s / p.view.s, y: cy - (p.at[1] - p.view.y) * s / p.view.s };
    const now = performance.now();
    if (now > p.lt) { p.v = p.v * 0.6 + ((cy - p.ly) / (now - p.lt)) * 0.4; p.lt = now; p.ly = cy; }
    this.clampView(); this.later();
  }
  fingerUp(e) {
    this.ignored.delete(e.pointerId);
    if (!this.fingers.delete(e.pointerId)) return;
    const p = this.pan;
    if (!this.fingers.size && p) {
      if (p.started) this.panned = { origin: p.origin, view: { ...this.view }, t0: p.t0, t: performance.now(), careful: inHand() };
      if (p.started && p.n === 1 && performance.now() - p.lt < 60) this.glide(p.v);
      else if (!p.started && !p.moved && p.n === 1 && e.type === 'pointerup') {
        const i = this.pageAtY(this.toDoc(...p.at)[1]), hit = tapTarget(this.pages[i].items, ...this.toPage(i, ...p.at));
        if (hit) this.on.tap(i, hit, this.toPage(i, ...p.at)); else if (!this.penSeen) this.on.hint();
      }
      this.pan = null;
    } else this.beginPan();
  }
  /** The Pencil has landed: anything the hand was doing a moment ago was an accident. */
  dropFingers(always = false) {
    const now = performance.now(), last = this.panned;
    let back = this.pan?.started && (always || now - this.pan.t0 < (inHand() ? 2500 : 900)) ? this.pan.origin : null;
    // A short nudge that ended just before the Pencil landed was the hand finding its place.
    if (!back && last?.careful && now - last.t < 450 && last.t - last.t0 < 600 && Math.hypot(last.view.x - last.origin.x, last.view.y - last.origin.y) < 90) back = last.origin;
    this.panned = null;
    if (back) { this.stopGlide(); this.view = back; this.clampView(); this.redraw(); }
    for (const id of this.fingers.keys()) this.ignored.add(id);
    this.fingers.clear(); this.pan = null;
    if (this.frame) this.redraw();
  }
  glide(v) {
    let t = performance.now();
    const go = now => {
      const dt = Math.max(0, Math.min(40, now - t)); t = now;
      this.view.y += v * dt; v *= Math.exp(-dt / 320);
      this.clampView(); this.redraw();
      this.gliding = Math.abs(v) > 0.02 ? requestAnimationFrame(go) : 0;
    };
    if (Math.abs(v) > 0.1) this.gliding = requestAnimationFrame(go);
  }
  stopGlide() { cancelAnimationFrame(this.gliding); this.gliding = 0; }

  wheel(e) { // for trying it on a computer
    e.preventDefault();
    if (this.act) return;
    if (e.ctrlKey) {
      const s = Math.max(0.3, Math.min(8, this.view.s * Math.exp(-e.deltaY / 200))), k = s / this.view.s;
      this.view = { s, x: X(e) - (X(e) - this.view.x) * k, y: Y(e) - (Y(e) - this.view.y) * k };
    } else { this.view.x -= e.deltaX; this.view.y -= e.deltaY; }
    this.clampView(); this.later();
  }
}

function strokeBox(p) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < p.length; i += 3) {
    x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]);
  }
  return { x0, y0, x1, y1 };
}

const centre = f => [f.reduce((s, p) => s + p.x, 0) / f.length, f.reduce((s, p) => s + p.y, 0) / f.length];
const spread = f => (f.length > 1 ? Math.max(1, Math.hypot(f[0].x - f[1].x, f[0].y - f[1].y)) : 1);

function strokeSpan(p) {
  const b = strokeBox(p);
  return Math.hypot(b.x1 - b.x0, b.y1 - b.y0);
}

export function drawPaper(c, { w, h, paper }) {
  if (paper === 'blank') return;
  if (paper === 'graph') {
    // 2 mm squares with a darker line every centimetre
    for (const [step, colour, width] of [[7.56, '#d9ebe6', 0.6], [37.8, '#9fcbc0', 0.9]]) {
      c.beginPath();
      for (let y = step; y < h; y += step) { c.moveTo(0, y); c.lineTo(w, y); }
      for (let x = step; x < w; x += step) { c.moveTo(x, 0); c.lineTo(x, h); }
      c.strokeStyle = colour; c.lineWidth = width; c.stroke();
    }
    return;
  }
  if (paper === 'iso') {
    const side = 22.7, dx = side * Math.sqrt(3) / 2; // triangles with 6 mm sides
    c.beginPath();
    for (let x = dx; x < w; x += dx) { c.moveTo(x, 0); c.lineTo(x, h); }
    const rise = w / Math.sqrt(3);
    for (let y = side / 2 - Math.ceil(rise / side) * side; y < h + rise; y += side) { c.moveTo(0, y); c.lineTo(w, y + rise); c.moveTo(0, y); c.lineTo(w, y - rise); }
    c.strokeStyle = '#cfdbe6'; c.lineWidth = 0.8; c.stroke();
    return;
  }
  const step = paper === 'lines' ? 30 : 18.9; // 8 mm lines, 5 mm squares
  c.beginPath();
  if (paper === 'dots') {
    for (let y = step; y < h; y += step) for (let x = step; x < w; x += step) c.rect(x - 0.7, y - 0.7, 1.4, 1.4);
    c.fillStyle = '#b4c0cc'; c.fill();
    return;
  }
  for (let y = paper === 'lines' ? 90 : step; y < h; y += step) { c.moveTo(0, y); c.lineTo(w, y); }
  if (paper === 'grid') for (let x = step; x < w; x += step) { c.moveTo(x, 0); c.lineTo(x, h); }
  c.strokeStyle = paper === 'lines' ? '#cbd7e3' : '#dde5ed'; c.lineWidth = 0.8; c.stroke();
}
