// The zoom window: write large in a panel at the bottom, and it lands small and neat on the page.
// The panel is a second Surface over the same pages, looking at a small part of one of them.
import { $, make, icon } from './ui.js';
import { Surface } from './canvas.js';

export const NO_TOOLS = { draw() {}, grabs: () => null, start() {}, move: () => false, end: () => false, guide: () => null, say() {} };
const WRITES = ['pen', 'hl', 'eraser', 'shape'];
const ZONE = 0.2; // the part at the right that moves the window on when you write in it

export class ZoomWindow {
  /** o: { main: Surface, opts, on: its callbacks, set(key, value), changed(): the space for the page changed } */
  constructor(o) {
    Object.assign(this, o);
    this.el = $('zoomwin'); this.box = $('lens'); this.open = false;
  }
  get height() { return this.open ? Math.round(Math.min(300, innerHeight * 0.38)) : 0; }

  toggle() { this.open ? this.close() : this.show(); }
  show() {
    this.build();
    this.open = true; this.el.hidden = this.box.hidden = false;
    this.changed();
    const { main, lens } = this, w = this.port[2] - this.port[0];
    lens.pages = main.pages; lens.layout(); lens.resize(true);
    // Start at the top left of what is showing.
    lens.view.s = Math.min(8, Math.max(main.view.s * 2.6, w / 330));
    const [x, y] = main.toDoc(main.pad[0], main.inset + 30);
    this.look(Math.max(x, 0) + 24, y); this.home = this.at()[0];
    lens.redraw();
  }
  close() {
    this.open = false; this.el.hidden = this.box.hidden = true; clearTimeout(this.wait);
    this.lens.stopGlide(); this.lens.resize(); // gives the canvas memory back
    this.changed();
  }

  build() {
    if (this.lens) return;
    const btn = (html, name, press, more) => make('button', { html, 'aria-label': name, title: name, press, ...more });
    this.auto = btn('Move along', 'Move along by itself at the end of the line', () => { this.set('along', !this.opts.along); this.dress(); }, { className: 'word' });
    const glass = make('div', { className: 'glass' }, make('canvas'), make('canvas'));
    this.el.replaceChildren(make('div', { className: 'rail' },
      btn(icon('back'), 'Back', () => this.slide(-0.6)), btn(icon('on'), 'Along', () => this.slide(0.6)), btn(icon('newline'), 'New line', () => this.newline()),
      this.auto, make('span'),
      btn('−', 'Larger area', () => this.zoom(0.8)), btn('+', 'Smaller area', () => this.zoom(1.25)), btn('×', 'Close the zoom window', () => this.close())),
    glass, make('i', { className: 'zone' }));
    const { main } = this, self = this;
    const lens = this.lens = new Surface(glass, Object.create(this.opts, {
      tool: { get: () => (WRITES.includes(self.opts.tool) ? self.opts.tool : 'pen') }, ring: { value: false },
    }), {
      ...this.on, change() {}, select() {}, ring() {}, view: () => this.draw(),
      tap: (...a) => { this.on.tap(...a); this.sync(); }, grab: () => null,
    }, NO_TOOLS, $('stage'));
    lens.fitScale = () => 0.4;
    lens.fit = () => lens.clampView();
    lens.clampView = () => this.clamp();
    lens.commit = (pages, before = main.pages) => {
      const was = main.pages;
      this.own = true; main.commit(pages, before); this.own = false;
      lens.pages = main.pages; lens.layout();
      // One new stroke is simply added to the page above; anything else needs it drawn again.
      const i = pages.findIndex((p, k) => p !== was[k]), a = was[i]?.items, b = pages[i]?.items;
      const added = b && b.length === a?.length + 1 && b[b.length - 2] === a[a.length - 1] && b[0] === (a[0] ?? b[0]) && b.at(-1).t === 's';
      if (added && !main.frame) main.paint(i, b.at(-1)); else main.later();
      if (added && lens.opts.tool !== 'eraser') this.wrote(i, b.at(-1));
    };
    glass.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch' || !lens.resting(e)) { clearTimeout(this.wait); this.stop(); } }, true);
    this.handle();
    this.dress();
  }
  dress() { this.auto.setAttribute('aria-pressed', this.opts.along); this.el.classList.toggle('along', this.opts.along); }

