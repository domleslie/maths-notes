import { Surface } from './canvas.js';
import { Dock, PLACES } from './dock.js';
import { Overview } from './overview.js';
import { ZoomWindow, NO_TOOLS } from './zoomwin.js';
import { watch, typing } from './viewport.js';
import { night, shade } from './dark.js';
import { clip } from './copies.js';
import { PAPERS, paperPicker } from './paper.js';
import { uid, transformed, unionBox } from './geometry.js';
import { drawItem } from './items.js';
import { PRESETS, placeGraph, scales, handles, dragHandle, tangentText, shadedArea, curve } from './graph.js';
import { guard, pencilBusy } from './hand.js';
import { writePad } from './pad.js';
import { EXTRAS, EXTRA_GROUPS, loadExtra, extra } from './extras.js';
import { textHeight } from './items.js';
import { show } from './analyse.js';
import { CHARTS } from './charts.js';
import { parseFormula } from './formula.js';
import { allLessons, lessons, putLesson, stamps, putStamp, dropStamp, takeOldPages, forgetOldPages } from './store.js';
import { $, make, press, toast, icon } from './ui.js';
import { Instruments } from './instruments.js';
import { Keeper, newLesson } from './lessons.js';
import { Library, purge, sendFiles, sheet, pickFile, pdfPages } from './library.js';
import { Media, mmss, timer } from './media.js';
import { events as assets, forgetAll, forgetSheets } from './assets.js';
import { parseEquation, typedForm, equationSize, drawEquation } from './equation.js';
import { Indexer, keepOffline, prepare, readMaths, writingText } from './reader.js';
import { flatten, makePdf, pageImages, pagePng, pagePrint, shareState } from './export.js';

const VERSION = 20; // the same number as CACHE in sw.js
const colourName = c => COLOUR_NAMES[COLOURS.indexOf(c)] ?? HL_NAMES[HL_COLOURS.indexOf(c)] ?? `Colour ${c}`;
const COLOURS = ['#1b2430', '#1d5fd1', '#cf2f2f', '#1a8a4a', '#8a3fc0'];
const COLOUR_NAMES = ['Black', 'Blue', 'Red', 'Green', 'Purple'];
const HL_COLOURS = ['#ffd60a', '#5de06b', '#4fc3ff', '#ff7ab8', '#ff9f43'];
const HL_NAMES = ['Yellow', 'Green', 'Blue', 'Pink', 'Orange'];
const MORE_COLOURS = [
  '#1b2430', '#5b6876', '#9aa5b1', '#7a4a2a', '#cf2f2f', '#e8590c', '#e0a100', '#1a8a4a',
  '#0c8599', '#1d5fd1', '#3b2fb8', '#8a3fc0', '#d6336c', '#ff8fa3', '#74c0fc', '#8ce99a',
];
const LIMITS = { pen: [0.8, 10], hl: [6, 50], eraser: [10, 120] };
const SIZES = { pen: [1.5, 2.3, 3.8], hl: [12, 18, 28], eraser: [18, 34, 64] };

// ---------- settings ----------

const opts = {
  tool: 'pen', penColour: COLOURS[0], penSize: 2.3, hlColour: HL_COLOURS[0], hlSize: 18, eraserSize: 34,
  eraseWhole: false, shape: 'auto', dash: false, graph: 'four',
  pen: 'pen', colours: COLOURS, hlColours: HL_COLOURS, sizes: SIZES,
  pressure: 0.6, predict: true, tidy: true, scribble: true, ring: true, oneFinger: true, finger: false, stats: false, paper: 'grid', favBar: true, remind: 7, dark: false, along: true, split: 0.5, dock: 'top', dockAt: null, shareKind: 'images', still: false,
  favs: [
    { tool: 'pen', pen: 'pen', c: '#1b2430', size: 2.3 }, { tool: 'pen', pen: 'pen', c: '#1d5fd1', size: 2.3 },
    { tool: 'pen', pen: 'pen', c: '#cf2f2f', size: 2.3 }, { tool: 'pen', pen: 'pencil', c: '#1b2430', size: 2.3 },
    { tool: 'pen', pen: 'dash', c: '#5b6876', size: 2.3 }, { tool: 'hl', c: '#ffd60a', size: 18 },
  ],
};
try { Object.assign(opts, JSON.parse(localStorage.getItem('options'))); } catch { /* first visit */ }
const set = (k, v) => { opts[k] = v; localStorage.setItem('options', JSON.stringify(opts)); drawBar(); };

// ---------- surface ----------

let surface, keeper, toolBefore = null; // the pen to go back to after circling something
const instruments = new Instruments($('stage'), () => surface?.view.s ?? 1);
const common = {
  view: () => surface && placeFloats(),
  select: () => {
    if (!surface) return;
    if (!surface.sel && toolBefore) { const k = toolBefore; toolBefore = null; if (opts.tool === 'lasso') set('tool', k); }
    drawStrip();
  },
  ring: r => offerRing(r),
  blank: (i, at) => offerPaste(i, at),
  placed: (page, g) => { $('toast').hidden = true; set('tool', 'pen'); surface.select({ page, ids: new Set([g.id]) }); if (!g.line) openGraphPanel(g.id); },
  stats: (e, n) => opts.stats && countSample(e, n),
  hint: () => toast('Write with the Apple Pencil. Use fingers to scroll and zoom.'),
  locked: () => toast('The page is held still. Tap the lock to move it with your fingers again.', 4000),
  grab: (i, p, reach) => grabHandle(i, p, reach),
  tap: (i, it, at) => {
    if (it.t === 'v') media.play(it);
    else if (it.t === 'w') tapExtra(it, at);
    else if (it.set && !it.open) {
      // Steps open in order, whichever is tapped.
      const next = surface.pages[i].items.filter(q => q.t === 'k' && q.set === it.set && !q.open).sort((a, b) => a.n - b.n)[0];
      surface.preview({ ...next, open: true }); keeper.soon();
    } else { surface.preview({ ...it, open: !it.open }); keeper.soon(); }
  },
};
// Two lessons can be open side by side. `surface` and `keeper` are those of the one in use.
const unsaved = () => toast('This lesson could not be saved. The iPad may be out of space.', 6000);
const panes = [];
function addPane(host, tools, frame) {
  const pane = {};
  pane.surface = new Surface(host, opts, { ...common, change: () => { pane.keeper.soon(); zoomwin?.sync(); drawBar(); } }, tools, frame);
  pane.keeper = new Keeper(pane.surface, unsaved);
  panes.push(pane);
  host.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch' || !surface.resting(e)) activate(pane); }, true);
  return pane;
}
let zoomwin = null;
({ surface, keeper } = addPane($('stage'), instruments));
zoomwin = new ZoomWindow({ main: surface, opts, on: common, set: (k, v) => set(k, v), changed: () => measureBar() });
const everywhere = () => { for (const p of panes) p.surface.later(); if (zoomwin.open) zoomwin.lens.later(); };
assets.ready = everywhere;
assets.idle = () => surface.idle;
assets.failed = () => toast('A page of the PDF could not be drawn.');
let dock, room = '', presenting = false;
/** Fit the page into the space the bars leave. */
function measureBar() {
  if (!dock || !panes.length || dock.moving) return;
  // In presenter view the tools lie over the page, so that showing them does not move it.
  const bar = $('bar').offsetHeight, t = presenting ? { top: 0, bottom: 0, left: 0, right: 0 } : dock.takes(), css = document.documentElement.style;
  css.setProperty('--bar', bar + 'px'); css.setProperty('--inset', (presenting ? 0 : bar) + t.top + 'px'); css.setProperty('--foot', t.bottom + 'px'); css.setProperty('--rim', t.right + 'px');
  const x0 = t.left, x1 = innerWidth - t.right, y0 = (presenting ? 0 : bar) + t.top, y1 = innerHeight - t.bottom - zoomwin.height, side = panes[1]?.open;
  css.setProperty('--foot', t.bottom + zoomwin.height + 'px');
  const key = [x0, x1, y0, y1, side, side && opts.split, side && innerHeight].join();
  if (key !== room) {
    room = key;
    const [one, two] = panes;
    if (!side) one.surface.room({ inset: y0, pad: [t.left, t.right], foot: innerHeight - y1 });
    else if (innerWidth > innerHeight) {
      const x = Math.round(x0 + (x1 - x0) * opts.split);
      one.surface.room({ inset: y0, pad: [t.left, innerWidth - x + 4], foot: innerHeight - y1 });
      frameSide(x + 4, y0, x1, y1); $('split').style.cssText = `left:${x - 12}px;top:${y0}px;width:24px;height:${y1 - y0}px`;
      two.surface.room({ inset: y0 + SIDEBAR, pad: [x + 4, t.right], foot: innerHeight - y1 });
    } else {
      const y = Math.round(y0 + (y1 - y0) * opts.split);
      one.surface.room({ inset: y0, pad: [t.left, t.right], foot: innerHeight - y + 4 });
      frameSide(x0, y + 4, x1, y1); $('split').style.cssText = `left:${x0}px;top:${y - 12}px;width:${x1 - x0}px;height:24px`;
      two.surface.room({ inset: y + 4 + SIDEBAR, pad: [t.left, t.right], foot: innerHeight - y1 });
    }
    showActive();
  }
  zoomwin.place(x0, x1, innerHeight - t.bottom);
}
addEventListener('resize', () => measureBar());
watch({ busy: () => panes.some(p => p.surface.act) || !!zoomwin.lens?.act, after: () => { for (const p of panes) p.surface.check(); } });
/** The part of the page in use that nothing covers. */
const clear = () => ({ x0: surface.pad[0], y0: surface.inset, x1: innerWidth - surface.pad[1], y1: innerHeight - surface.foot });

// ---------- two lessons side by side ----------

const SIDEBAR = 46; // height of the bar above the second lesson
function frameSide(x0, y0, x1, y1) {
  $('sidebar').style.cssText = `left:${x0}px;top:${y0}px;width:${x1 - x0}px;height:${SIDEBAR}px`;
  y0 += SIDEBAR;
  $('side').style.cssText = `left:${x0}px;top:${y0}px;width:${x1 - x0}px;height:${y1 - y0}px`;
  for (const c of $('side').children) { c.style.left = -x0 + 'px'; c.style.top = -y0 + 'px'; }
  if (panes[1].surface.base.width < 2) panes[1].surface.resize(true);
}
/** A line along the top of the lesson the tools belong to. */
function showActive() {
  $('active').hidden = !panes[1]?.open;
  if ($('active').hidden) return;
  const a = clear();
  $('active').style.cssText = `left:${a.x0}px;top:${a.y0 - (surface === panes[0].surface ? 0 : SIDEBAR)}px;width:${a.x1 - a.x0}px`;
}
function activate(pane) {
  if (surface === pane.surface) return;
  closePop(); hideRing(); surface.select(null);
  ({ surface, keeper } = pane);
  barKey = ''; drawBar(); placeFloats(); showActive();
}
async function openBeside(l) {
  zoomwin.open && zoomwin.close();
  const pane = panes[1] ?? addPane($('side'), NO_TOOLS, $('stage'));
  await pane.keeper.open(l);
  pane.open = true;
  for (const id of ['side', 'sidebar', 'split']) $(id).hidden = false;
  $('sidebar').replaceChildren(
    make('button', { className: 'name', press: chooseBeside, 'aria-label': 'Choose another lesson' }, make('b', { textContent: l.title || l.topic || 'Lesson' }), make('small', { textContent: [l.cls, l.title && l.topic].filter(Boolean).join(' · ') })),
    make('button', { textContent: '×', 'aria-label': 'Close this lesson', tap: closeBeside }));
  measureBar(); pane.surface.fit(); activate(pane); everywhere();
}
async function closeBeside() {
  const pane = panes[1];
  if (!pane?.open) return;
  await leave(pane);
  activate(panes[0]);
  pane.open = false; pane.keeper.lesson = null;
  for (const id of ['side', 'sidebar', 'split']) $(id).hidden = true;
  pane.surface.resize(); // gives the canvas memory back
  measureBar();
}
async function chooseBeside() {
  closePop();
  const open = panes.map(p => p.keeper.lesson?.id), list = (await lessons()).filter(l => !open.includes(l.id)).sort((a, b) => b.updated - a.updated);
  const box = make('div', { className: 'pick' }), find = make('input', { type: 'search', placeholder: 'Search lessons', 'aria-label': 'Search lessons' });
  const draw = () => {
    const q = find.value.trim().toLowerCase(), hits = list.filter(l => [l.title, l.topic, l.cls, l.typed].join(' ').toLowerCase().includes(q));
    box.replaceChildren(...hits.slice(0, 40).map(l => make('button', { tap: async () => { close(); try { await openBeside(l); } catch { toast('This lesson could not be opened.'); } } },
      l.thumb ? make('img', { src: l.thumb, alt: '' }) : make('span', { className: 'blank' }),
      make('span', {}, make('b', { textContent: l.title || l.topic || 'Lesson' }), make('small', { textContent: [l.cls, l.title && l.topic, l.date].filter(Boolean).join(' · ') })))),
    ...(hits.length ? [] : [make('p', { className: 'note', textContent: list.length ? 'Nothing matches that search.' : 'There is no other lesson yet. Make one from the lesson list first.' })]));
  };
  find.addEventListener('input', draw); draw();
  const close = sheet('Open beside this lesson', [list.length > 6 ? find : null, box]);
}
{
  const bar = $('split');
  let id = null;
  bar.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && surface.resting(e)) return; e.preventDefault(); closePop(); id = e.pointerId; bar.setPointerCapture?.(id); });
  bar.addEventListener('pointermove', e => {
    if (id !== e.pointerId) return;
    const t = dock.takes(), wide = innerWidth > innerHeight, lo = wide ? t.left : $('bar').offsetHeight + t.top, hi = wide ? innerWidth - t.right : innerHeight - t.bottom;
    opts.split = Math.max(0.28, Math.min(0.72, ((wide ? e.clientX : e.clientY) - lo) / (hi - lo)));
    if (Math.abs(opts.split - 0.5) < 0.02) opts.split = 0.5;
    measureBar();
  });
  for (const n of ['pointerup', 'pointercancel']) bar.addEventListener(n, e => { if (id === e.pointerId) { id = null; set('split', opts.split); } });
}

