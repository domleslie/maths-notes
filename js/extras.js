// Lesson tools that live in modules of their own. How to write one: PLUGINS.md.
import { events } from './assets.js';

// [file in js/, name in the + menu, drawing for its button, group?]. Order is the order in the menu.
// Tools with a group are behind one button for the group: [name, drawing].
export const EXTRAS = [
  ['values', 'Table of values', 'values'],
  ['calc', 'Calculator', '<path d="M5.500 3.500h13v17h-13zM8.500 6.500h7v3h-7z"/><path d="M9 13h.010M12 13h.010M15 13h.010M9 17h.010M12 17h.010M15 17h.010" stroke-width="2.400"/>'],
];
export const EXTRA_GROUPS = [];

const loaded = new Map(), waiting = new Map();
/** Loads a module once, with its styles. */
export function loadExtra(name) {
  if (!waiting.has(name)) {
    const p = import(`./${name}.js`).then(m => {
      if (m.css) { const s = document.createElement('style'); s.textContent = m.css; document.head.append(s); }
      loaded.set(name, m);
      return m;
    });
    p.catch(() => waiting.delete(name));
    waiting.set(name, p);
  }
  return waiting.get(name);
}
/** The module if it is here already. Otherwise it is fetched and the pages are drawn again. */
export function extra(name) {
  const m = loaded.get(name);
  if (!m && !waiting.has(name)) loadExtra(name).then(() => events.ready(), () => {});
  return m;
}
/** Everything the items on a page need before they can be drawn in one go. */
export const readyFor = items => Promise.all([...new Set(items.filter(it => it.t === 'w').map(it => it.kind))].map(k => loadExtra(k).catch(() => {})));

/** Drawing, tapping and buttons of `w` items are left to their module. */
export function drawExtra(c, it) {
  const m = extra(it.kind);
  if (m?.draw) { m.draw(c, it); return; }
  c.fillStyle = '#e8ebee'; c.fillRect(it.x, it.y, it.w, it.h);
}
