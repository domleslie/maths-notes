// All pages of the lesson as small pictures: open, reorder, copy, bookmark and delete them.
import { $, make, toast, icon } from './ui.js';
import { flatten } from './export.js';
import { uid } from './geometry.js';
import { clip } from './copies.js';

const shots = new WeakMap(); // page → picture; an edited page is a new object, so it is drawn again

export class Overview {
  /** hooks: { surface, lesson() } */
  constructor(hooks) { this.h = hooks; this.el = $('overview'); this.picked = new Set(); }
  get s() { return this.h.surface; }

  show() {
    this.s.select(null); this.picked.clear(); this.picking = false;
    this.el.hidden = false; this.draw();
    this.el.querySelector('.now')?.scrollIntoView({ block: 'center' });
  }
  hide() { this.el.hidden = true; this.seen?.disconnect(); this.el.replaceChildren(); }

  draw() {
    const { s, picked } = this, n = picked.size, chosen = () => s.pages.filter(p => picked.has(p.id));
    const btn = (name, tap, off, cls = 'plain') => make('button', { className: cls, textContent: name, tap, disabled: !!off });
    const bar = this.picking ? [
      make('h1', { textContent: n ? `${n} selected` : 'Choose pages' }),
      btn('Copy', async () => { await clip.set({ pages: chosen() }); toast(`${n === 1 ? 'Page' : `${n} pages`} copied. Paste from + in any lesson.`); this.stop(); }, !n),
      btn('Duplicate', () => { this.put(s.pages.flatMap(p => (picked.has(p.id) ? [p, { ...p, id: uid(), items: p.items.map(it => ({ ...it, id: uid() })) }] : [p]))); this.stop(); }, !n),
      btn('Delete', () => { this.put(s.pages.filter(p => !picked.has(p.id))); toast('Deleted. Undo brings the pages back.'); this.stop(); }, !n || n === s.pages.length, 'plain danger'),
      btn('Cancel', () => this.stop()),
    ] : [
      make('h1', { textContent: 'Pages' }),
      ...(clip.now?.pages ? [btn(clip.now.pages.length === 1 ? 'Paste page' : `Paste ${clip.now.pages.length} pages`, () => this.paste())] : []),
      btn('Select', () => { this.picking = true; this.draw(); }),
      btn('Done', () => this.hide(), false, 'main'),
    ];
    const top = this.el.querySelector('.grid')?.scrollTop ?? 0;
    const grid = make('div', { className: 'grid' }, ...s.pages.map((p, i) => this.card(p, i)));
    this.el.replaceChildren(make('header', {}, ...bar), grid);
    grid.scrollTop = top;
    this.watch(grid);
  }
  stop() { this.picking = false; this.picked.clear(); this.draw(); }
  put(pages) { this.s.arrange(pages); this.draw(); }
  async paste() {
    try {
      const pages = await clip.pages(this.h.lesson().id), at = (this.s.current ?? 0) + 1;
      if (!pages.length) { toast('Those pages are no longer on this device.'); return; }
      this.s.insertPages(at, pages); this.draw();
      this.el.querySelector('.now')?.scrollIntoView({ block: 'center' });
    } catch { toast('The pages could not be pasted.'); }
  }

  card(p, i) {
    const on = this.picked.has(p.id);
    const pic = make('button', {
      className: 'pic', 'aria-label': `Page ${i + 1}`, ...(this.picking && { 'aria-pressed': on }), style: `aspect-ratio:${p.w}/${p.h}`,
      tap: () => {
        if (this.picking) { on ? this.picked.delete(p.id) : this.picked.add(p.id); this.draw(); return; }
        this.hide(); this.s.goTo(this.s.pages.findIndex(q => q.id === p.id));
      },
    });
    if (shots.has(p)) pic.append(make('img', { src: shots.get(p), alt: '' }));
    const mark = make('button', {
      className: 'star', html: icon(p.mark ? 'marked' : 'mark'), 'aria-label': p.mark ? 'Remove the bookmark' : 'Bookmark this page', 'aria-pressed': !!p.mark,
      tap: () => { const k = this.s.pages.findIndex(q => q.id === p.id); this.s.updatePage(k, { mark: p.mark ? undefined : `Page ${k + 1}` }); this.draw(); },
    });
    const handle = make('div', { className: 'handle' }, make('span', { html: icon('grip') }), make('span', { textContent: i + 1 }));
    const el = make('div', { className: `sheetlet${i === (this.s.current ?? 0) ? ' now' : ''}` }, pic, make('div', { className: 'under' }, handle, mark), p.mark ? make('small', { textContent: p.mark }) : null);
    el.dataset.id = p.id;
    this.drag(handle, el);
    return el;
  }