/** Dark or white pages, whichever is chosen. */
function setDark() {
  night.on = !!opts.dark;
  document.documentElement.toggleAttribute('data-dark', night.on);
  document.querySelector('meta[name=theme-color]').content = night.on ? '#181b1f' : '#f7f8f9';
  barKey = favKey = ''; forgetSheets(); drawBar(); everywhere();
}

// ---------- lessons ----------

const lesson = () => keeper.lesson;
const media = new Media({
  get surface() { return surface; }, lesson, colour: () => opts.penColour,
  changed: async l => { l.updated = Date.now(); await putLesson(l); },
});
const library = new Library({
  open: async l => {
    media.stopAll(); forgetAll();
    const there = panes.find(p => p.keeper.lesson?.id === l.id);
    if (there || !panes[0].keeper.lesson) activate(there ?? panes[0]);
    if (panes[1] && surface === panes[1].surface) { await openBeside(l); return; }
    await keeper.open(l); localStorage.setItem('lesson', l.id); barKey = ''; drawBar(); zoomwin.sync(); everywhere();
  },
  create: (l, pages) => keeper.create(l, pages),
  current: id => panes.map(p => p.keeper.lesson).find(l => l?.id === id),
  closed: id => {
    const pane = panes.find(p => p.keeper.lesson?.id === id);
    if (!pane) return;
    pane.keeper.lesson = null; pane.keeper.dirty = false;
    if (pane === panes[0]) localStorage.removeItem('lesson'); else closeBeside();
  },
  paper: () => opts.paper, remind: () => opts.remind,
  found: (pageId, boxes) => {
    const i = surface.pages.findIndex(p => p.id === pageId);
    if (i < 0) return;
    surface.goTo(i);
    const first = boxes.reduce((a, b) => (b.y0 < a.y0 ? b : a), boxes[0]);
    if (first) { surface.view.y -= Math.max(0, first.y0 * surface.view.s - surface.H / 3); surface.clampView(); surface.redraw(); }
    const { s, x, y } = surface.view;
    const marks = boxes.map(b => make('div', { className: 'mark', style: `left:${x + (surface.left(i) + b.x0) * s - 5}px;top:${y + (surface.tops[i] + b.y0) * s - 5}px;width:${(b.x1 - b.x0) * s + 10}px;height:${(b.y1 - b.y0) * s + 10}px` }));
    const host = surface.host, { offsetLeft, offsetTop } = host;
    for (const m of marks) m.style.margin = `${-offsetTop}px 0 0 ${-offsetLeft}px`;
    host.append(...marks);
    const clear = () => { marks.forEach(m => m.remove()); host.removeEventListener('pointerdown', clear, true); };
    host.addEventListener('pointerdown', clear, true); setTimeout(clear, 3000);
  },
});
const overview = new Overview({ get surface() { return surface; }, lesson });
new Indexer(panes[0].surface, () => panes[0].keeper.lesson, () => library.wordsChanged());
/** Save a lesson with a fresh picture for the list. */
async function leave({ surface, keeper }) {
  const l = keeper.lesson;
  if (!l) return;
  try {
    const c = await flatten(surface.pages[0], 300);
    l.thumb = c.toDataURL('image/jpeg', 0.7);
  } catch { /* the list shows a blank card instead */ }
  l.typed = [...surface.pages.flatMap(p => p.items).filter(it => it.t === 'x' || it.t === 'e').map(it => it.text ?? it.src), ...surface.pages.map(p => p.mark ?? '')].join(' ').slice(0, 4000);
  keeper.dirty = true;
  await keeper.save(true);
}
async function showLibrary() {
  for (const f of [...floats.values()]) f.close(); // tool windows belong to the lesson that was open
  present(false); closePop(); surface.select(null); media.stopAll();
  await Promise.all(panes.map(leave));
  library.show();
}
document.addEventListener('visibilitychange', () => document.hidden && saveAll());
addEventListener('pagehide', () => saveAll());
const saveAll = () => Promise.all(panes.map(p => p.keeper.save(true)));

// ---------- toolbar ----------

const blankPaper = p => (p.pdf ? opts.paper : p.paper); // a blank page next to a PDF page gets your usual paper
const TOOLS = [['pen', 'Pen'], ['hl', 'Highlighter'], ['eraser', 'Eraser'], ['lasso', 'Lasso select'], ['shape', 'Lines and shapes'], ['graph', 'Graphs and charts'], ['laser', 'Laser pointer']];
const toolButtons = TOOLS.map(([k, name]) => make('button', {
  html: icon(k), title: name, 'aria-label': name, press: () => {
    const again = opts.tool === k;
    const wasOpen = popFor === k;
    closePop(); surface.select(null); set('tool', k);
    if (k === 'lasso') prepare();
    if (k === 'shape' || k === 'graph' || ((k === 'eraser' || k === 'pen') && again)) if (!wasOpen) openPop(k, toolButtons[TOOLS.findIndex(t => t[0] === k)], PANELS[k]);
  },
}));
$('tools').append(...toolButtons);
$('undo').innerHTML = icon('undo'); $('redo').innerHTML = icon('redo'); $('more').innerHTML = icon('more');
$('home').innerHTML = icon('home'); $('add').innerHTML = icon('plus'); $('share').innerHTML = icon('share');
press($('home'), showLibrary);
press($('add'), () => togglePop('add', $('add')));
press($('untuck'), () => peek(true));
press($('present'), () => (presenting ? present(false) : togglePop('screen', $('present'))));
press($('lock'), () => { closePop(); set('still', !opts.still); drawLock(); toast(opts.still ? 'The page is held still. Only the Pencil works on it.' : 'Fingers scroll and zoom the page again.'); });
function drawLock() { $('lock').innerHTML = icon(opts.still ? 'lock' : 'unlock'); $('lock').setAttribute('aria-pressed', opts.still); }
$('present').innerHTML = icon('screen'); drawLock();
$('share').addEventListener('click', openShare);
/** Presenter view shows the class nothing but the page. The tools come when asked for, and go at the next touch on the page. */
function present(on) {
  if (on === presenting) return;
  const first = on && !localStorage.getItem('presented');
  if (first) { localStorage.setItem('presented', 1); toast('Tap the grey dot at the top right to get your tools.', 5000); }
  closePop(); presenting = on;
  $('present').setAttribute('aria-pressed', on);
  peek(!on);
  clearTimeout(presentTimer);
  if (on) document.body.dataset.present = first ? 'first' : ''; else delete document.body.dataset.present;
  if (first) presentTimer = setTimeout(() => { if (presenting) document.body.dataset.present = ''; }, 5000);
}
let presentTimer;
function peek(on) { closePop(); $('bar').hidden = $('pens').hidden = !on; $('untuck').hidden = on; measureBar(); }
$('grip').innerHTML = icon('grip');
dock = new Dock({
  place: opts.dock, at: opts.dockAt,
  moved: (place, at) => { opts.dockAt = at; set('dock', place); measureBar(); },
  busy: e => e.pointerType === 'touch' && surface.resting(e),
  tap: () => togglePop('dock', $('grip')),
});
$('grip').addEventListener('pointermove', () => dock.moving && closePop());
press($('undo'), () => { closePop(); surface.undo(); });
press($('redo'), () => { closePop(); surface.redo(); });
press($('page'), () => togglePop('page', $('page')));
press($('more'), () => togglePop('more', $('more')));
$('paper').innerHTML = icon('paper') + '<span>Paper</span>';
press($('paper'), () => togglePop('paper', $('paper')));
for (const [id, k] of [['zoomin', 1.25], ['zoomout', 0.8]]) press($(id), () => { closePop(); surface.zoomTo(surface.view.s * k); });
press($('zoomfit'), () => { closePop(); surface.fit(); });

let barKey = '', penIcon = 'pen';
const favOn = f => opts.tool === f.tool && (f.tool === 'hl' ? opts.hlColour === f.c && opts.hlSize === f.size : opts.pen === f.pen && opts.penColour === f.c && opts.penSize === f.size);
let favKey = '';
function drawFavs() {
  const key = JSON.stringify([opts.favBar, opts.favs, opts.favs.map(favOn), opts.tool]);
  if (key === favKey) return;
  favKey = key;
  const box = $('favs');
  box.hidden = !opts.favBar;
  const now = opts.tool === 'hl' ? { tool: 'hl', c: opts.hlColour, size: opts.hlSize } : { tool: 'pen', pen: opts.pen, c: opts.penColour, size: opts.penSize };
  box.replaceChildren(...opts.favs.map((f, i) => {
    const w = f.tool === 'hl' ? 11 : Math.min(9, 1 + f.size * 1.3);
    return make('button', {
      'aria-label': `Favourite ${i + 1}: ${colourName(f.c)} ${f.tool === 'hl' ? 'highlighter' : PEN_LIST.find(p => p[0] === f.pen)[1]}`, 'aria-pressed': favOn(f),
      html: `<svg viewBox="0 0 40 24" style="color:${shade(f.c)}"><path d="M5 16C12 2 17 22 24 12S33 7 35 9" stroke-width="${w}" ${f.pen === 'dash' ? 'stroke-dasharray="6 6"' : f.pen === 'pencil' ? 'opacity=".55" stroke-dasharray="1.500 1.200" stroke-linecap="butt"' : ''} ${f.tool === 'hl' ? 'opacity=".55"' : ''}/></svg>`,
      press: () => {
        const on = favOn(f), wasOpen = popFor === 'fav';
        closePop(); surface.select(null);
        if (on) { if (!wasOpen) openPop('fav', box.children[i], () => [row('Remove from favourites', () => { closePop(); set('favs', opts.favs.filter(q => q !== f)); }, { cls: 'danger' })]); return; }
        if (f.tool === 'hl') Object.assign(opts, { hlColour: f.c, hlSize: f.size }); else Object.assign(opts, { pen: f.pen, penColour: f.c, penSize: f.size });
        set('tool', f.tool);
      },
    });
  }), make('button', {
    className: 'save', textContent: '+ Save pen', disabled: !['pen', 'hl'].includes(opts.tool) || opts.favs.some(favOn) || opts.favs.length > 11,
    press: () => set('favs', [...opts.favs, now]),
  }));
}
function drawBar() {
  TOOLS.forEach(([k], i) => toolButtons[i].setAttribute('aria-pressed', opts.tool === k));
  if (penIcon !== opts.pen) { penIcon = opts.pen; toolButtons[0].innerHTML = icon(penIcon); }
  $('undo').disabled = !surface.past.length; $('redo').disabled = !surface.future.length;
  const hl = opts.tool === 'hl', er = opts.tool === 'eraser', sel = !!surface.sel;
  const kind = hl ? 'hl' : er ? 'eraser' : 'pen';
  const colour = hl ? opts.hlColour : opts.penColour, size = opts[kind + 'Size'];
  const list = hl ? opts.hlColours : opts.colours, sizes = opts.sizes[kind];
  drawFavs();
  const key = [opts.tool, colour, size, sel, list, sizes].join();
  if (key === barKey) return;
  barKey = key;
  const plain = opts.tool === 'graph' || opts.tool === 'laser' || opts.tool === 'cover';
  const inks = !er && (opts.tool !== 'lasso' || sel) && !plain;
  $('colours').replaceChildren(...(inks ? list.map((c, i) => make('button', {
    'aria-label': colourName(c), 'aria-pressed': c === colour, press: () => {
      const again = c === colour && !surface.sel, wasOpen = popFor === 'colour';
      closePop();
      if (again) { if (!wasOpen) openPop('colour', $('colours').children[i], PANELS.colour); return; }
      if (surface.sel) surface.editSelection(it => [['s', 'x', 'e'].includes(it.t) ? { ...it, c } : it]);
      set(hl ? 'hlColour' : 'penColour', c);
    },
  }, make('i', { '--c': shade(c) }))) : []));
  $('sizes').replaceChildren(...(opts.tool !== 'lasso' && !plain ? sizes.map((s, i) => make('button', {
    'aria-label': ['Thin', 'Medium', 'Thick'][i], 'aria-pressed': s === size, press: () => {
      const wasOpen = popFor === 'size';
      closePop();
      if (s !== size) set(kind + 'Size', s);
      else if (!wasOpen) openPop('size', $('sizes').children[i], PANELS.size);
    },
  }, make('i', { '--h': Math.max(1.5, Math.min(18, er ? s / 5 : hl ? s / 2 : s * 1.7)) + 'px' }))) : []));
}

