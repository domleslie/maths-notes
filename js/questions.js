// Random questions on a topic, with the answers hidden until they are wanted.
import { newPage } from './canvas.js';
import { uid } from './geometry.js';
import { drawEquation, equationSize } from './equation.js';
import { GRADES, TOPICS, questions, topicName } from './questions-bank.js';

export const css = `
.panel:has(.qs) { width: min(940px, 100%); }
.qs { display: grid; grid-template-columns: 230px 1fr; gap: 4px 18px; }
.qs .seg { margin: 0 0 6px; }
.qs .seg button { min-height: 44px; padding: 0 4px; }
.qs .grades { grid-column: 1 / -1; }
.qs .topics { height: min(56vh, 560px); overflow: auto; touch-action: pan-y; }
.qs h3 { margin: 10px 10px 2px; font-size: 13px; font-weight: 600; color: var(--quiet); }
.qs .topics button { display: block; width: 100%; min-height: 44px; padding: 4px 10px; text-align: left; }
.qs .topics button[aria-pressed=true] { background: var(--tint); color: var(--accent); }
.qs .opts { display: grid; grid-template-columns: 5fr 4fr; gap: 0 10px; }
.qs .out { height: calc(min(56vh, 560px) - 50px); overflow: auto; touch-action: pan-y; }
.qs .q { display: grid; grid-template-columns: 26px 1fr 44px; align-items: start; padding: 9px 0; border-top: 1px solid var(--line); }
.qs .q:first-child { border-top: 0; }
.qs .q b { color: var(--quiet); font-weight: 600; }
.qs .q p { margin: 0 0 4px; font-size: 17px; white-space: pre-line; }
.qs canvas { display: block; max-width: 100%; margin: 4px 0; }
.qs .again { height: 44px; margin-top: -9px; display: grid; place-items: center; color: var(--quiet); }
.qs .again svg { width: 22px; height: 22px; }
.qs .show { min-height: 44px; padding: 0 12px; margin-left: -12px; color: var(--accent); font-weight: 600; }
.qs .ans { padding: 6px 12px; border-radius: 9px; background: var(--soft); }
.qs .space { grid-column: 1 / -1; display: flex; align-items: center; gap: 12px; margin-top: 8px; color: var(--quiet); }
.qs .space .seg { flex: 1; max-width: 380px; margin: 0; }
@media (max-width: 700px) { .qs { grid-template-columns: 1fr; } .qs .topics { height: 26vh; } .qs .out { height: 40vh; } }
`;

const SAVED = 'extra-questions', LEVELS = ['Easier', 'Medium', 'Harder'], COUNTS = [1, 3, 5, 10], SPACE = [['A little', 36], ['Medium', 130], ['Lots', 270]];
const INK = '#1f2a37', SIDE = 48, TEXT = 21, EQ = 27;

export function open(app) {
  const { make } = app, read = () => { try { return JSON.parse(localStorage.getItem(SAVED)) ?? {}; } catch { return {}; } };
  const now = { grade: '10', topic: '', level: 0, n: 3, space: 1, ...read() };
  if (!TOPICS[now.grade]) now.grade = '10';
  const first = g => TOPICS[g][0][1][0][0], has = () => TOPICS[now.grade].some(([, ts]) => ts.some(t => t[0] === now.topic));
  if (!has()) now.topic = first(now.grade);
  let set = [], shown = new Set();

  const seg = (names, on, choose, label) => {
    const box = make('div', { className: 'seg', role: 'group', 'aria-label': label });
    const draw = () => box.replaceChildren(...names.map((n, i) => make('button', { textContent: n, 'aria-pressed': i === on(), tap: () => { choose(i); draw(); } })));
    draw(); return box;
  };
  const topics = make('div', { className: 'topics' }), out = make('div', { className: 'out' });
  const fresh = () => { set = questions(now.topic, now.level, COUNTS.includes(now.n) ? now.n : 3, set); shown = new Set(); localStorage.setItem(SAVED, JSON.stringify(now)); drawSet(); out.scrollTop = 0; };
  const drawTopics = () => topics.replaceChildren(...TOPICS[now.grade].flatMap(([branch, ts]) => [make('h3', { textContent: branch }), ...ts.map(([id, name]) =>
    make('button', { textContent: name, 'aria-pressed': id === now.topic, tap: () => { now.topic = id; for (const b of topics.querySelectorAll('button')) b.setAttribute('aria-pressed', b.textContent === name); fresh(); } }))]));

  const colour = () => getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || INK;
  const picture = src => {
    const { w, h } = equationSize(src, 25), k = Math.min(3, devicePixelRatio || 1), c = make('canvas', { width: Math.ceil(w * k), height: Math.ceil(h * k), role: 'img', 'aria-label': src });
    c.style.width = `${w}px`; const g = c.getContext('2d'); g.scale(k, k); drawEquation(g, { src, c: colour(), size: 25, x: 0, y: 0 });
    return c;
  };
  const line = a => (typeof a === 'string' ? picture(a) : make('p', { textContent: a.text }));
  function drawSet() {
    out.replaceChildren(...set.map((q, i) => make('div', { className: 'q' }, make('b', { textContent: `${i + 1}.` }),
      make('div', {}, make('p', { textContent: q.ask }), ...(q.eq ?? []).map(picture), shown.has(q)
        ? make('div', { className: 'ans' }, ...q.ans.map(line))
        : make('button', { className: 'show', textContent: 'Show answer', tap: () => { shown.add(q); drawSet(); } })),
      make('button', { className: 'again', 'aria-label': `Another question ${i + 1}`, innerHTML: app.icon('redo'), tap: () => { [set[i]] = questions(now.topic, now.level, 1, set); drawSet(); } }))));
  }

  const body = make('div', { className: 'qs' },
    make('div', { className: 'grades' }, seg(GRADES.map(g => g[1]), () => GRADES.findIndex(g => g[0] === now.grade), i => { now.grade = GRADES[i][0]; now.topic = first(now.grade); drawTopics(); topics.scrollTop = 0; fresh(); }, 'Grade')),
    topics,
    make('div', {}, make('div', { className: 'opts' },
      seg(LEVELS, () => now.level, i => { now.level = i; fresh(); }, 'Level'),
      seg(COUNTS.map(String), () => COUNTS.indexOf(now.n), i => { now.n = COUNTS[i]; fresh(); }, 'How many questions')), out),
    make('div', { className: 'space' }, 'Space for working', seg(SPACE.map(s => s[0]), () => now.space, i => { now.space = i; localStorage.setItem(SAVED, JSON.stringify(now)); }, 'Space for working')));
  drawTopics(); fresh();
  const close = app.sheet('Questions', [body], [
    make('button', { className: 'plain', textContent: 'New questions', tap: fresh }),
    make('button', { className: 'main', textContent: 'Add to page', tap: () => { close(); put(app, set, SPACE[now.space][1]); } }),
  ]);
  topics.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' });
}

