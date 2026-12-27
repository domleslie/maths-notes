// A table of values: x along the top, y underneath, worked out from a function and linked to its graph.
import { parseFormula } from './formula.js';
import { show } from './analyse.js';
import { ticks } from './graph.js';

// { t:'w', kind:'values', e, c, deg?, vars?, from, to, step, graph?: id of its graph, hide?, seen?: [columns shown while hiding] }
const MOST = 13;
const xs = it => [...ticks(it.from, it.to, it.step)].slice(0, MOST);
const cache = new Map();
function fn(it) {
  const k = JSON.stringify([it.e, it.deg, it.vars]);
  if (!cache.has(k)) { let p = null; try { p = parseFormula(it.e, !!it.deg, it.vars ?? {}); } catch { /* shown as – */ } cache.set(k, p?.f ?? null); if (cache.size > 60) cache.delete(cache.keys().next().value); }
  return cache.get(k);
}
const label = e => (/^\s*(y|f\s*\(\s*x\s*\))\s*=/i.test(e) ? e : `y = ${e}`).replace(/\^2/g, '²').replace(/\^3/g, '³').replace(/-/g, '−').replace(/\*/g, '×');
export const sizeFor = it => ({ w: Math.min(700, 64 + xs(it).length * 58), h: 112 });
/** The points of the table, for its graph. */
export const dotsOf = it => { const f = fn(it); return f ? xs(it).map((x, i) => ({ x, y: f(x), c: it.c, i })).filter(p => Number.isFinite(p.y) && (!it.hide || it.seen?.includes(p.i))).map(({ i, ...p }) => p) : []; };

function grid(it) {
  const top = it.h * 0.25, n = xs(it).length, first = Math.min(it.w * 0.2, it.h * 0.55), col = (it.w - first) / Math.max(1, n), row = (it.h - top) / 2;
  return { top, n, first, col, row };
}
export function draw(c, it) {
  const { top, n, first, col, row } = grid(it), f = fn(it), list = xs(it), size = Math.min(row * 0.55, 30);
  c.fillStyle = '#fff'; c.fillRect(it.x, it.y + top, it.w, it.h - top);
  c.fillStyle = '#eaf3f1'; c.fillRect(it.x, it.y + top, first, it.h - top);
  c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = it.c;
  c.font = `${top * 0.72}px Georgia, serif`; c.fillText(label(it.e), it.x + 2, it.y + top * 0.42, it.w - 4);
  c.textAlign = 'center';
  const put = (s, x, y, w, italic) => { c.font = `${italic ? 'italic ' : ''}${size}px ${italic ? 'Georgia, serif' : '-apple-system, system-ui, sans-serif'}`; c.fillText(s, x, y, w - 6); };
  c.fillStyle = '#1f2a37';
  put('x', it.x + first / 2, it.y + top + row / 2, first, true); put('y', it.x + first / 2, it.y + top + row * 1.5, first, true);
  list.forEach((x, i) => {
    const mid = it.x + first + col * (i + 0.5);
    c.fillStyle = '#1f2a37'; put(show(x) + (it.deg ? '°' : ''), mid, it.y + top + row / 2, col);
    if (it.hide && !it.seen?.includes(i)) { c.fillStyle = '#f6e3a8'; c.fillRect(mid - col / 2, it.y + top + row, col, row); c.fillStyle = '#8a6d1d'; put('?', mid, it.y + top + row * 1.5, col); }
    else { c.fillStyle = '#1f2a37'; put(f ? show(f(x)) : '–', mid, it.y + top + row * 1.5, col); }
  });
  c.strokeStyle = '#5b6876'; c.lineWidth = 1.2; c.beginPath();
  c.rect(it.x, it.y + top, it.w, it.h - top); c.moveTo(it.x, it.y + top + row); c.lineTo(it.x + it.w, it.y + top + row);
  for (let i = 0; i < n; i++) { const x = it.x + first + col * i; c.moveTo(x, it.y + top); c.lineTo(x, it.y + it.h); }
  c.stroke();
}
const column = (it, x, y) => { const { top, first, col, row, n } = grid(it), i = Math.floor((x - it.x - first) / col); return y > it.y + top + row && i >= 0 && i < n ? i : -1; };
export const hit = (it, x, y) => it.hide && column(it, x, y) >= 0;
export function tap(it, x, y) {
  const i = column(it, x, y), seen = it.seen ?? [];
  return { ...it, seen: seen.includes(i) ? seen.filter(k => k !== i) : [...seen, i] };
}