// ---------- popovers ----------

let popFor = null;
function openPop(key, anchor, fill) {
  popFor = key;
  const pop = $('pop');
  pop.replaceChildren(...fill()); pop.hidden = false; pop.scrollTop = 0;
  const r = anchor.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
  const t = dock.takes(), a = { x0: t.left, y0: $('bar').offsetHeight + t.top, x1: innerWidth - t.right, y1: innerHeight - t.bottom }, pens = anchor.closest('#pens') && $('pens').getBoundingClientRect(), at = dock.place;
  let x = r.left + r.width / 2 - w / 2, y = anchor.closest('#bar') ? $('bar').offsetHeight + 8 : r.top;
  if (pens && (at === 'left' || at === 'right')) x = at === 'left' ? a.x0 + 8 : a.x1 - w - 8;
  else if (pens && at !== 'bottom') y = pens.bottom + h + 16 < innerHeight || pens.top < h + a.y0 ? pens.bottom + 8 : pens.top - h - 8;
  else if (pens) y = a.y1 - h - 8;
  pop.style.left = Math.max(a.x0 + 8, Math.min(a.x1 - w - 8, x)) + 'px';
  pop.style.top = Math.max((anchor.closest('#bar') ? $('bar').offsetHeight : a.y0) + 8, Math.min(a.y1 - h - 8, y)) + 'px';
}
function togglePop(key, anchor) { const was = popFor === key; closePop(); if (!was) openPop(key, anchor, PANELS[key]); }
function closePop() { if (popFor) { document.activeElement?.blur?.(); popFor = null; $('pop').hidden = true; } }
const refill = () => { const s = $('pop').scrollTop; $('pop').replaceChildren(...PANELS[popFor]()); $('pop').scrollTop = s; };
const pages = ['stage', 'side', 'zoomwin'], onPage = el => pages.some(id => $(id).contains(el));
guard(onPage);
// Something is being filled in: a hand that rests beside it must not close it, or the keyboard.
const filling = () => (popFor && !$('pop').hidden && !!$('pop').querySelector('input:not([type=range]):not([type=color])')) || typing();
const rests = new Map();
addEventListener('pointerdown', e => {
  if (!onPage(e.target)) return;
  if (e.pointerType === 'pen' && popFor && filling()) {
    // Writing in a box often runs over its edge.
    const b = $('pop').getBoundingClientRect(), far = Math.hypot(Math.max(b.left - e.clientX, 0, e.clientX - b.right), Math.max(b.top - e.clientY, 0, e.clientY - b.bottom));
    if (far < 44) { e.preventDefault(); e.stopImmediatePropagation(); return; }
  }
  if (e.pointerType === 'touch' && filling()) {
    rests.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), alone: !rests.size });
    if (typing() || surface.resting(e)) { e.preventDefault(); e.stopImmediatePropagation(); }
    return;
  }
  closePop();
  if (presenting && !$('bar').hidden && !(e.pointerType === 'touch' && surface.resting(e))) peek(false);
}, true);
// A short, clean tap with one finger still means: I have finished here.
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => {
  const r = rests.get(e.pointerId);
  if (!rests.delete(e.pointerId) || n === 'pointercancel' || !r.alone || rests.size) return;
  if (performance.now() - r.t > 220 || Math.hypot(e.clientX - r.x, e.clientY - r.y) > 10 || Math.max(e.width, e.height) > 100 || pencilBusy(1500)) return;
  if (typing()) document.activeElement.blur(); else closePop();
}, true);
// Without this, Safari itself ends the typing when the hand touches the page.
addEventListener('touchstart', e => { if (onPage(e.target) && typing() && e.cancelable) e.preventDefault(); }, { capture: true, passive: false });

const heading = s => make('h2', { textContent: s });
const row = (name, fn, o = {}) => make('button', { className: 'row ' + (o.cls ?? ''), [o.tap ? 'tap' : 'press']: fn, disabled: !!o.off, ...(o.on !== undefined && { 'aria-pressed': o.on }) },
  o.icon ? make('span', { html: icon(o.icon), style: 'flex:none;display:flex' }) : null, make('span', {}, name, o.small ? make('small', { textContent: o.small }) : null));
const toggle = (name, k, small) => make('button', {
  className: 'row switch', role: 'switch', 'aria-checked': !!opts[k], press: () => { set(k, !opts[k]); refill(); showStats(); placeFloats(); },
}, make('span', {}, name, small ? make('small', { textContent: small }) : null));
const segments = (choices, value, fn) => make('div', { className: 'seg' }, ...choices.map(([v, name]) =>
  make('button', { textContent: name, 'aria-pressed': v === value, press: () => { fn(v); if (popFor) refill(); } })));

const zoomRow = () => row(zoomwin.open ? 'Close the zoom window' : 'Zoom window', async () => { closePop(); if (panes[1]?.open) await closeBeside(); zoomwin.toggle(); }, { icon: 'zoomwin', small: zoomwin.open ? '' : 'Write large, and it lands small on the page', tap: true });
const besideRow = () => (panes[1]?.open ? row('Close the second lesson', () => { closePop(); closeBeside(); }, { icon: 'beside', tap: true })
  : row('Two lessons side by side', chooseBeside, { icon: 'beside', small: 'Such as a worksheet and its answers', tap: true }));

const PEN_LIST = [
  ['pen', 'Pen', 'Everyday writing'],
  ['fountain', 'Fountain pen', 'Thick and thin with direction'],
  ['brush', 'Brush pen', 'Press harder for bold strokes'],
  ['pencil', 'Pencil', 'Lean it over to shade'],
  ['dash', 'Dashed pen', 'For asymptotes and construction lines'],
];
const kindNow = () => (opts.tool === 'hl' ? 'hl' : opts.tool === 'eraser' ? 'eraser' : 'pen');
/** Change the colour in the toolbar slot that is in use. */
function swapColour(c) {
  const hl = opts.tool === 'hl', slots = hl ? 'hlColours' : 'colours', now = hl ? 'hlColour' : 'penColour';
  if (!opts[slots].includes(c)) opts[slots] = opts[slots].map(q => (q === opts[now] ? c : q));
  set(now, c);
}
const tiles = list => make('div', { className: 'tiles' }, ...list.map(([k, name, fn]) =>
  make('button', { tap: () => { closePop(); fn(); } }, make('span', { html: icon(k) }), name)));
