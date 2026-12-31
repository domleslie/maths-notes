// Small helpers shared by the toolbar, menus and lesson list.

export const $ = id => document.getElementById(id);

/**
 * make('button', { press: fn }) acts on touch-down; { tap: fn } waits for a full tap.
 * Use tap in lists that scroll and for anything that opens a file, plays or shares.
 */
/** Act as soon as the Pencil or finger lands; keyboards and VoiceOver use click. */
export function press(el, fn) {
  let t = 0;
  el.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button) return;
    e.preventDefault(); t = performance.now(); fn(e);
  });
  el.addEventListener('click', e => { if (performance.now() - t > 700) fn(e); });
  return el;
}
export function make(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'press') press(el, v);
    else if (k === 'tap') el.addEventListener('click', v);
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('--')) el.style.setProperty(k, v);
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...kids.filter(k => k !== null && k !== undefined));
  return el;
}
let toastTimer;
export function toast(s, ms = 3200) {
  $('toast').textContent = s; $('toast').hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => ($('toast').hidden = true), ms);
}
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = {
  home: '<path d="M4 5h6v6H4zM14 5h6v6h-6zM4 15h6v5H4zM14 15h6v5h-6z"/>',
  mark: '<path d="M7 4h10v16l-5-4-5 4z"/>',
  marked: '<path d="M7 4h10v16l-5-4-5 4z" fill="currentColor"/>',
  pages: '<path d="M4 4h6.500v7H4zM13.500 4H20v7h-6.500zM4 14h6.500v6H4zM13.500 14H20v6h-6.500z"/>',
  paste: '<path d="M8.500 5H6v15h12V5h-2.500M9 3.500h6v3H9zM9 11h6M9 15h4"/>',
  back: '<path d="M14.500 6l-6 6 6 6"/>',
  on: '<path d="M9.500 6l6 6-6 6"/>',
  newline: '<path d="M19 6v6H6M9.500 8.500L6 12l3.500 3.500"/>',
  zoomwin: '<path d="M4 14h16v6H4zM8 5h7v4H8zM8 9l-4 5M15 9l5 5"/>',
  beside: '<path d="M4 5h16v14H4zM12 5v14"/>',
  grip: '<path d="M9 6h.010M15 6h.010M9 12h.010M15 12h.010M9 18h.010M15 18h.010" stroke-width="3"/>',
  paper: '<path d="M5.500 3.500h13v17h-13zM5.500 9h13M5.500 14.500h13M10 3.500v17M14.300 3.500v17"/>',
  plus: '<path d="M12 4.500v15M4.500 12h15"/>',
  share: '<path d="M12 15V3.500M8 7l4-3.700L16 7"/><path d="M7.500 10.500H5v10h14v-10h-2.500"/>',
  equation: '<path d="M4 13.500l2-1 2.500 6L12 5.500h8.500M13 11l5.500 7M18.500 11L13 18"/>',
  text: '<path d="M5 7V4.500h14V7M12 4.500v15M9 19.500h6"/>',
  photo: '<path d="M3.500 7.500h4l1.700-2.500h5.600l1.700 2.500h4v12h-17z"/><circle cx="12" cy="13" r="3.500"/>',
  video: '<path d="M3.500 5.500h17v13h-17z"/><path d="M10 9l5 3-5 3z"/>',
  youtube: '<path d="M9.500 14.500l5-5M8 11l-2.500 2.500a3.500 3.500 0 0 0 5 5L13 16M16 13l2.500-2.500a3.500 3.500 0 0 0-5-5L11 8"/>',
  pdf: '<path d="M6 3.500h8l4.500 4.500v12.500H6z"/><path d="M14 3.500V8h4.500M9 13h6M9 16.500h6"/>',
  stamp: '<path d="M9.500 13V9.500a3.500 3.500 0 1 1 5 0V13M5 13h14v4H5zM6 20.500h12"/>',
  cover: '<path d="M4 6h16v12H4z" fill="currentColor" fill-opacity=".25"/><path d="M9 12h6"/>',
  ruler: '<path d="M3 15.500L15.500 3 21 8.500 8.500 21zM7 11.500l2 2M10 8.500l3 3M13 5.500l2 2"/>',
  protractor: '<path d="M3 17a9 9 0 0 1 18 0zM12 17v-3M12 8v2M5.600 10.600L7 12M18.400 10.600L17 12"/>',
  compass: '<circle cx="12" cy="4.500" r="1.700"/><path d="M11.300 6L6.500 20M12.700 6l4.800 14M8.500 14.500c2.300 1 4.700 1 7 0"/>',
  timer: '<circle cx="12" cy="13.500" r="7.500"/><path d="M12 13.500V9.500M9.500 3h5M12 3v3"/>',
  mic: '<path d="M9 5.500a3 3 0 0 1 6 0V11a3 3 0 0 1-6 0zM5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21"/>',
  screen: '<path d="M3.500 5h17v11h-17zM12 16v3.500M8 19.500h8"/><path d="M10 8l4.500 2.500L10 13z" fill="currentColor"/>',
  lock: '<path d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3"/>',
  unlock: '<path d="M6 11h12v9H6zM8.500 11V7a3.500 3.500 0 0 1 6.800-1.200"/>',
  write: '<path d="M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19z"/><path d="M12 20h8"/>',
  pen: '<path d="M4 20l1.2-4.6L16.6 4a1.9 1.9 0 0 1 2.7 0l.7.7a1.9 1.9 0 0 1 0 2.7L8.6 18.8z"/><path d="M14.5 6.1l3.4 3.4"/>',
  hl: '<path d="M8 13.5L16 4l4.5 4-8 9.5H8z"/><path d="M8 13.5L6 17.5h6.5"/><path d="M3 21h18" stroke-width="2.6"/>',
  eraser: '<path d="M8.5 19.5L3.8 14.8a1.6 1.6 0 0 1 0-2.3l8.4-8.4a1.6 1.6 0 0 1 2.3 0l5.2 5.2a1.6 1.6 0 0 1 0 2.3l-7.9 7.9z"/><path d="M8.2 8.2l7.5 7.5M8.5 19.5H20"/>',
  lasso: '<path d="M7.5 16.3C4.900 15.200 3 13.100 3 10.600 3 6.900 7 4 12 4s9 2.900 9 6.600-4 6.600-9 6.600c-.7 0-1.400-.1-2-.2" stroke-dasharray="3 2.700"/><path d="M8.500 14.500a2 2 0 1 0 .1 4c.3 1.200-.6 2.300-2.100 2.500"/>',
  laser: '<path d="M4 20L13 11" stroke-width="3.400"/><path d="M17 7h.010" stroke-width="3"/><path d="M17 1.800v1.700M22.200 7h-1.700M20.700 3.300l-1.200 1.200M20.700 10.700l-1.200-1.200M13.300 3.300l1.200 1.200"/>',
  fountain: '<path d="M4 20l2-8.500L13 5l6 6-6.500 7z"/><path d="M4 20l6.500-6.500"/><circle cx="11.500" cy="12.500" r="1.300"/><path d="M14.500 3.500l6 6"/>',
  brush: '<path d="M20.500 3.500c-5 2.500-8.500 6-10.500 9.500l2 2c3.500-2 7-5.500 8.500-11.500z"/><path d="M9 13.500c-3.500 0-3 4-5.500 5.500 3.500 1.500 8 .5 8-3"/>',
  pencil: '<path d="M4 20l1-5L15.500 4.500l4 4L9 19z"/><path d="M5 15l4 4M13 7l4 4"/><path d="M4 20l1.700-.4-1.300-1.300z" fill="currentColor"/>',
  dash: '<path d="M4 20L20 4" stroke-dasharray="4.500 4"/>',
  auto: '<path d="M4 14c0-5 3-9 7-9s7 3 6.500 7-4 6.500-7.500 6S4.500 16 4 14z" stroke-dasharray="2.500 2.500"/><path d="M19 15v6M16 18h6"/>',
  bar: '<path d="M3 20h18M6.500 20v-7M12 20V5M17.500 20v-10" stroke-width="2.200"/>',
  hist: '<path d="M3 20h18M5 20v-5h4.700v5M9.700 15V6h4.700v14M14.400 11H19v9"/>',
  pie: '<circle cx="12" cy="12" r="8.500"/><path d="M12 3.500V12l6.500 5.500"/>',
  box: '<path d="M7 7.500h10v9H7zM11 7.500v9M2.500 12H7M17 12h4.500M2.500 9.500v5M21.500 9.500v5"/>',
  scatter: '<path d="M4 3v17h17"/><path d="M8 15h.010M11 11h.010M14 12.500h.010M16 8h.010M19 6h.010" stroke-width="3"/>',
  shape: '<path d="M3.500 20.500L11 7.500l4.300 7.500"/><path d="M3.500 20.500H12"/><circle cx="16.500" cy="16" r="4.700"/><path d="M14 3.500h6.500V9"/>',
  graph: '<path d="M12 3v18M3 14h18"/><path d="M5 4c2.300 14.500 11.500 14.500 14 0"/>',
  undo: '<path d="M8 5L3.500 9.500 8 14"/><path d="M4 9.500h10a5.500 5.500 0 0 1 0 11h-3"/>',
  redo: '<path d="M16 5l4.500 4.500L16 14"/><path d="M20 9.500H10a5.500 5.500 0 0 0 0 11h3"/>',
  values: '<path d="M3.500 6h17v12h-17zM3.500 12h17M8.500 6v12M12.500 6v12M16.500 6v12"/>',
  steps: '<path d="M4 6h9M4 11h12"/><path d="M4 15.500h16v4H4z" fill="currentColor" fill-opacity=".3"/>',
  more: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.700"/><circle cx="8" cy="17" r="2.700"/>',
  line: '<path d="M4 19L20 5"/>', arrow: '<path d="M4 19L19 6M11 5.500l8.200.300.300 8.200"/>',
  rect: '<path d="M4 6h16v12H4z"/>', ellipse: '<circle cx="12" cy="12" r="8"/>',
  triangle: '<path d="M12 4.500L20.500 19h-17z"/>', right: '<path d="M5 4v15h15zM5 15h4v4"/>',
  dot: '<circle cx="12" cy="12" r="3" fill="currentColor"/>',
  four: '<path d="M12 3v18M3 12h18"/>', small: '<path d="M12 4v16M4 12h16M9 11v2M15 11v2M11 9h2M11 15h2"/>',
  first: '<path d="M5 3v16h16"/>', trig: '<path d="M3 12h18" stroke-width="1"/><path d="M3 12c3-10 6-10 9 0s6 10 9 0"/>',
  numline: '<path d="M2 12h20M7 9.500v5M12 9.500v5M17 9.500v5"/>',
};
export const icon = k => svg(ICON[k] ?? k); // a name, or the drawing itself
