// The bar with the pens: it sits along any edge of the screen, or floats, and is moved by its grip.
import { $, make } from './ui.js';

export const PLACES = [['top', 'Top'], ['bottom', 'Bottom'], ['left', 'Left'], ['right', 'Right'], ['float', 'Floating']];
const NEAR = 76; // how close to an edge (CSS px) the grip must be dropped to stick to it

export class Dock {
  /** o: { place, at } to start with; moved(place, at) after a move; busy(e) true if a touch is the writing hand; tap() for a tap on the grip */
  constructor({ place, at, moved, busy, tap }) {
    this.el = $('pens'); this.grip = $('grip'); this.hint = make('div', { id: 'dockhint', hidden: true });
    this.at = at; this.moved = moved;
    document.body.append(this.hint);
    this.put(place);
    // A hand resting on the bar while writing must not change the pen.
    this.el.addEventListener('pointerdown', e => { if (busy(e)) { e.stopPropagation(); e.preventDefault(); } }, true);
    let from = null;
    this.grip.addEventListener('pointerdown', e => {
      e.preventDefault();
      const r = this.grip.getBoundingClientRect();
      from = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, moving: false };
      this.grip.setPointerCapture?.(e.pointerId);
    });
    this.grip.addEventListener('pointermove', e => {
      if (from?.id !== e.pointerId) return;
      if (!from.moving && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 8) return;
      if (!from.moving) { from.moving = true; this.moving = true; this.show('float'); }
      this.at = [e.clientX - from.dx - 4, e.clientY - from.dy - 4];
      this.float();
      this.aim(this.near(e.clientX, e.clientY));
    });
    const drop = e => {
      if (from?.id !== e.pointerId) return;
      const { moving } = from; from = null; this.moving = false; this.hint.hidden = true;
      if (moving) this.put(e.type === 'pointerup' ? this.near(e.clientX, e.clientY) : 'float', true);
      else if (e.type === 'pointerup') tap();
    };
    for (const n of ['pointerup', 'pointercancel']) this.grip.addEventListener(n, drop);
    this.grip.addEventListener('click', e => { if (!e.detail) tap(); }); // keyboard and VoiceOver
    addEventListener('resize', () => this.place === 'float' && this.float());
  }

  put(place, tell) {
    this.place = PLACES.some(p => p[0] === place) ? place : 'top';
    this.show(this.place);
    if (this.place === 'float') this.float();
    if (tell) this.moved(this.place, this.at);
  }
  show(place) {
    this.el.dataset.at = place;
    if (place !== 'float') this.el.style.left = this.el.style.top = '';
  }
  /** Keep the floating bar on the screen. */
  float() {
    const [x, y] = this.at ?? [(innerWidth - this.el.offsetWidth) / 2, innerHeight - 180], top = $('bar').offsetHeight;
    this.el.style.left = Math.max(8, Math.min(innerWidth - this.el.offsetWidth - 8, x)) + 'px';
    this.el.style.top = Math.max(top + 8, Math.min(innerHeight - this.el.offsetHeight - 8, y)) + 'px';
  }
  near(x, y) {
    const gaps = { left: x, right: innerWidth - x, top: y - $('bar').offsetHeight, bottom: innerHeight - y };
    const [place, gap] = Object.entries(gaps).reduce((a, b) => (b[1] < a[1] ? b : a));
    return gap < NEAR ? place : 'float';
  }
  /** Show where the bar would land. */
  aim(place) { this.hint.hidden = place === 'float'; this.hint.dataset.at = place; }

  /** Screen space the bar takes from the page on each side. */
  takes() {
    const on = !this.el.hidden && !this.moving, { offsetWidth: w, offsetHeight: h } = this.el, is = k => (on && this.place === k ? 1 : 0);
    return { top: is('top') * h, bottom: is('bottom') * h, left: is('left') * w, right: is('right') * w };
  }
}