const PANELS = {
  screen: () => [
    heading('What the class sees'),
    row('Presenter view', () => { closePop(); present(true); }, { icon: 'screen', small: 'Hides the tools on this iPad, for AirPlay' }),
    row(cast?.link.connected ? 'Shown on the Mac' : 'Show on the Mac', openCast, { icon: 'beside', small: cast ? CAST_STATES[cast.link.state] : 'The class sees only the page. Your tools stay here.', tap: true }),
    ...(cast ? [row('Stop showing on the Mac', stopCast, { tap: true })] : []),
  ],
  dock: () => [
    heading('Where the pens go'),
    ...PLACES.map(([k, name]) => row(name, () => { closePop(); dock.put(k, true); }, { on: dock.place === k })),
    make('p', { className: 'tip', textContent: 'You can also drag the dots to any edge, or leave the bar floating.' }),
  ],
  add: () => [
    heading('Put on the page'),
    tiles([
      ...(clip.now ? [['paste', 'Paste', () => paste()]] : []),
      ['text', 'Text', () => media.text()], ['equation', 'Equation', () => equationPanel()], ['photo', 'Photo', () => media.photo()], ['pdf', 'PDF', addPdf],
      ['video', 'Video', () => media.video()], ['youtube', 'YouTube', () => media.youtube()], ['stamp', 'Stamps', openStamps],
    ]),
    ...(EXTRAS.length ? [heading('Maths tools'), tiles([...EXTRAS.filter(q => !q[3]).map(([k, name, pic]) => [pic, name, () => useExtra(k)]), ...EXTRA_GROUPS.map(([name, pic]) => [pic, name, () => extraGroup(name)])])] : []),
    heading('Drawing instruments'),
    tiles(['ruler', 'protractor', 'compass'].map(k => [k, k[0].toUpperCase() + k.slice(1), () => {
      activate(panes[0]); instruments.show(k);
      if (instruments.kind) toast(k === 'compass' ? 'Drag the white handle to set the radius, then draw around the circle.' : k === 'ruler' ? 'Move it with one finger, turn it with two. Draw along the top edge.' : 'Draw outwards from the centre for a whole-degree angle.', 5000);
    }])),
    heading('For class'),
    tiles([
      ['steps', 'Hide steps', hideStepsHelp],
      ['cover', 'Cover', () => { surface.select(null); set('tool', 'cover'); toast('Drag over what you want to hide. Tap a cover to reveal it.', 4500); }],
      ['timer', 'Timer', timer], ['mic', media.recorder ? 'Stop' : 'Record', () => media.record()],
    ]),
    ...(lesson()?.recordings.length ? [heading('Recordings'), ...lesson().recordings.map((r, i) => row(`Recording ${i + 1}`, () => { closePop(); media.listen(r); }, { icon: 'mic', small: `${new Date(r.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}, ${mmss(r.length / 1000)} long`, tap: true }))] : []),
  ],
  pen: () => PEN_LIST.map(([k, n, small]) => row(n, () => { set('pen', k); closePop(); }, { icon: k, small, on: opts.pen === k })),
  colour: () => {
    const hl = opts.tool === 'hl', now = hl ? opts.hlColour : opts.penColour;
    const own = make('input', { type: 'color', value: now, 'aria-label': 'Any colour' });
    own.addEventListener('change', () => { swapColour(own.value); refill(); });
    return [
      heading('Change this colour'),
      make('div', { className: 'swatches' }, ...(hl ? [...HL_COLOURS, '#c9a7ff', '#a3e635', '#ffb4a2'] : MORE_COLOURS).map(c =>
        make('button', { 'aria-label': colourName(c), 'aria-pressed': c === now, press: () => { swapColour(c); refill(); } }, make('i', { '--c': shade(c) })))),
      make('label', { className: 'row' }, make('span', {}, 'Any colour'), own),
    ];
  },
  size: () => {
    const kind = kindNow(), [lo, hi] = LIMITS[kind], key = kind + 'Size';
    const dot = make('i', { className: 'dot', '--c': kind === 'eraser' ? '#c4ccd4' : shade(kind === 'hl' ? opts.hlColour : opts.penColour) });
    const fit = () => dot.style.setProperty('--h', Math.min(60, kind === 'eraser' ? opts[key] / 2 : opts[key] * surface.view.s) + 'px');
    // Even steps feel right on a curve: fine control for thin lines, coarse for thick.
    const toSlider = v => Math.log(v / lo) / Math.log(hi / lo) * 100;
    const slider = make('input', { type: 'range', min: 0, max: 100, step: 1, value: toSlider(opts[key]), 'aria-label': 'Thickness' });
    slider.addEventListener('input', () => {
      const v = Math.round(lo * (hi / lo) ** (slider.value / 100) * 10) / 10, old = opts[key];
      if (opts.sizes[kind].some(s => s === v)) return;
      opts.sizes = { ...opts.sizes, [kind]: opts.sizes[kind].map(s => (s === old ? v : s)) };
      set(key, v); fit();
    });
    fit();
    return [heading('Change this thickness'), make('div', { className: 'preview' }, dot), make('div', { className: 'slide' }, slider)];
  },
  eraser: () => [heading('Eraser'), segments([[false, 'Part of a stroke'], [true, 'Whole stroke']], opts.eraseWhole, v => set('eraseWhole', v))],
  shape: () => [
    ...[['auto', 'Automatic: just draw it'], ['line', 'Straight line'], ['arrow', 'Arrow'], ['dot', 'Point'], ['ellipse', 'Circle or ellipse'], ['rect', 'Rectangle'], ['triangle', 'Triangle'], ['right', 'Right-angled triangle']]
      .map(([k, n]) => row(n, () => { set('shape', k); closePop(); }, { icon: k, on: opts.shape === k })),
    make('hr'), toggle('Dashed', 'dash'),
    make('p', { className: 'tip', textContent: 'On a graph, ends and points snap to the grid.' }),
  ],
  graph: () => [
    heading('Graphs'),
    ...Object.entries(PRESETS).map(([k, p]) => row(p.name, () => { set('graph', k); closePop(); toast('Drag a box where the graph should go, or tap.'); }, { icon: k === 'line' ? 'numline' : k, on: opts.graph === k })),
    heading('Statistics'),
    ...Object.entries(CHARTS).map(([k, p]) => row(p.name, () => { set('graph', k); closePop(); toast('Drag a box where the chart should go, or tap.'); }, { icon: k, on: opts.graph === k })),
  ],
  page: () => {
    const i = surface.current, p = surface.pages[i];
    return [
      heading(`Page ${i + 1} of ${surface.pages.length}`),
      make('p', { className: 'tip', textContent: lesson() ? { new: 'Not shared yet', shared: 'Shared', changed: 'Edited since you shared it' }[shareState(lesson(), p)] : '' }),
      row('See all pages', () => { closePop(); overview.show(); }, { icon: 'pages', small: 'Reorder, copy or delete pages', tap: true }),
      p.mark
        ? row('Remove the bookmark', () => { closePop(); surface.updatePage(i, { mark: undefined }); }, { icon: 'marked', small: p.mark })
        : row('Bookmark this page', () => { closePop(); nameMark(i); }, { icon: 'mark', tap: true }),
      ...(surface.pages.some(q => q.mark) ? [heading('Bookmarks'), ...surface.pages.flatMap((q, k) => (q.mark ? [row(q.mark, () => { closePop(); surface.goTo(k); }, { small: `Page ${k + 1}` })] : []))] : []),
      ...(canCopy() ? [row('Copy as a picture', () => { closePop(); copyPicture(p); }, { icon: 'photo', small: 'To paste in OneNote', tap: true })] : []),
      make('hr'),
      row('Add a page before', () => { closePop(); surface.insertPage(i, blankPaper(p)); }),
      row('Add a page after', () => { closePop(); surface.insertPage(i + 1, blankPaper(p)); }),
      make('hr'),
      row('Paper', () => openPop('paper', $('page'), PANELS.paper), { icon: 'paper', small: p.pdf ? 'PDF page' : PAPERS.find(q => q[0] === p.paper)?.[1] }),
      make('hr'), heading('Zoom'),
      segments([['fit', 'Fit width'], [2, '200%'], [4, '400%']], null, v => { v === 'fit' ? surface.fit() : surface.zoomTo(v); }),
      zoomRow(), besideRow(),
      make('hr'),
      row('Clear this page', () => { closePop(); surface.updatePage(i, { items: [] }); toast('Page cleared. Undo brings it back.'); }, { cls: 'danger', off: !p.items.length }),
      row('Delete this page', () => { closePop(); surface.removePage(i); toast('Page deleted. Undo brings it back.'); }, { cls: 'danger', off: surface.pages.length === 1 }),
    ];
  },
  paper: () => {
    const i = surface.current, p = surface.pages[i], many = surface.pages.filter(q => !q.pdf).length > 1;
    return [
      heading(p.pdf ? 'Paper for blank pages you add' : 'Paper on this page'),
      paperPicker(blankPaper(p), v => { set('paper', v); if (!p.pdf) surface.setPaper(v, k => k === i); refill(); }),
      ...(many ? [row('Use on every page', () => { const v = blankPaper(p); closePop(); surface.setPaper(v); toast(`${PAPERS.find(q => q[0] === v)[1]} on every page. Undo brings the old paper back.`); }, { small: 'PDF pages stay as they are' })] : []),
    ];
  },
  more: () => [
    row(presenting ? 'Leave presenter view' : 'Presenter view', () => present(!presenting), { icon: 'screen', small: 'The class sees only the page. A grey dot brings your tools.' }),
    row('Where the pens go', () => openPop('dock', $('more'), PANELS.dock), { small: PLACES.find(q => q[0] === dock.place)[1] }),
    zoomRow(), besideRow(),
    toggle('Favourite pens', 'favBar'),
    make('button', { className: 'row switch', role: 'switch', 'aria-checked': night.on, press: () => { set('dark', !opts.dark); setDark(); refill(); } }, make('span', {}, 'Dark pages', make('small', { textContent: 'For a dim room. Pages you share stay white.' }))),
    make('hr'),
    heading('Remind me to back up'),
    segments([[7, 'Weekly'], [14, 'Every 2 weeks'], [0, 'Never']], opts.remind, v => set('remind', v)),
    make('hr'),
    heading('Pressure'),
    segments([[0, 'Off'], [0.6, 'Light'], [1, 'Strong']], opts.pressure, v => set('pressure', v)),
    toggle('Draw ahead of the Pencil', 'predict', 'Hides lag by guessing the next few millimetres'),
    toggle('Scribble to erase', 'scribble', 'Scribble tightly over ink to remove it'),
    toggle('Circle to select', 'ring', 'Draw around writing with the pen to make a graph or move it'),
    toggle('Hold to tidy shapes', 'tidy', 'Draw a line, circle, triangle or parabola, then keep still'),
    make('hr'),
    toggle('Scroll with one finger', 'oneFinger', 'Turn off if your hand moves the page'),
    toggle('Draw with a finger', 'finger', 'Until a Pencil is used'),
    make('hr'),
    toggle('Show Pencil readings', 'stats', 'For checking speed and pressure'),
    make('p', { className: 'tip', textContent: `Version ${VERSION}` }),
  ],
};

// ---------- graph panel ----------

function openGraphPanel(id) {
  const find = () => surface.pages.flatMap(p => p.items).find(it => it.id === id);
  if (!find()) return;
  const save = change => {
    const i = surface.pages.findIndex(p => p.items.some(it => it.id === id));
    if (i < 0) return;
    surface.commit(surface.withItems(i, relink(surface.pages[i].items.map(it => (it.id === id ? { ...it, ...change } : it)), id)));
    surface.redraw();
  };
  const field = { type: 'text', autocapitalize: 'off', autocomplete: 'off', spellcheck: false, enterKeyHint: 'done' };
  const onEnter = el => el.addEventListener('keydown', e => { if (e.key === 'Enter') el.blur(); });
  const fill = () => {
    const g = find(), out = [];
    if (!g) return [make('p', { className: 'tip', textContent: 'This graph has been removed.' })];
    if (g.chart) {
      const kind = CHARTS[g.chart];
      out.push(heading(kind.name));
      for (const [k, name] of kind.fields) {
        const input = make('input', { ...field, value: g[k] ?? '', 'aria-label': name });
        onEnter(input);
        input.addEventListener('change', () => save({ [k]: input.value }));
        out.push(make('label', { className: 'field' }, name, input));
      }
      if (g.chart === 'scatter') out.push(make('button', { className: 'row switch', role: 'switch', 'aria-checked': !!g.fit, press: () => { save({ fit: !find().fit }); again(); } }, make('span', {}, 'Line of best fit')));
      out.push(make('p', { className: 'tip', textContent: kind.tip ?? 'Separate values with commas or spaces. For decimal commas, separate with semicolons: 3,5; 4,2.' }));
      return out;
    }
    if (!g.line) {
      out.push(make('div', { className: 'head' }, heading('Plot functions'), make('button', { textContent: 'Done', tap: () => { document.activeElement?.blur?.(); closePop(); } })));
      const fns = [...g.fns, { e: '', c: COLOURS[(g.fns.length + 1) % COLOURS.length] }];
      fns.forEach((fn, i) => {
        const err = make('p', { className: 'err', hidden: true });
        const input = make('input', { ...field, value: fn.e, placeholder: g.deg ? 'y = 2sin x' : 'y = x² − 3x', 'aria-label': `Function ${i + 1}` });
        onEnter(input);
        const apply = () => {
          const e = input.value.trim();
          if (e === fn.e) return;
          if (e) { try { parseFormula(e, !!g.deg); } catch (x) { err.textContent = x.message; err.hidden = false; return; } }
          const next = find().fns.slice();
          if (e) next[i] = { ...fn, e }; else next.splice(i, 1);
          save({ fns: next }); again();
        };
        input.addEventListener('change', apply);
        const write = make('button', { className: 'write', html: icon('write'), 'aria-label': `Write function ${i + 1} by hand`, press: () => {
          document.activeElement?.blur?.(); prepare();
          floats.get('pad')?.close();
          writePad({ panel: floatPanel, preview, check: e => parseFormula(e, !!g.deg), finger: () => opts.finger, done: e => {
            const now = find();
            if (!now) return;
            const next = now.fns.slice();
            if (i < next.length) next[i] = { ...next[i], e }; else next.push({ e, c: fn.c });
            save({ fns: next }); again();
          } });
        } });
        out.push(make('div', { className: 'fn' }, make('i', { '--c': shade(fn.c) }), input, write,
          i < g.fns.length ? make('button', { textContent: '×', 'aria-label': 'Remove function', press: () => { save({ fns: find().fns.filter((_, k) => k !== i) }); again(); } }) : null), err);
      });
      const letters = [...new Set(g.fns.flatMap(fn => { try { return parseFormula(fn.e, !!g.deg).letters; } catch { return []; } }))].sort();
      for (const k of letters) {
        const value = g.vars?.[k] ?? 1, shown = make('output', { textContent: `${k} = ${value}` });
        const slider = make('input', { type: 'range', min: Math.min(-5, value), max: Math.max(5, value), step: 0.1, value, 'aria-label': `Value of ${k}` });
        let before = null;
        slider.addEventListener('input', () => {
          before ??= surface.pages;
          const v = +slider.value, now = find();
          shown.textContent = `${k} = ${v}`;
          previewGraph({ ...now, vars: { ...now.vars, [k]: v } });
        });
        slider.addEventListener('change', () => { if (before) { surface.commit(surface.pages, before); before = null; } });
        out.push(make('label', { className: 'vary' }, shown, slider));
      }
      out.push(make('p', { className: 'tip', textContent: letters.length ? 'Drag to change the graph.' : 'Try x^2, 1/x, |x|, √x, or x = 3. Letters such as a in ax^2 get a slider.' }));
    }
    if (!g.line && g.fns.length) out.push(...marksPanel(g, save, again));
    out.push(heading('Axes'));
    const err = make('p', { className: 'err', hidden: true });
    const limits = (a, b, axis, step) => {
      const boxes = [a, b, step].map((k, n) => make('input', { ...field, inputMode: 'text', value: String(g[k]), 'aria-label': `${axis} ${['from', 'to', 'numbers every'][n]}` }));
      boxes.forEach(el => {
        onEnter(el);
        el.addEventListener('change', () => {
          const [lo, hi, st] = boxes.map(x => parseFloat(x.value.replace(/[−–]/g, '-').replace(',', '.')));
          const bad = !(hi > lo) ? `${axis} must go from a smaller to a larger number.` : !(st > 0) || (hi - lo) / st > 60 ? 'Choose a larger step between numbers.' : '';
          err.textContent = bad; err.hidden = !bad;
          if (!bad) { save({ [a]: lo, [b]: hi, [step]: st, even: g.even && (hi - lo) / (g.x1 - g.x0) === 1 }); again(); }
        });
      });
      return [make('div', { className: 'range' }, `${axis} from`, boxes[0], 'to', boxes[1]), make('div', { className: 'range' }, 'step', boxes[2])];
    };
    out.push(...limits('x0', 'x1', 'x', 'xs'));
    if (!g.line) out.push(...limits('y0', 'y1', 'y', 'ys'));
    out.push(err);
    return out;
  };
  const again = () => { if (popFor === 'graph-panel') $('pop').replaceChildren(...fill()); };
  const b = surface.selScreenBox(), pw = 276;
  const x = b.x1 + pw + 16 < innerWidth ? b.x1 + 16 : b.x0 - pw - 16 > 0 ? b.x0 - pw - 16 : innerWidth - pw - 8;
  closePop();
  openPop('graph-panel', { getBoundingClientRect: () => ({ left: x, width: pw - 8, top: b.y0 }), closest: () => null }, fill);
}

// ---------- handwriting to graphs and equations ----------