  /** Where the panel's writing area is on the screen. */
  place(x0, x1, y1) {
    if (!this.open) return;
    Object.assign(this.el.style, { left: x0 + 'px', width: x1 - x0 + 'px', top: y1 - this.height + 'px', height: this.height + 'px' });
    const g = this.el.querySelector('.glass'), r = g.getBoundingClientRect();
    this.port = [r.left, r.top, r.right, r.bottom];
    this.el.querySelector('.zone').style.width = (r.right - r.left) * ZONE + 'px';
    for (const c of g.children) Object.assign(c.style, { left: -r.left + 'px', top: -r.top + 'px' });
    this.lens.port = this.port; this.lens.inset = r.top;
    if (this.lens.base.width > 1) { this.clamp(); this.lens.later(); }
  }
  clamp() {
    if (!this.port) return;
    const { lens, main } = this, v = lens.view, [x0, y0, x1, y1] = this.port, m = 24;
    v.s = Math.max(1.2, main.view.s * 1.2, (x1 - x0) / (main.docW + 40), Math.min(8, v.s));
    v.x = Math.min(x0 + m, Math.max(x1 - lens.docW * v.s - m, v.x));
    v.y = Math.min(y0 + m, Math.max(y1 - (lens.docH - 44) * v.s - m, v.y));
    lens.current = lens.pageAtY(lens.toDoc(0, (y0 + y1) / 2)[1]);
    this.draw();
  }
  /** Top left of the part being shown, in page units. */
  at() { return this.lens.toDoc(this.port[0], this.port[1]); }
  look(x, y) { const { lens } = this; lens.view.x = this.port[0] - x * lens.view.s; lens.view.y = this.port[1] - y * lens.view.s; this.clamp(); lens.later(); }
  zoom(k) { const [x, y] = this.at(); this.stop(); this.lens.view.s *= k; this.look(x, y); }

  /** The frame on the page that shows where the writing goes. */
  draw() {
    if (!this.open || !this.port) return;
    const { lens, main, port } = this, [a, b] = lens.toDoc(port[0], port[1]), [c, d] = lens.toDoc(port[2], port[3]), { s, x, y } = main.view;
    Object.assign(this.box.style, { left: x + a * s + 'px', top: y + b * s + 'px', width: (c - a) * s + 'px', height: (d - b) * s + 'px' });
  }
  /** Scroll the page if the frame has gone out of sight. */
  follow() {
    const { lens, main, port } = this, b = lens.toDoc(0, port[1])[1], d = lens.toDoc(0, port[3])[1], { s, y } = main.view;
    const low = main.H - main.foot - 12, high = main.inset + 12;
    const by = y + d * s > low ? low - (y + d * s) - 60 : y + b * s < high ? high - (y + b * s) : 0;
    if (by) { main.view.y += by; main.clampView(); main.later(); }
  }
  /** The page was changed somewhere else, such as by undo. */
  sync() {
    if (!this.open || this.own || this.lens.pages === this.main.pages) return;
    this.lens.pages = this.main.pages; this.lens.layout(); this.clamp(); this.lens.later();
  }

  // ---------- moving along ----------

  stop() { cancelAnimationFrame(this.run); this.run = 0; }
  glide(x, y) {
    this.stop();
    const [ax, ay] = this.at(), t0 = performance.now();
    const go = now => {
      const k = Math.min(1, Math.max(0, now - t0) / 180), e = 1 - (1 - k) ** 3;
      this.look(ax + (x - ax) * e, ay + (y - ay) * e);
      if (k < 1) this.run = requestAnimationFrame(go); else { this.run = 0; this.follow(); }
    };
    this.run = requestAnimationFrame(go);
  }
  get size() { return [(this.port[2] - this.port[0]) / this.lens.view.s, (this.port[3] - this.port[1]) / this.lens.view.s]; }
  slide(k) { const [x, y] = this.at(); this.glide(x + this.size[0] * k, y); }
  newline() {
    const [, y] = this.at(), { lens } = this, step = { lines: 30, grid: 18.9, dots: 18.9, graph: 37.8 }[lens.pages[lens.current].paper] ?? 1;
    this.glide(this.home, y + Math.max(step, Math.round(this.size[1] * 0.75 / step) * step));
  }
  wrote(i, it) {
    if (!this.opts.along) return;
    const { lens, port } = this, end = lens.view.x + (lens.left(i) + Math.max(...it.pts.filter((_, k) => k % 3 === 0))) * lens.view.s;
    if (end < port[2] - (port[2] - port[0]) * ZONE) return;
    clearTimeout(this.wait);
    this.wait = setTimeout(() => {
      if (!this.open || lens.act) return;
      const edge = lens.toDoc(port[2], 0)[0] >= lens.docW - 2;
      if (edge) this.newline(); else this.glide(lens.toDoc(end, 0)[0] - this.size[0] * 0.14, this.at()[1]);
    }, 650);
  }

  /** Drag the frame by its tab. */
  handle() {
    const tab = make('button', { html: icon('grip'), 'aria-label': 'Move the frame' });
    this.box.replaceChildren(tab);
    let from = null;
    tab.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      if (e.pointerType === 'touch' && this.main.resting(e)) return;
      this.stop(); clearTimeout(this.wait);
      tab.setPointerCapture?.(e.pointerId); from = { id: e.pointerId, x: e.clientX, y: e.clientY, at: this.at() };
    });
    tab.addEventListener('pointermove', e => {
      if (from?.id !== e.pointerId) return;
      const { s } = this.main.view;
      this.look(from.at[0] + (e.clientX - from.x) / s, from.at[1] + (e.clientY - from.y) / s);
    });
    const drop = e => { if (from?.id === e.pointerId) { from = null; this.home = this.at()[0]; this.follow(); } };
    for (const n of ['pointerup', 'pointercancel']) tab.addEventListener(n, drop);
  }
}