/** Choose the function, the x values and what shows. `it` is a table to change; `graph` is the graph to take the function from. */
function form(app, it, graph) {
  const { make } = app, start = it ?? { e: graph?.fns[0]?.e ?? 'x^2 - 2x - 3', from: -3, to: 3, step: 1, ...(graph && { from: Math.max(graph.x0, graph.deg ? -360 : -4), to: Math.min(graph.x1, graph.deg ? 360 : 4), step: graph.deg ? 90 : graph.xs > 2 ? graph.xs : 1 }) };
  const field = (value, name, wide) => make('input', { type: 'text', value: String(value), autocapitalize: 'off', autocomplete: 'off', spellcheck: false, 'aria-label': name, ...(wide && { style: 'width:100%' }) });
  const e = field(start.e, 'Function', true), from = field(start.from, 'x from'), to = field(start.to, 'x to'), step = field(start.step, 'Steps of');
  const err = make('p', { className: 'err', hidden: true }), switches = {};
  const flip = (k, name, on) => (switches[k] = make('button', { type: 'button', className: 'chip', textContent: name, 'aria-pressed': on, tap: ev => ev.currentTarget.setAttribute('aria-pressed', switches[k].getAttribute('aria-pressed') !== 'true') }));
  const on = k => switches[k]?.getAttribute('aria-pressed') === 'true';
  const linked = it?.graph ? app.find(it.graph) : graph;
  const num = el => parseFloat(el.value.replace(/[−–]/g, '-').replace(',', '.'));
  const go = make('button', { className: 'main', textContent: it ? 'Save' : 'Add table', tap: () => {
    const v = { e: e.value.trim(), from: num(from), to: num(to), step: num(step) };
    let bad = '';
    try { if (!parseFormula(v.e, !!linked?.deg).f) bad = 'Use a function of x, not a line such as x = 3.'; } catch (x) { bad = x.message; }
    if (!bad && !(v.to > v.from)) bad = 'x must go from a smaller to a larger number.';
    if (!bad && !(v.step > 0)) bad = 'Choose a step larger than 0.';
    if (!bad && (v.to - v.from) / v.step > MOST - 1 + 1e-9) bad = `That is more than ${MOST} columns. Choose a larger step.`;
    if (bad) { err.textContent = bad; err.hidden = false; return; }
    close();
    app.saveTable({ ...v, hide: on('hide'), dots: on('dots') }, { it, graph: linked, draw: on('graph') });
  } });
  const close = app.sheet(it ? 'Table of values' : 'New table of values', [
    make('label', { className: 'line' }, 'y =', e),
    make('div', { className: 'line' }, 'x', make('div', { className: 'steps' }, 'from', from, 'to', to, 'in steps of', step)), err,
    make('div', { className: 'chips' }, flip('hide', 'Hide the y values', !!it?.hide), linked ? flip('dots', 'Show the points on the graph', it ? !!it.dots : true) : flip('graph', 'Draw its graph too', !it)),
    make('p', { className: 'tip', textContent: 'Hidden y values show one at a time when you tap them.' }),
  ], [go]);
}
export const css = `.steps { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; } .steps input { width: 62px !important; }
.chips .chip[aria-pressed=true] { background: var(--tint); color: var(--accent); box-shadow: inset 0 0 0 1.5px var(--accent); }`;
export const open = (app, graph) => form(app, null, graph);
export const edit = (it, app) => form(app, it);