/** Opens a small panel beside the selection. fill() makes its contents. */
function panelBeside(key, fill) {
  const b = surface.selScreenBox(), pw = 276, below = b.y1 + 70;
  const x = b.x1 + pw + 16 < innerWidth ? b.x1 + 16 : b.x0 - pw - 16 > 0 ? b.x0 - pw - 16 : innerWidth - pw - 8;
  const top = x === innerWidth - pw - 8 ? below : b.y0;
  closePop();
  openPop(key, { getBoundingClientRect: () => ({ left: x, width: pw - 8, top }), closest: () => null }, fill);
}
function preview(src) {
  const c = make('canvas', { width: 504, height: 150, className: 'reading' }), g = c.getContext('2d');
  try { parseEquation(src); } catch { return c; }
  const { w, h } = equationSize(src, 100), size = 100 * Math.min(0.62, 470 / w, 136 / h), box = equationSize(src, size);
  drawEquation(g, { src, c: '#1f2a37', size, x: (504 - box.w) / 2, y: (150 - box.h) / 2 });
  return c;
}

let reading = 0;
async function readSelection(want) {
  const run = ++reading, sel = surface.sel, strokes = surface.selected();
  const waiting = () => [heading('Reading your writing…')];
  panelBeside('read', waiting);
  let r;
  try { r = await readMaths(strokes); } catch (e) {
    if (run === reading && popFor === 'read') $('pop').replaceChildren(heading('Not read'), make('p', { className: 'tip', textContent: /Too much/.test(e.message) ? 'Circle one equation at a time.' : 'The handwriting reader could not start. The first time, it needs internet to download.' }), make('p', { className: 'why', textContent: `Version ${VERSION}: ${String(e?.message ?? e).slice(0, 300)}` }));
    return;
  }
  if (run !== reading || popFor !== 'read' || surface.sel !== sel) return;
  // Made before the tap, because Safari only allows copying straight from it.
  const copyText = r.note ? await writingText(strokes).catch(() => '') : '';
  const all = [r, ...r.candidates].filter(q => q.latex), graph = want === 'graph';
  const usable = graph ? all.filter(q => q.plottable) : all;
  const form = q => { try { return graph ? q.text : typedForm(q.latex); } catch { return q.text || q.latex; } };
  const choices = [...new Set(usable.map(form))];
  const show = value => {
    const input = make('input', { type: 'text', autocapitalize: 'off', autocomplete: 'off', spellcheck: false, enterKeyHint: 'done', value, 'aria-label': 'What you wrote' });
    const err = make('p', { className: 'err', hidden: true });
    let picture = preview(value);
    const check = () => {
      let bad = '';
      try { graph ? parseFormula(input.value) : parseEquation(input.value); } catch (x) { bad = x.message; }
      err.textContent = bad; err.hidden = !bad;
      if (!bad) { const next = preview(input.value); picture.replaceWith(next); picture = next; }
      return !bad;
    };
    input.addEventListener('input', check);
    input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); });
    const near = surface.pages[surface.selPage()]?.items.findLast(it => it.t === 'g' && !it.chart && !it.line);
    const use = fn => () => { if (check()) { closePop(); fn(input.value.trim()); } };
    $('pop').replaceChildren(...[
      heading(value ? 'I read this as' : graph ? 'I could not read a function here' : 'I could not read this'), picture, make('div', { className: 'fn' }, input), err,
      ...choices.filter(c => c !== value).length ? [heading('Or did you write'), make('div', { className: 'chips' }, ...choices.filter(c => c !== value).map(c => make('button', { textContent: c, tap: () => show(c) })))] : [],
      make('div', { className: 'act' },
        graph && near ? make('button', { className: 'plain', textContent: 'Add to graph', tap: use(e => addToGraph(near.id, e)) }) : null,
        make('button', { className: 'main', textContent: graph ? 'New graph' : 'Replace writing', tap: use(graph ? e => graphFrom(strokes, e) : e => equationFrom(strokes, e)) })),
    ]);
    if (r.note) {
      $('pop').append(make('p', { className: 'why', textContent: `Version ${VERSION}: ${String(r.note).slice(0, 300)}` }),
        make('button', { className: 'row', textContent: 'Copy this writing', tap: async () => {
          try { await navigator.clipboard.writeText(copyText); toast('Copied. Paste it into the chat with Claude.'); } catch { toast('It could not be copied.'); }
        } }));
    }
    if (!value) { err.hidden = true; input.placeholder = 'Type it here'; }
  };
  show(choices[0] ?? '');
}
function graphFrom(strokes, e) {
  const i = surface.selPage(), p = surface.pages[i], b = unionBox(strokes);
  const key = /sin|cos|tan/.test(e) ? 'trig' : 'four', size = key === 'trig' ? [560, 240] : [340, 340];
  // The nearest place to the writing, below it if possible, that covers the least of what is on the page.
  const taken = p.items.map(it => unionBox([it])), [w, h] = size;
  const spots = [[b.x0, b.y1 + 20], [b.x1 + 24, b.y0]];
  for (let Y = 40; Y + h < p.h - 8; Y += 40) for (let X = 40; X + w < p.w - 8; X += 40) spots.push([X, Y]);
  const cost = ([X, Y], k) => {
    if (X + w > p.w - 8 || Y + h > p.h - 8) return Infinity;
    const covered = taken.reduce((sum, t) => sum + Math.max(0, Math.min(X + w, t.x1) - Math.max(X, t.x0) + 16) * Math.max(0, Math.min(Y + h, t.y1) - Math.max(Y, t.y0) + 16), 0);
    return covered * 100 + (k > 1 ? 10 + Math.hypot(X - b.x0, Y - b.y1) : k);
  };
  const [x, y] = spots.map((spot, k) => [cost(spot, k), spot]).reduce((m, c) => (c[0] < m[0] ? c : m))[1];
  const g = surface.keepOnPage(i, { ...placeGraph(key, [x, y], [x + size[0], y + size[1]]), fns: [{ e, c: COLOURS[1] }] });
  surface.addItem(i, g); surface.redraw();
  surface.select({ page: p.id, ids: new Set([g.id]) }); openGraphPanel(g.id);
}
function addToGraph(id, e) {
  const i = surface.pages.findIndex(p => p.items.some(it => it.id === id));
  if (i < 0) return;
  surface.commit(surface.withItems(i, surface.pages[i].items.map(it => (it.id !== id ? it : { ...it, fns: [...it.fns, { e, c: COLOURS[(it.fns.length + 1) % COLOURS.length] }] }))));
  surface.redraw(); surface.select({ page: surface.pages[i].id, ids: new Set([id]) }); openGraphPanel(id);
}
function equationFrom(strokes, src) {
  const i = surface.selPage(), b = unionBox(strokes), one = equationSize(src, 100), gone = new Set(strokes.map(q => q.id));
  // About as tall as the writing, within reason.
  const size = Math.max(16, Math.min(60, 100 * Math.min((b.y1 - b.y0) / one.h, (b.x1 - b.x0) * 1.15 / one.w)));
  const it = { id: uid(), at: Date.now(), t: 'e', src, c: strokes[0].c, size, x: b.x0, y: b.y0, ...equationSize(src, size) };
  surface.commit(surface.withItems(i, [...surface.pages[i].items.filter(q => !gone.has(q.id)), it]));
  surface.redraw(); surface.select({ page: surface.pages[i].id, ids: new Set([it.id]) });
}
function equationPanel(item) {
  const input = make('input', { type: 'text', autocapitalize: 'off', autocomplete: 'off', spellcheck: false, enterKeyHint: 'done', value: item?.src ?? '', placeholder: '(x+1)/2 = sqrt(5)', 'aria-label': 'Equation' });
  const err = make('p', { className: 'err', hidden: true });
  let picture = preview(input.value);
  input.addEventListener('input', () => {
    try { parseEquation(input.value); err.hidden = true; const next = preview(input.value); picture.replaceWith(next); picture = next; } catch (x) { err.textContent = x.message; err.hidden = !input.value; }
  });
  const save = make('button', { className: 'main', textContent: item ? 'Save' : 'Add', tap: () => {
    const src = input.value.trim();
    try { parseEquation(src); } catch (x) { err.textContent = x.message; err.hidden = false; return; }
    close();
    if (item) surface.editSelection(() => [{ ...item, src, ...equationSize(src, item.size) }]);
    else { const { w, h } = equationSize(src, 28); media.place({ t: 'e', src, c: opts.penColour, size: 28 }, w, h); drawBar(); }
  } });
  const close = sheet('Equation', [picture, input, err, make('p', { className: 'tip', textContent: 'Type x^2, a_1, (a+b)/(2c), sqrt(x), theta, <=. Circle handwriting with the lasso to have it typed for you.' })], [save]);
  input.focus();
}

// ---------- sharing ----------

