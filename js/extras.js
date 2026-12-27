// Lesson tools that live in modules of their own. How to write one: PLUGINS.md.
import { events } from './assets.js';

// [file in js/, name in the + menu, drawing for its button, group?]. Order is the order in the menu.
// Tools with a group are behind one button for the group: [name, drawing].
export const EXTRAS = [
  ['values', 'Table of values', 'values'],
  ['questions', 'Questions', '<path d="M5 4h14v16H5zM8 8h.010M11 8h5M8 12h.010M11 12h5M8 16h.010M11 16h5"/>'],
  ['formulas', 'Formulas', '<path d="M17 5H7.500l5.500 7-5.500 7H17"/>'],
  ['calc', 'Calculator', '<path d="M5.500 3.500h13v17h-13zM8.500 6.500h7v3h-7z"/><path d="M9 13h.010M12 13h.010M15 13h.010M9 17h.010M12 17h.010M15 17h.010" stroke-width="2.400"/>'],
  ['dice', 'Dice', '<path d="M4.500 4.500h15v15h-15z"/><path d="M9 9h.010M15 9h.010M12 12h.010M9 15h.010M15 15h.010" stroke-width="2.600"/>', 'Chance'],
  ['coins', 'Coins', '<circle cx="9" cy="10" r="5.500"/><path d="M13.500 6.800a5.500 5.500 0 1 1-3.200 8.600"/><path d="M9 7.800v4.400"/>', 'Chance'],
  ['spinner', 'Spinner', '<circle cx="12" cy="12" r="8.500"/><path d="M12 3.500V12l7.400 4.200M12 12l-7.400 4.200M12 12l3-4.500"/>', 'Chance'],
  ['tree', 'Tree diagram', '<path d="M3.500 12L11 7M3.500 12L11 17M13.500 7L20 4M13.500 7L20 10M13.500 17L20 14M13.500 17L20 20"/>', 'Chance'],
  ['venn', 'Venn diagram', '<circle cx="9" cy="12" r="5.700"/><circle cx="15" cy="12" r="5.700"/>', 'Chance'],
  ['tiles', 'Algebra tiles', '<path d="M4 4h10v10H4zM16.500 4H20v10h-3.500zM4 16.500h10V20H4zM16.500 16.500H20V20h-3.500z"/>', 'Tiles and shapes'],
  ['fractionbars', 'Fraction bars', '<path d="M3.500 4.500h17v5h-17zM3.500 9.500h17v5h-17zM3.500 14.500h17v5h-17zM12 9.500v5M9.200 14.500v5M14.800 14.500v5"/>', 'Tiles and shapes'],
  ['solids', '3D shapes', '<path d="M12 3.500l7.500 4v9l-7.500 4-7.500-4v-9zM4.500 7.500l7.500 4 7.500-4M12 11.500v9"/>', 'Tiles and shapes'],
];
export const EXTRA_GROUPS = [
  ['Chance', '<path d="M4.500 4.500h15v15h-15z"/><path d="M9 9h.010M15 9h.010M12 12h.010M9 15h.010M15 15h.010" stroke-width="2.600"/>'],
  ['Tiles and shapes', '<path d="M12 3.500l7.500 4v9l-7.500 4-7.500-4v-9zM4.500 7.500l7.500 4 7.500-4M12 11.500v9"/>'],
];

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