  /** Pictures are drawn one at a time, only for the pages in view. */
  watch(grid) {
    this.seen?.disconnect();
    const want = new Set(), pages = new Map(this.s.pages.map(p => [p.id, p])), run = this.run = {};
    let busy = false;
    const next = async () => {
      if (busy) return;
      busy = true;
      while (want.size && this.run === run && !this.el.hidden) {
        const el = want.values().next().value, p = pages.get(el.dataset.id); want.delete(el);
        if (!p || shots.has(p)) continue;
        try {
          const c = await flatten(p, 320);
          shots.set(p, c.toDataURL('image/jpeg', 0.75)); c.width = c.height = 0;
          el.querySelector('.pic').replaceChildren(make('img', { src: shots.get(p), alt: '' }));
        } catch { /* stays blank */ }
      }
      busy = false;
    };
    this.seen = new IntersectionObserver(list => { for (const e of list) e.isIntersecting ? want.add(e.target) : want.delete(e.target); next(); }, { root: grid, rootMargin: '300px' });
    for (const el of grid.children) this.seen.observe(el);
  }

  /** Drag a page by the bar under its picture. */
  drag(handle, el) {
    let from = null;
    const place = () => {
      const grid = el.parentElement;
      const x = from.px, y = from.py;
      el.style.transform = '';
      const over = [...grid.children].find(k => { if (k === el) return false; const b = k.getBoundingClientRect(); return x > b.left && x < b.right && y > b.top && y < b.bottom; });
      if (over) {
        // The others move around the held page: taking it out of the document would end the drag.
        const kids = [...grid.children], a = kids.indexOf(el), b = kids.indexOf(over);
        if (b > a) for (const k of kids.slice(a + 1, b + 1)) el.before(k);
        else for (const k of kids.slice(b, a).reverse()) el.after(k);
      }
      const now = el.getBoundingClientRect();
      el.style.transform = `translate(${x - from.dx - now.left}px, ${y - from.dy - now.top}px) scale(1.04)`;
    };
    const roll = () => {
      if (!from) return;
      const grid = el.parentElement, b = grid.getBoundingClientRect(), near = 70;
      const v = from.py < b.top + near ? -10 : from.py > b.bottom - near ? 10 : 0;
      if (v && from.on) { grid.scrollTop += v; place(); }
      from.raf = requestAnimationFrame(roll);
    };
    handle.addEventListener('pointerdown', e => {
      if (this.picking) return;
      e.preventDefault(); handle.setPointerCapture?.(e.pointerId);
      const r = el.getBoundingClientRect();
      from = { id: e.pointerId, x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, on: false };
      from.raf = requestAnimationFrame(roll);
    });
    handle.addEventListener('pointermove', e => {
      if (from?.id !== e.pointerId) return;
      from.px = e.clientX; from.py = e.clientY;
      if (!from.on && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 6) return;
      from.on = true; el.classList.add('held'); place();
    });
    const drop = e => {
      if (from?.id !== e.pointerId) return;
      const { on, raf } = from; from = null; cancelAnimationFrame(raf);
      el.classList.remove('held'); el.style.transform = '';
      if (!on) return;
      const ids = [...el.parentElement.children].map(k => k.dataset.id), byId = new Map(this.s.pages.map(p => [p.id, p]));
      if (ids.some((id, i) => id !== this.s.pages[i].id)) this.put(ids.map(id => byId.get(id))); else this.draw();
    };
    for (const n of ['pointerup', 'pointercancel']) handle.addEventListener(n, drop);
  }
}