const when = () => { const d = new Date(); return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`; };
const pageNumber = p => surface.pages.findIndex(q => q.id === p.id) + 1;
/** What is written under a shared picture, so that it is easy to place in OneNote. */
function pageLabel(p) {
  const l = lesson(), name = l.title || l.topic;
  return `Page ${pageNumber(p)} of ${surface.pages.length}, ${shareState(l, p) === 'changed' ? 'updated' : 'shared'} ${when()}${name ? `  (${name})` : ''}`;
}
async function markShared(pages) {
  const l = lesson();
  for (const p of pages) l.shared[p.id] = pagePrint(p);
  await putLesson(l);
}
const canCopy = () => !!(navigator.clipboard?.write && window.ClipboardItem);
/** Safari allows this only straight from a tap, so it gets the promise of a picture, not a finished one. */
async function copyPicture(p) {
  toast(`Copying page ${pageNumber(p)}…`, 20000);
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': pagePng(p, pageLabel(p)) })]);
    toast(`Page ${pageNumber(p)} is copied. Paste it in OneNote.`, 4500);
    return true;
  } catch { toast('The page could not be copied. Share it as a picture instead.', 4500); return false; }
}

async function openShare() {
  closePop(); surface.select(null);
  const l = lesson();
  if (!l) return;
  // Pages after the last one with writing have not been reached in class, so they stay out unless asked for.
  const total = surface.pages.length, last = test => surface.pages.findLastIndex(p => p.items.some(test)) + 1;
  let upTo = last(it => it.t === 's') || last(() => true) || surface.current + 1;
  const sets = { all: [], new: [], changed: [], shared: [] };
  const sort = () => { sets.all = surface.pages.slice(0, upTo); for (const k of ['new', 'changed', 'shared']) sets[k] = sets.all.filter(p => shareState(l, p) === k); };
  sort();
  const before = () => surface.pages.some(p => l.shared[p.id]);
  const numbers = pages => { const n = pages.map(pageNumber), s = n.length > 8 ? [...n.slice(0, 7), `${n.length - 7} more`] : n; return `${n.length > 1 ? 'pages' : 'page'} ${s.length > 1 ? `${s.slice(0, -1).join(', ')} and ${s.at(-1)}` : s[0]}`; };
  // New and edited pages are never mixed: OneNote would put them together in one new page.
  // All pages so far are the usual choice, so that a lesson taught over two days is still one page in OneNote.
  let which = 'all';
  const reach = n => { upTo = Math.max(1, Math.min(total, n)); sort(); if (!sets[which].length) which = 'all'; reset(); };
  const body = make('div');
  const go = make('button', { className: 'main' });
  const usual = [l.title || l.topic || 'Lesson', l.date].join(' ');
  const name = make('input', { type: 'text', value: l.noteName ?? usual, placeholder: usual, 'aria-label': 'Name of the OneNote page', maxLength: 120 });
  const named = () => name.value.trim() || usual;
  name.addEventListener('change', () => { if (named() === usual) delete l.noteName; else l.noteName = named(); keeper.soon(); });
  const naming = make('div', { className: 'naming' }, make('h3', { textContent: 'Name of the OneNote page' }),
    make('div', { className: 'pair' }, name, make('button', { type: 'button', className: 'plain', textContent: 'Copy', 'aria-label': 'Copy the name', tap: async () => {
      try { await navigator.clipboard.writeText(named()); toast('The name is copied. Paste it in the title box in OneNote.', 4000); } catch { toast('The name could not be copied.'); }
    } })),
    make('p', { className: 'tip', textContent: 'If the title box in OneNote is empty, paste the name there before you tap Send.' }));
  let ready = null, run = 0, copied = null;
  const reset = () => { run++; ready = null; go.disabled = false; go.textContent = 'Prepare pages'; draw(); };
  const about = () => ({
    all: `${upTo === 1 ? 'Page 1' : `Pages 1 to ${upTo} in order`}, together on one new OneNote page.${before() ? ' You shared this lesson before, so delete the older OneNote page afterwards.' : ''}`,
    new: `Only ${numbers(sets.new)}, not shared before.`,
    changed: `Only ${numbers(sets.changed)}, edited since you shared. The older ${sets.changed.length > 1 ? 'pictures stay' : 'picture stays'} in OneNote until you delete ${sets.changed.length > 1 ? 'them' : 'it'}.`,
  })[which];
  const draw = () => {
    const choices = [['all', upTo === total ? `Whole lesson (${total})` : `Pages so far (${upTo})`], ...(before() && sets.new.length ? [['new', `New pages (${sets.new.length})`]] : []), ...(sets.changed.length ? [['changed', `Edited pages (${sets.changed.length})`]] : [])];
    const now = surface.pages[surface.current], some = [...new Set([...sets.changed.slice(0, 8), now])].sort((a, b) => pageNumber(a) - pageNumber(b));
    body.replaceChildren(...[
      choices.length > 1 && segments(choices, which, v => { which = v; reset(); }),
      total > 1 && make('div', { className: 'upto' }, make('span', { textContent: 'Last page to share' }),
        make('button', { type: 'button', textContent: '−', 'aria-label': 'One page fewer', disabled: upTo === 1, tap: () => reach(upTo - 1) }),
        make('b', { textContent: `${upTo} of ${total}` }),
        make('button', { type: 'button', textContent: '+', 'aria-label': 'One page more', disabled: upTo === total, tap: () => reach(upTo + 1) }),
        make('button', { type: 'button', className: 'end', textContent: 'All', disabled: upTo === total, tap: () => reach(total) })),
      make('p', { textContent: about() }),
      upTo < total && make('p', { className: 'tip', textContent: `${upTo + 1 === total ? `Page ${total} is` : `Pages ${upTo + 1} to ${total} are`} left out.` }),
      !sets.new.length && !sets.changed.length && make('p', { className: 'tip', textContent: 'Nothing has changed since you last shared.' }),
      segments([['images', 'Pictures'], ['pdf', 'One PDF file']], opts.shareKind, v => { set('shareKind', v); reset(); }),
      make('p', { className: 'tip', textContent: opts.shareKind === 'pdf' ? 'The PDF arrives in OneNote as an attached file.' : 'Each time you share, OneNote makes a new page. Every picture has its page number and the time under it.' }),
      ...(canCopy() ? [
        make('h3', { textContent: 'Replace one page' }),
        make('p', { className: 'tip', textContent: 'Copy a page, paste it into your OneNote page, then delete the old picture there.' }),
        make('div', { className: 'chips from' }, ...some.map(p => make('button', { type: 'button', className: 'chip', textContent: `Copy page ${pageNumber(p)}${shareState(l, p) === 'changed' ? ' (edited)' : ''}`, tap: async () => { if (await copyPicture(p) && !$('sheet').hidden) { copied = shareState(l, p) === 'shared' ? null : p; draw(); } } }))),
        copied && make('div', { className: 'line done' }, make('span', { textContent: `Is page ${pageNumber(copied)} in OneNote now?` }), make('button', { type: 'button', className: 'plain', textContent: 'Yes, mark it as shared', tap: async () => {
          await markShared([copied]); copied = null; sort();
          if (which !== 'all' && !sets[which].length) which = 'all';
          reset();
        } })),
      ] : []),
    ].filter(Boolean));
  };
  // Named when sharing, so that the name can still change after the pages are prepared.
  const wrapUp = made => {
    const file = named().replace(/[\\/:*?"<>|]/g, '-');
    return made.map(({ blob, page }) => (page ? new File([blob], `${file} page ${String(pageNumber(page)).padStart(2, '0')}.jpg`, { type: 'image/jpeg' }) : new File([blob], `${file}.pdf`, { type: 'application/pdf' })));
  };
  go.addEventListener('click', async () => {
    if (ready) {
      const { made, pages } = ready;
      if (!await sendFiles(wrapUp(made), named())) return;
      await markShared(pages); close(); toast('Marked as shared.');
      return;
    }
    const pages = sets[which], mine = ++run;
    go.disabled = true;
    const step = i => { if (mine === run) go.textContent = `Page ${i + 1} of ${pages.length}…`; };
    try {
      const made = opts.shareKind === 'pdf' ? [{ blob: await makePdf(pages, step) }] : await pageImages(pages, step, pageLabel);
      if (mine !== run) return;
      ready = { made, pages }; go.textContent = 'Share to OneNote';
    } catch { toast('The pages could not be prepared.'); go.textContent = 'Try again'; }
    go.disabled = false;
  });
  const close = sheet('Share this lesson', [naming, body], [go]);
  reset();
}

function addPdf() {
  pickFile('application/pdf,.pdf', async file => {
    toast('Opening the PDF…', 60000);
    const s = surface; // the other lesson may be tapped meanwhile
    try { s.insertPages((s.current ?? 0) + 1, await pdfPages(file, lesson().id)); $('toast').hidden = true; } catch (e) { toast(e.message, 5000); }
  });
}

// ---------- graphs: marks, handles, linked tables ----------

/** Tables of values follow the graph they belong to. */
function relink(items, id) {
  const g = items.find(it => it.id === id);
  if (!g || g.t !== 'g') return items;
  const dots = [];
  items = items.map(it => {
    if (it.t !== 'w' || it.kind !== 'values' || it.graph !== id) return it;
    const f = g.fns[it.fn ?? 0], next = f ? { ...it, e: f.e, c: f.c, deg: g.deg, vars: g.vars } : it;
    if (next.dots) dots.push(...(extra('values')?.dotsOf(next) ?? []));
    return next;
  });
  return items.map(it => (it.id === id && (dots.length || it.dots) ? { ...it, dots } : it));
}
/** Shows a changed graph, and its tables, without adding an undo step. */
function previewGraph(g) {
  surface.preview(g);
  surface.pages = surface.pages.map(p => (p.items.some(it => it.id === g.id) ? { ...p, items: relink(p.items, g.id) } : p));
}
/** The point of a tangent, or an end of the shading, can be dragged on the page itself. */
function grabHandle(i, [x, y], reach) {
  for (const g of [...surface.pages[i].items].reverse()) {
    if (g.t !== 'g') continue;
    const s = scales(g), h = handles(g).find(q => Math.hypot(s.X(q.x) - x, s.Y(q.y) - y) < reach);
    if (!h) continue;
    const before = surface.pages, find = () => surface.pages[i]?.items.find(it => it.id === g.id);
    return {
      move: px => { const now = find(); if (now) previewGraph(dragHandle(now, h.part, s.U(px))); },
      end: () => { if (surface.pages !== before) surface.commit(surface.pages, before); surface.redraw(); },
    };
  }
  return null;
}
function marksPanel(g, save, again) {
  const chip = (name, on, fn) => make('button', { textContent: name, 'aria-pressed': !!on, press: () => { fn(); again(); } });
  const mark = (k, name) => chip(name, g.marks?.[k], () => save({ marks: { ...g.marks, [k]: !g.marks?.[k] } }));
  const usable = g.fns.map((fn, i) => i).filter(i => curve(g, i));
  const which = (now, fn) => (usable.length > 1 ? [make('div', { className: 'swatches' }, ...usable.map(i => make('button', { 'aria-label': `Function ${i + 1}`, 'aria-pressed': i === now, press: () => { fn(i); again(); } }, make('i', { '--c': shade(g.fns[i].c) }))))] : []);
  const mid = (g.x0 + g.x1) / 2, unit = (g.x1 - g.x0) / 8, area = shadedArea(g), how = g.area?.how ?? (g.area ? 'axis' : '');
  const setArea = k => save({ area: how === k ? undefined : { a: +(mid - unit).toFixed(2), b: +(mid + unit).toFixed(2), i: usable[0], ...g.area, how: k } });
  const flip = (name, on, fn) => make('button', { className: 'row switch', role: 'switch', 'aria-checked': on, press: () => { fn(); again(); } }, make('span', {}, name));
  return [
    heading('Mark on the graph'),
    make('div', { className: 'chips' }, mark('roots', 'Roots'), mark('turns', 'Turning points'), mark('yint', 'y-intercept'), g.fns.length > 1 ? mark('cross', 'Intersections') : null),
    ...(usable.length ? [
      heading('Shade'),
      make('div', { className: 'chips' }, chip('To the x-axis', how === 'axis', () => setArea('axis')), usable.length > 1 ? chip('Between curves', how === 'curve', () => setArea('curve')) : null, chip('Above', how === 'up', () => setArea('up')), chip('Below', how === 'down', () => setArea('down'))),
      ...(g.area ? which(g.area.i ?? 0, i => save({ area: { ...g.area, i } })) : []),
      ...(area !== null ? [flip('Show the area', g.area.label !== false, () => save({ area: { ...g.area, label: g.area.label === false } })), make('p', { className: 'tip', textContent: 'Drag the two points on the x-axis to change where it starts and ends.' })] : []),
      flip('Sliding tangent', !!g.tan, () => save({ tan: g.tan ? undefined : { x: +(mid + unit).toFixed(2), i: usable[0] } })),
      ...(g.tan ? [...which(g.tan.i ?? 0, i => save({ tan: { ...g.tan, i } })), flip('Show the gradient', g.tan.label !== false, () => save({ tan: { ...g.tan, label: g.tan.label === false } })), make('p', { className: 'tip', textContent: `${g.tan.label === false ? '' : `${tangentText(g)}. `}Drag the point along the curve.` })] : []),
    ] : []),
  ];
}

// ---------- worked solutions, one step at a time ----------

const hideStepsHelp = () => { surface.select(null); set('tool', 'lasso'); toast('Draw around a worked solution, then choose Hide steps. Each tap shows the next line.', 6000); };
/** Groups what is selected into written lines, top to bottom. */
function linesIn(items) {
  const boxes = items.map(it => ({ ...unionBox([it]) })).sort((a, b) => a.y0 - b.y0), tall = boxes.map(b => b.y1 - b.y0).sort((a, b) => a - b), usual = Math.max(8, tall[Math.floor(tall.length * 0.6)]);
  const out = [];
  for (const b of boxes) {
    // Flat strokes, such as minus signs and fraction bars, belong to whatever is just above or below.
    const more = b.y1 - b.y0 < usual * 0.3 ? usual * 0.6 : 0;
    let line = { x0: b.x0, x1: b.x1, y0: b.y0 - more, y1: b.y1 + more, top: b.y0, end: b.y1 };
    // It may join two parts found so far, as a fraction bar does, so go on until nothing overlaps.
    for (let k; (k = out.findIndex(o => Math.min(o.y1, line.y1) - Math.max(o.y0, line.y0) > 0.2 * Math.min(o.y1 - o.y0, line.y1 - line.y0))) >= 0;) {
      const [o] = out.splice(k, 1);
      line = Object.fromEntries(Object.keys(line).map(q => [q, q.endsWith('0') || q === 'top' ? Math.min(o[q], line[q]) : Math.max(o[q], line[q])]));
    }
    out.push(line);
  }
  return out.sort((a, b) => a.top - b.top);
}
function stepsButton(chosen) {
  const covers = chosen.filter(it => it.t === 'k');
  if (covers.length && covers.length === chosen.length) {
    if (covers.length < 2) return null;
    if (covers.every(k => k.set && k.set === covers[0].set)) {
      const open = covers.some(k => k.open);
      return make('button', { textContent: open ? 'Hide all' : 'Show all', press: () => surface.editSelection(it => [{ ...it, open: !open }]) });
    }
    return make('button', { textContent: 'Show in order', press: () => {
      const id = uid(), order = [...covers].sort((a, b) => a.y - b.y || a.x - b.x).map(k => k.id);
      surface.editSelection(it => [{ ...it, set: id, n: order.indexOf(it.id) + 1, open: false }]); toast('They now open one at a time, from the top.');
    } });
  }
  const work = chosen.filter(it => ['s', 'x', 'e'].includes(it.t));
  if (!work.length || work.length !== chosen.length || linesIn(work).length < 2) return null;
  return make('button', { textContent: 'Hide steps', press: () => hideSteps(work) });
}
function hideSteps(work) {
  const i = surface.selPage(), p = surface.pages[i], lines = linesIn(work), all = unionBox(work), id = uid(), m = 10;
  const x = Math.max(2, all.x0 - m), w = Math.max(130, Math.min(p.w - 2, all.x1 + m + 22) - x);
  const edge = lines.map((l, k) => (k ? (Math.max(l.top, lines[k - 1].end) + Math.min(l.top, lines[k - 1].end)) / 2 : l.top - m));
  const covers = lines.map((l, k) => { const y = Math.max(edge[k], l.top - m), end = Math.min(edge[k + 1] ?? Infinity, l.end + m); return { id: uid(), t: 'k', x, y, w, h: Math.max(14, end - y), set: id, n: k + 1, at: Date.now() }; });
  surface.commit(surface.withItems(i, [...p.items, ...covers]));
  surface.select(null); set('tool', 'pen'); surface.redraw();
  toast(`${lines.length} steps hidden. Tap to show the next one.`, 4500);
}

// ---------- the class page on the Mac (js/cast.js, js/class.js) ----------

const CAST_STATES = {
  off: 'Off', looking: 'Looking for the Mac…', waiting: 'Open the class page on the Mac', linking: 'Connecting…', on: 'Connected', lost: 'Reconnecting…',
  blocked: 'This network keeps the two apart. The Mac shows what to try.', noservice: 'The internet or ntfy.sh cannot be reached',
};
let cast = null, castSheet = null; // castSheet refreshes the window about it, if that is open
const castSaved = () => { try { return JSON.parse(localStorage.getItem('cast')) ?? {}; } catch { return {}; } };
async function getCast() {
  const { Cast } = await import('./cast.js');
  return cast ??= new Cast(
    () => ({ surface, lens: zoomwin.open ? zoomwin.lens : null, instruments: surface === panes[0].surface ? instruments : null, open: !!lesson() && $('library').hidden }),
    s => {
      $('present').dataset.cast = s;
      if (s === 'blocked') toast('The iPad and the Mac cannot reach each other on this network. The Mac shows what to try.', 7000);
      if (popFor === 'screen') refill();
      castSheet?.(s);
    });
}
function stopCast() {
  closePop(); cast?.stop(); cast = null; delete $('present').dataset.cast;
  localStorage.setItem('cast', JSON.stringify({ ...castSaved(), on: false }));
}
async function startCast(code) { const c = await getCast(); localStorage.setItem('cast', JSON.stringify({ code, on: true })); c.start(code); }
async function openCast() {
  closePop();
  const { readCode, showCode } = await import('./link.js'), { code } = castSaved(), where = new URL('class.html', location.href);
  const input = make('input', { type: 'text', value: code ? showCode(code) : '', placeholder: 'Code from the Mac', 'aria-label': 'Code from the Mac', autocapitalize: 'none', autocomplete: 'off', spellcheck: false, maxLength: 16 });
  const state = make('p', { className: 'castnow', role: 'status' });
  const say = s => { state.textContent = s === 'on' ? 'Connected. The Mac shows only your page.' : s && s !== 'off' ? CAST_STATES[s] : ''; };
  const main = make('button', { className: 'main', textContent: 'Connect', tap: () => {
    const c = readCode(input.value);
    if (!c) { state.textContent = 'The code has 10 letters and numbers.'; return; }
    input.blur(); startCast(c);
  } });
  const paste = make('div', {}, make('button', { type: 'button', className: 'plain', textContent: 'Connect by copy and paste', tap: byPaste }));
  async function byPaste() {
    const c = await getCast(), text = await c.link.copyOffer();
    const box = make('input', { type: 'text', placeholder: 'Paste the answer from the Mac', 'aria-label': 'Answer from the Mac' });
    box.addEventListener('input', () => { if (box.value.trim()) c.link.pasteAnswer(box.value).catch(() => { state.textContent = 'That is not the answer from the Mac.'; }); });
    paste.replaceChildren(make('p', { className: 'tip', textContent: 'Tap the same button on the Mac. Copy this, paste it on the Mac, then paste the Mac’s answer below. No outside service is used.' }),
      make('button', { type: 'button', className: 'plain', textContent: 'Copy for the Mac', tap: async e => { try { await navigator.clipboard.writeText(text); e.target.textContent = 'Copied'; } catch { toast('It could not be copied.'); } } }), box);
  }
  sheet('Show only the page on the Mac', [
    make('p', { textContent: `1. On the Mac, open ${where.host}${where.pathname}` }),
    make('p', { textContent: '2. Type the code that it shows.' }), input, state,
    make('p', { className: 'tip', textContent: 'To find each other, the iPad and the Mac leave short locked notes on ntfy.sh, a free public message service. It can see your internet address and the web address of this app, but cannot read the notes. Your lesson goes straight from the iPad to the Mac.' }),
    make('p', { className: 'tip', textContent: 'Videos do not play on the Mac page. Use presenter view for those.' }), paste,
  ], [main]);
  castSheet = s => { if (state.isConnected) say(s); else castSheet = null; };
  say(cast?.link.state);
}
{ const { code, on } = castSaved(); if (on && code) setTimeout(() => startCast(code).catch(() => {}), 1500); }
document.addEventListener('visibilitychange', () => document.hidden || cast?.link.wake());

// ---------- tools in modules of their own (PLUGINS.md) ----------

/** The second page of the + menu, for tools that share a button. */
const extraGroup = name => openPop('group', $('add'), () => [heading(name), tiles(EXTRAS.filter(q => q[3] === name).map(([k, title, pic]) => [pic, title, () => useExtra(k)])), row('Back', () => openPop('add', $('add'), PANELS.add))]);
const useExtra = (name, arg) => loadExtra(name).then(m => m.open(app, arg), () => toast('This tool could not be loaded. The first time, it needs internet.'));
function tapExtra(it, at) {
  const next = extra(it.kind)?.tap?.(it, ...at, app);
  if (!next || next === it) return;
  surface.preview(next);
  if (next.graph) previewGraph(app.find(next.graph) ?? next);
  keeper.soon();
}
const app = {
  get surface() { return surface; }, lesson, make, icon, toast, sheet, parseFormula, colours: COLOURS,
  find: id => { for (const p of surface.pages) { const it = p.items.find(q => q.id === id); if (it) return it; } return null; },
  place(items, { select = true, at } = {}) {
    const i = surface.current ?? 0, p = surface.pages[i], b = unionBox(items), w = b.x1 - b.x0, h = b.y1 - b.y0, [cx, cy] = surface.toPage(i, ...(at ?? surface.middle));
    const put = (c, size, max) => Math.max(8, Math.min(Math.max(8, max - size - 8), c - size / 2));
    const move = { dx: put(cx, w, p.w) - b.x0, dy: put(cy, h, p.h) - b.y0 };
    items = items.map(it => ({ ...transformed(it, move), id: it.id ?? uid(), at: Date.now() }));
    surface.commit(surface.withItems(i, [...p.items, ...items]));
    if (select) set('tool', 'lasso');
    surface.redraw(); surface.select(select ? { page: p.id, ids: new Set(items.map(it => it.id)) } : null);
    return items;
  },
  update(id, change) {
    const i = surface.pages.findIndex(p => p.items.some(it => it.id === id));
    if (i < 0) return;
    surface.commit(surface.withItems(i, surface.pages[i].items.map(it => (it.id === id ? { ...it, ...change } : it))));
    surface.redraw(); surface.on.select();
  },
  preview: it => surface.preview(it),
  keep(before) { if (surface.pages !== before) surface.commit(surface.pages, before); surface.redraw(); },
  textItem: (text, { x = 0, y = 0, w = 300, size = 22, c = COLOURS[0] } = {}) => ({ t: 'x', text, c, size, x, y, w, h: textHeight(text, w, size) }),
  equationItem: (src, { x = 0, y = 0, size = 30, c = COLOURS[0] } = {}) => ({ t: 'e', src, c, size, x, y, ...equationSize(src, size) }),
  graphItem: ({ x = 0, y = 0, w = 360, h = 360, fns = [], ...rest } = {}) => ({ ...placeGraph('four', [x, y], [x + w, y + h]), h, ...rest, fns: fns.map((f, k) => (typeof f === 'string' ? { e: f, c: COLOURS[(k + 1) % COLOURS.length] } : f)) }),
  coverItem: ({ x = 0, y = 0, w = 120, h = 40, ...rest } = {}) => ({ t: 'k', x, y, w, h, ...rest }),
  panel: floatPanel,
  /** Adds or changes a table of values, and links it to a graph. */
  saveTable({ dots, ...v }, { it, graph, draw }) {
    const V = extra('values'), fn = it?.fn ?? 0, c = graph?.fns[fn]?.c ?? COLOURS[1];
    const next = { ...it, t: 'w', kind: 'values', c, deg: graph?.deg, vars: graph?.vars, ...v, dots: dots || draw, seen: v.hide ? it?.seen ?? [] : undefined };
    if (!it) {
      const size = V.sizeFor(next), gid = graph?.id ?? (draw ? uid() : undefined), id = uid();
      const table = { ...next, ...size, x: 0, y: 0, id, graph: gid };
      if (graph) { // under the graph if there is room, otherwise wherever is free
        const i = surface.pages.findIndex(p => p.items.some(q => q.id === gid)), p = surface.pages[i];
        const x = Math.max(8, Math.min(p.w - size.w - 8, graph.x + (graph.w - size.w) / 2)), below = graph.y + graph.h + 14, y = below + size.h < p.h - 8 ? below : Math.max(8, graph.y - size.h - 24);
        const f = graph.fns.length ? graph.fns : [{ e: v.e, c }];
        surface.commit(surface.withItems(i, relink([...p.items.map(q => (q.id === gid ? { ...q, fns: f.map((k, n) => (n === fn ? { ...k, e: v.e } : k)) } : q)), { ...table, x, y, at: Date.now() }], gid)));
        set('tool', 'lasso'); surface.redraw(); surface.reveal(i, { y, h: size.h }); surface.select({ page: p.id, ids: new Set([id]) });
        return;
      }
      if (!draw) { app.place([table]); return; }
      const ys = V.dotsOf({ ...table, hide: false }).map(q => q.y), lo = Math.min(0, ...ys), hi = Math.max(0, ...ys), step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find(q => (hi - lo) / q <= 12) ?? (hi - lo) / 10;
      const g = { ...app.graphItem({ w: 380, h: 380, fns: [v.e], x0: Math.min(0, v.from) - v.step, x1: Math.max(0, v.to) + v.step, xs: v.step, y0: Math.floor(lo / step) * step - step, y1: Math.ceil(hi / step) * step + step, ys: step, even: false }), id: gid, x: (size.w - 380) / 2, y: size.h + 12 };
      app.place(relink([table, g], gid));
      return;
    }
    const i = surface.pages.findIndex(p => p.items.some(q => q.id === it.id));
    if (i < 0) return;
    const wide = V.sizeFor(next), was = V.sizeFor(it), k = it.h / was.h, size = { w: wide.w * k, h: wide.h * k };
    let items = surface.pages[i].items.map(q => (q.id === it.id ? { ...next, ...size } : q));
    if (it.graph) items = relink(items.map(q => (q.id === it.graph ? { ...q, fns: q.fns.length ? q.fns.map((f, n) => (n === fn ? { ...f, e: v.e } : f)) : [{ e: v.e, c }] } : q)), it.graph);
    surface.commit(surface.withItems(i, items)); surface.redraw(); surface.on.select();
  },
};
const floats = new Map();
/** A window that stays open while you write. It is dragged by its title. */
function floatPanel(title, body, { id, w = 300 } = {}) {
  if (floats.has(id)) return floats.get(id);
  const head = make('header', {}, make('b', { textContent: title }), make('button', { textContent: '×', 'aria-label': `Close ${title}`, tap: () => out.close() }));
  const inner = make('div', { className: 'inside' }, ...[].concat(body)), el = make('div', { className: 'float tool-panel', role: 'dialog', 'aria-label': title, style: `width:${w}px` }, head, inner);
  // A hand resting while writing must not press anything here.
  for (const n of ['pointerdown', 'click']) el.addEventListener(n, e => { if (e.pointerType === 'touch' && surface.resting(e)) { e.preventDefault(); e.stopPropagation(); } }, true);
  document.body.append(el);
  const to = (x, y) => { el.style.left = Math.max(8, Math.min(innerWidth - el.offsetWidth - 8, x)) + 'px'; el.style.top = Math.max($('bar').offsetHeight + 8, Math.min(innerHeight - 60, y)) + 'px'; };
  to(innerWidth - w - 24, surface.inset + 20);
  let from = null;
  head.addEventListener('pointerdown', e => {
    if (e.target.closest('button') || (e.pointerType === 'touch' && surface.resting(e))) return;
    e.preventDefault(); head.setPointerCapture?.(e.pointerId); from = { id: e.pointerId, dx: e.clientX - el.offsetLeft, dy: e.clientY - el.offsetTop };
  });
  head.addEventListener('pointermove', e => { if (from?.id === e.pointerId) to(e.clientX - from.dx, e.clientY - from.dy); });
  for (const n of ['pointerup', 'pointercancel']) head.addEventListener(n, () => { from = null; });
  const resized = () => to(el.offsetLeft, el.offsetTop);
  addEventListener('resize', resized);
  const out = { el, body: inner, close: () => { el.remove(); floats.delete(id); removeEventListener('resize', resized); out.closed?.(); } };
  if (id) floats.set(id, out);
  return out;
}

// ---------- bookmarks, copy and paste ----------

function nameMark(i) {
  const id = surface.pages[i].id, input = make('input', { value: '', placeholder: `Page ${i + 1}`, autocomplete: 'off', 'aria-label': 'Name' });
  const save = () => {
    const k = surface.pages.findIndex(p => p.id === id);
    if (k >= 0) surface.updatePage(k, { mark: input.value.trim() || `Page ${k + 1}` });
    close();
  };
  input.addEventListener('keydown', e => e.key === 'Enter' && save());
  const close = sheet('Bookmark this page', [make('label', { className: 'line' }, 'Name', input)], [make('button', { className: 'main', textContent: 'Save', tap: save })]);
  input.focus();
}
const copyItems = items => clip.set({ items }).catch(() => {});
/** Puts what was copied in the middle of what is showing, or at a point on a page. */
async function paste(i = surface.current ?? 0, at) {
  if (!clip.now || !lesson()) return;
  if (clip.now.pages) { overview.show(); await overview.paste(); return; }
  let items;
  try { items = await clip.items(lesson().id); } catch { toast('That could not be pasted.'); return; }
  const p = surface.pages[i];
  if (!p || !items.length) { toast('That is no longer on this device.'); return; }
  const b = unionBox(items), w = b.x1 - b.x0, h = b.y1 - b.y0;
  const [cx, cy] = at ?? surface.toPage(i, ...surface.middle);
  const put = (c, size, max) => Math.max(8, Math.min(Math.max(8, max - size - 8), c - size / 2));
  items = items.map(it => transformed(it, { dx: put(cx, w, p.w) - b.x0, dy: put(cy, h, p.h) - b.y0 }));
  surface.commit(surface.withItems(i, [...p.items, ...items]));
  set('tool', 'lasso'); surface.redraw(); surface.select({ page: p.id, ids: new Set(items.map(it => it.id)) });
}
/** The lasso tapped an empty spot: offer to paste there. */
function offerPaste(i, at) {
  if (!clip.now?.items) return;
  const box = $('ring'), [x, y] = at;
  box.replaceChildren(make('button', { textContent: 'Paste', press: () => { hideRing(); paste(i, at); } }));
  box.hidden = false;
  placeBeside(box, surface.screenBox(i, { x0: x, y0: y, x1: x, y1: y }));
  clearTimeout(ringTimer); ringTimer = setTimeout(hideRing, 5000);
}

// ---------- stamps ----------

async function saveStamp(items) {
  const b = unionBox(items);
  await putStamp({ id: uid(), items: items.map(it => transformed(it, { dx: -b.x0, dy: -b.y0 })), w: b.x1 - b.x0, h: b.y1 - b.y0 });
  toast('Saved. Find it under + and Stamps.');
}
async function openStamps() {
  const list = await stamps();
  const use = s => {
    close();
    const i = surface.current ?? 0, [cx, cy] = surface.toPage(i, ...surface.middle);
    const items = s.items.map(it => ({ ...transformed(it, { dx: cx - s.w / 2, dy: cy - s.h / 2 }), id: uid(), at: Date.now() }));
    surface.commit(surface.withItems(i, [...surface.pages[i].items, ...items]));
    set('tool', 'lasso'); surface.redraw(); surface.select({ page: surface.pages[i].id, ids: new Set(items.map(it => it.id)) });
  };
  const picture = s => {
    const c = make('canvas', { width: 240, height: 180 }), g = c.getContext('2d'), k = Math.min(220 / s.w, 160 / s.h, 3);
    g.translate(120 - s.w * k / 2, 90 - s.h * k / 2); g.scale(k, k);
    s.items.forEach(it => drawItem(g, it));
    return c;
  };
  const close = sheet('Stamps', [list.length
    ? make('div', { className: 'stamps' }, ...list.map(s => make('div', {}, make('button', { 'aria-label': 'Use this stamp', tap: () => use(s) }, picture(s)), make('button', { className: 'danger', textContent: 'Remove', tap: async () => { await dropStamp(s.id); openStamps(); } }))))
    : make('p', { textContent: 'Circle something with the lasso, such as a set of axes, then choose Save as stamp. It will be here in every lesson.' })]);
}

// ---------- selection strip, page gaps ----------

function drawStrip() {
  drawBar();
  const strip = $('strip'), chosen = surface.selected();
  strip.hidden = !chosen.length || surface.act?.kind === 'move';
  if (strip.hidden) return;
  const one = chosen.length === 1 ? chosen[0] : null, graph = one?.t === 'g' ? one : null;
  const ink = opts.tool === 'lasso' && chosen.some(it => it.t === 's' && it.tool === 'pen') && chosen.every(it => it.t === 's');
  strip.replaceChildren(...[
    graph && make('button', { textContent: graph.line || graph.chart ? 'Edit' : 'Edit and plot', press: () => openGraphPanel(graph.id) }),
    graph && !graph.line && !graph.chart && make('button', { textContent: 'Table', tap: () => useExtra('values', graph) }),
    one?.t === 'w' && make('button', { textContent: 'Edit', tap: () => loadExtra(one.kind).then(m => m.edit?.(one, app)) }),
    ...(one?.t === 'w' ? (extra(one.kind)?.actions?.(one, app) ?? []).map(([name, run]) => make('button', { textContent: name, tap: run })) : []),
    stepsButton(chosen),
    one?.t === 'x' && make('button', { textContent: 'Edit', tap: () => media.text(one) }),
    ink && make('button', { textContent: 'Make graph', press: () => readSelection('graph') }),
    ink && make('button', { textContent: 'Make equation', press: () => readSelection('equation') }),
    ink && chosen.length > 3 && make('button', { textContent: 'Check working', tap: () => useExtra('check', chosen) }),
    one?.t === 'e' && make('button', { textContent: 'Edit', press: () => equationPanel(one) }),
    one?.t === 'v' && make('button', { textContent: 'Play', tap: () => media.play(one) }),
    make('button', { textContent: 'Copy', press: () => { copyItems(chosen); toast('Copied. Paste it from + in any lesson, or tap an empty spot with the lasso.', 4000); } }),
    make('button', { textContent: 'Duplicate', press: () => surface.duplicateSelection() }),
    !chosen.some(it => it.file) && make('button', { textContent: 'Save as stamp', press: () => saveStamp(chosen) }),
    make('button', { textContent: 'Delete', className: 'danger', press: () => { closePop(); surface.deleteSelection(); } }),
  ].filter(Boolean));
  placeFloats();
}

/** Writing was circled with the pen: offer to use it, without getting in the way if the circle was meant as a circle. */
let ringTimer;
function offerRing(r) {
  prepare();
  const i = surface.pages.findIndex(p => p.id === r.page), box = $('ring');
  const use = then => () => {
    hideRing(); closePop();
    const was = opts.tool;
    set('tool', 'lasso'); surface.useRing(r); toolBefore = was;
    if (then) readSelection(then);
  };
  box.replaceChildren(
    make('button', { textContent: 'Make graph', press: use('graph') }), make('button', { textContent: 'Make equation', press: use('equation') }),
    make('button', { textContent: 'Select', press: use() }));
  box.hidden = false;
  placeBeside(box, surface.screenBox(i, unionBox(surface.pages[i].items.filter(it => it.id === r.ring))));
  clearTimeout(ringTimer); ringTimer = setTimeout(hideRing, 6000);
}
function hideRing() { $('ring').hidden = true; }
for (const id of ['stage', 'side', 'zoomwin', 'bar', 'pens']) $(id).addEventListener('pointerdown', hideRing, true);
/** Above a box on the screen, or below it if there is no room. */
function placeBeside(el, b) {
  const a = clear(), min = a.y0 + 8, above = b.y0 - el.offsetHeight - 10;
  el.style.left = Math.max(a.x0 + 8, Math.min(a.x1 - el.offsetWidth - 8, (b.x0 + b.x1 - el.offsetWidth) / 2)) + 'px';
  el.style.top = Math.max(min, Math.min(a.y1 - el.offsetHeight - 8, above > min ? above : b.y1 + 16)) + 'px';
}

function placeFloats() {
  $('page').textContent = `Page ${(surface.current ?? 0) + 1} / ${surface.pages.length} ▾`;
  zoomwin?.draw();
  $('zoomfit').textContent = `${Math.round(surface.zoom * 100)}%`;
  if (surface.sel && !$('strip').hidden) {
    placeBeside($('strip'), surface.selScreenBox());
  }
  // One "add page" button in the space under each page.
  const box = $('gaps');
  while (box.children.length < surface.pages.length) {
    const i = box.children.length;
    box.append(make('button', { textContent: '+ Add page', press: () => { closePop(); surface.insertPage(i + 1, blankPaper(surface.pages[i])); } }));
  }
  while (box.children.length > surface.pages.length) box.lastChild.remove();
  const { s, x, y } = surface.view, a = panes.length ? clear() : null;
  surface.pages.forEach((p, i) => {
    const el = box.children[i], cy = y + (surface.tops[i] + p.h + 22) * s;
    const show = s > 0.6 && cy > (panes[1]?.open ? a.y0 + 15 : 60) && cy < (panes[1]?.open || zoomwin?.open ? a.y1 - 15 : innerHeight + 30);
    el.hidden = !show;
    if (show) el.style.transform = `translate(${x + surface.docW * s / 2}px, ${cy}px) translate(-50%, -50%)`;
  });
}

// ---------- Pencil readings ----------

let samples = 0, events = 0, frames = 0, lag = 0, last = null, running = false;
/** For finding out why ink and Pencil disagree: every measure of where the page and the Pencil are. */
function where() {
  const r = $('stage').getBoundingClientRect(), v = window.visualViewport, n = q => q.map(x => Math.round(x)).join(' '), c = last?.getCoalescedEvents?.().at(-1);
  return [`Page      ${n([r.left, r.top, r.width, r.height])}, canvas ${n([surface.W, surface.H, surface.base.width, surface.base.height])}`,
    `Window    ${n([innerWidth, innerHeight, scrollX, scrollY])}, view ${n([v.offsetLeft, v.offsetTop, v.width, v.height])} x${v.scale.toFixed(2)}`,
    `Position  ${last ? `${n([last.clientX, last.clientY])}, page ${n([last.pageX, last.pageY])}, screen ${n([last.screenX, last.screenY])}, last ${c ? n([c.clientX, c.clientY]) : '–'}` : '–'}`,
    `View      ${n([surface.view.x, surface.view.y])} x${surface.view.s.toFixed(2)}`].join('\n');
}
function countSample(e, n) { samples += n; events++; lag += performance.now() - e.timeStamp; last = e; }
function showStats() {
  $('stats').hidden = !opts.stats;
  if (!opts.stats || running) return;
  running = true;
  let t = performance.now();
  samples = events = frames = lag = 0;
  const tick = now => {
    if (!opts.stats) { running = false; return; }
    frames++;
    if (now - t >= 500) {
      const k = 1000 / (now - t);
      const wait = events ? (lag / events).toFixed(1) + ' ms' : '–';
      const ahead = last?.getPredictedEvents ? last.getPredictedEvents().length : 'no';
      $('stats').textContent = `Screen    ${Math.round(frames * k)} per second\nPencil    ${Math.round(samples * k)} points per second\nWait      ${wait}\nPressure  ${last ? last.pressure.toFixed(2) : '–'}\nAhead     ${ahead}\nTouch     ${surface.touchNote ?? '–'}\nRepeats   ${surface.repeats ?? 0}, moved ${surface.moved ?? 0}\n${where()}`;
      t = now; samples = events = frames = lag = 0;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// ---------- keyboard ----------

addEventListener('keydown', e => {
  if (e.target.matches?.('input')) return;
  const k = e.key.toLowerCase();
  if ((e.metaKey || e.ctrlKey) && k === 'z') { e.preventDefault(); e.shiftKey ? surface.redo() : surface.undo(); }
  else if ((e.metaKey || e.ctrlKey) && (k === 'c' || k === 'x') && surface.sel) { copyItems(surface.selected()); if (k === 'x') surface.deleteSelection(); }
  else if ((e.metaKey || e.ctrlKey) && k === 'v') paste();
  else if ((k === 'backspace' || k === 'delete') && surface.sel) surface.deleteSelection();
  else if (k === 'escape') { closePop(); surface.select(null); }
});

// ---------- start ----------

drawFavs(); setDark(); showStats();
for (const id of ['bar', 'pens']) new ResizeObserver(measureBar).observe($(id));
navigator.storage?.persist?.();
try {
  // Pages from the first test version become a lesson of their own.
  const old = await takeOldPages();
  if (old) {
    if (old.some(p => p.items.length)) await keeper.create(newLesson({ title: 'First test' }), old);
    await forgetOldPages();
  }
  const last = (await allLessons()).find(l => l.id === localStorage.getItem('lesson') && !l.deleted);
  await clip.load();
  purge();
  if (last) await library.open(last); else await library.show();
} catch { toast('The saved lessons could not be opened.', 8000); }
if (location.hash === '#debug') {
  Object.assign(window, { opts, library, media, instruments, dock, panes, zoomwin, app });
  for (const [k, get] of [['surface', () => surface], ['keeper', () => keeper]]) Object.defineProperty(window, k, { get });
}
if ('serviceWorker' in navigator) {
  const had = navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', async () => {
    if (!had) return;
    // Nothing written since opening: start the new version at once.
    if (surface.lastPen < 0) { await saveAll(); location.reload(); }
    else toast('A new version is ready. It opens the next time you close and reopen the app.', 7000);
  });
}
setTimeout(() => keepOffline(() => surface.idle && !document.hidden).catch(() => {}), 8000);