// ---------- on the page ----------

let pen;
/** Breaks lines at ordinary spaces only, so that "R12 000" and "8 cm" stay together. */
function broken(text, w, size) {
  pen ??= document.createElement('canvas').getContext('2d');
  pen.font = `${size}px -apple-system, system-ui, sans-serif`;
  return text.split('\n').map(para => {
    const rows = [''];
    for (const word of para.split(' ')) { const next = rows.at(-1) ? `${rows.at(-1)} ${word}` : word; if (rows.at(-1) && pen.measureText(next).width > w - 2) rows.push(word); else rows[rows.length - 1] = next; }
    return rows.join('\n');
  }).join('\n');
}

/** One question from the top left corner (0, 0): its items and its height. */
function block(app, q, n, space, w) {
  const items = []; let y = 0;
  const text = (s, x, size, room) => { const t = app.textItem(broken(s, room, size), { x, y, w: room, size, c: INK }); items.push(t); y += t.h; return t; };
  const equation = (src, x, room) => { const one = equationSize(src, EQ), e = app.equationItem(src, { x, y, size: EQ * Math.min(1, room / one.w), c: INK }); items.push(e); y += e.h; return e; };
  text(`${n ? `${n}.${'\u00a0'.repeat(2)}` : ''}${q.ask}`, 0, TEXT, w);
  for (const e of q.eq ?? []) { y += 7; equation(e, n ? 28 : 0, w - 28); }
  y += space;
  const top = y; let wide = 250;
  y += 9;
  for (const a of q.ans) {
    if (typeof a === 'string') wide = Math.max(wide, equation(a, 12, w - 60).w);
    else { const t = text(a.text, 12, 20, w - 60); pen.font = '20px -apple-system, system-ui, sans-serif'; wide = Math.max(wide, ...t.text.split('\n').map(r => pen.measureText(r).width)); }
    y += 5;
  }
  y += 5;
  items.push(app.coverItem({ x: 0, y: top, w: Math.min(w, wide + 52), h: y - top })); // the tab of an open cover needs room on the right
  return { items, h: y };
}

/** One question goes where the person is looking. More go on the page in view if it is empty, or on new pages after it. */
function put(app, set, space) {
  const s = app.surface, i = s.current ?? 0, page = s.pages[i], w = Math.min(page.w, 794) - 2 * SIDE;
  if (set.length === 1) { app.place(block(app, set[0], 0, space, Math.min(w, 560)).items); return; }
  const blocks = set.map((q, k) => block(app, q, k + 1, space, w)), use = !page.items.length && !page.pdf;
  const pages = [], at = Date.now(), make = () => { const p = { ...(use && !pages.length ? page : newPage(page.pdf ? 'blank' : page.paper)), items: [] }; pages.push(p); return p; };
  let p = make(), y = SIDE;
  for (const b of blocks) {
    if (y > SIDE && y + b.h > p.h - 30) { p = make(); y = SIDE; }
    for (const it of b.items) p.items.push({ ...it, id: uid(), at, x: it.x + SIDE, y: it.y + y });
    y += b.h + 34;
  }
  const all = [...s.pages]; all.splice(use ? i : i + 1, use ? 1 : 0, ...pages);
  s.select(null); s.commit(all); s.goTo(use ? i : i + 1);
  app.toast(`${set.length} questions added${pages.length > 1 ? ` on ${pages.length} pages` : ''}. Tap a yellow cover to see the answer.`, 4500);
}
