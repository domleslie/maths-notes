// Tree diagrams: from a bag of counters, or from probabilities typed in.
import { BLUE, INK, PAPER, QUIET, bench, bits, choice, counter, field, fit, isStacked, line, lowest, plus, readFrac, run, text, times, toggle, widthOf } from './maths-kit.js';

const MAX_ENDS = 27;
/** Splits a list on commas. With semicolons, 0,3 means 0.3. */
const split = s => (s.includes(';') ? s.split(';') : s.split(',')).map(w => w.trim()).filter(Boolean);
/** Rain 0.3, Dry 0.7 → [{ name, p }]; p is null where none is given. */
export function branches(s) {
  return split(s).slice(0, 6).map(w => {
    const m = /^(.*\S)\s+(\S+)$/.exec(w), p = m && readFrac(m[2]);
    return p ? { name: m[1], p } : { name: m && m[2] === '?' ? m[1] : w, p: null };
  });
}
/** Red 3, Blue 5 or 3 red, 5 blue */
export function bag(s) {
  return split(s).slice(0, 6).map(w => {
    const a = /^(.*\S)\s+(\d+)$/.exec(w), b = /^(\d+)\s+(.*\S)$/.exec(w);
    return a ? { name: a[1], n: +a[2] } : b ? { name: b[2], n: +b[1] } : null;
  }).filter(Boolean);
}
/** The tree as nested nodes { name, p, kids }, or a message in words. */
export function grow(d) {
  if (d.how === 'bag') {
    const first = bag(d.bag);
    if (!first.length) return 'Type what is in the bag, such as Red 3, Blue 5.';
    const level = (now, k) => {
      const sum = now.reduce((a, q) => a + q.n, 0);
      if (!k || !sum) return [];
      return now.flatMap((q, i) => (q.n ? [{ name: q.name, p: { n: q.n, d: sum }, kids: level(d.back ? now : now.map((r, j) => (j === i ? { ...r, n: r.n - 1 } : r)), k - 1) }] : []));
    };
    if (!d.back && first.reduce((a, q) => a + q.n, 0) < d.draws) return 'There are not enough in the bag for that many draws.';
    return level(first, d.draws);
  }
  const tops = branches(d.sets[0] ?? '');
  if (!tops.length) return 'Type the first set of branches, such as Rain 0.3, Dry 0.7.';
  const level = (k, from) => {
    if (k >= d.draws) return [];
    const s = k === 1 && d.each ? d.after[from] ?? '' : d.sets[k] ?? '';
    return branches(s).map((q, i) => ({ ...q, kids: level(k + 1, k ? from : i) }));
  };
  return level(0, 0);
}
/** Branches whose probabilities do not add to 1, in words. */
export function wrong(nodes, name = 'The first branches') {
  if (nodes.length && nodes.every(q => q.p)) {
    const sum = nodes.map(q => q.p).reduce(plus);
    if (Math.abs(sum.n / sum.d - 1) > 1e-9) return `${name} add up to ${sum.dec ? +(sum.n / sum.d).toFixed(6) : sum.d === 1 ? sum.n : `${sum.n}/${sum.d}`}, not 1.`;
  }
  for (const q of nodes) { const w = wrong(q.kids, `The branches after ${q.name}`); if (w) return w; }
  return '';
}
const ends = nodes => nodes.reduce((a, q) => a + (q.kids.length ? ends(q.kids) : 1), 0);
const tidy = (d, f) => (d.simple && !f.dec ? lowest(f) : f);

/** Where everything goes, in the picture's own units. */
export function plan(d) {
  const nodes = grow(d);
  if (typeof nodes === 'string' || ends(nodes) > MAX_ENDS) return { nodes: [], ends: [], deep: 0, w: 480, h: 200, note: typeof nodes === 'string' ? nodes : 'That is too many branches to draw. Use fewer draws or fewer kinds.' };
  const total = ends(nodes), row = total > 14 ? 40 : total > 8 ? 48 : 58, list = [], all = [];
  let deep = 0, y = d.titles ? 62 : 34;
  const names = []; // widest name in each column
  const walk = (group, k) => group.forEach(q => { deep = Math.max(deep, k + 1); names[k] = Math.max(names[k] ?? 0, widthOf(q.name, 15, '600')); walk(q.kids, k + 1); });
  walk(nodes, 0);
  const col = names.map((w, k) => ({ gap: 104, w: w + 14 })), at = []; let x = 16;
  for (const q of col) { at.push(x); x += q.gap + q.w; }
  const lay = (group, k, path, p) => group.map(q => {
    const node = { ...q, k, path: [...path, q.name], chain: [...p, q.p], x: at[k] + col[k].gap };
    node.kids = lay(q.kids, k + 1, node.path, node.chain);
    if (node.kids.length) node.y = (node.kids[0].y + node.kids.at(-1).y) / 2;
    else { node.y = y; y += row; node.end = list.length; node.prob = node.chain.every(Boolean) ? node.chain.reduce(times) : null; list.push(node); }
    all.push(node); return node;
  });
  const top = lay(nodes, 0, [], []), start = { x: 16, y: (top[0].y + top.at(-1).y) / 2 };
  const parts = e => [...e.chain.flatMap((p, i) => (i ? [' × ', p ?? '?'] : [p ?? '?'])), ...(e.prob && e.chain.length > 1 ? [' = ', tidy(d, e.prob)] : [])];
  const nameW = d.ends ? Math.max(...list.map(e => widthOf(e.path.join(', '), 15))) + 22 : 0, workW = d.work ? Math.max(...list.map(e => run(null, parts(e), 0, 0))) + 10 : 0;
  const picked = (d.pick ?? []).filter(i => list[i]?.prob), sum = picked.length ? picked.map(i => list[i].prob).reduce(plus) : null;
  const endX = x + 8, h = y - row + 34 + (sum ? 44 : 0);
  let sumParts = null;
  if (sum) {
    const several = picked.length > 1 && picked.length < 5 ? [...picked.flatMap((i, k) => (k ? [' + ', tidy(d, list[i].prob)] : [tidy(d, list[i].prob)])), ' = '] : [];
    sumParts = ['P = ', ...several, sum.dec ? sum : lowest(sum)];
  }
  return { nodes: top, all, ends: list, start, deep, at, col, endX, nameW, parts, picked: new Set(d.pick ?? []), sumParts, row, w: Math.max(endX + nameW + workW + 8, sumParts ? run(null, sumParts, 0, 0, { size: 17 }) + 40 : 0), h, note: wrong(nodes) };
}

function paint(c, d, p) {
  if (!p.nodes.length) { text(c, 'Nothing to draw yet', p.w / 2, p.h / 2, { colour: QUIET }); return; }
  if (d.titles) for (let k = 0; k < p.deep; k++) text(c, d.how === 'bag' ? ['1st', '2nd', '3rd', '4th'][k] : ['First', 'Second', 'Third', 'Fourth'][k], p.at[k] + p.col[k].gap + p.col[k].w / 2, 18, { colour: QUIET, size: 14 });
  const hot = q => (q.kids.length ? q.kids.some(hot) : p.picked.has(q.end));
  const labels = [];
  const limb = (from, q) => {
    const on = hot(q), x0 = from.x, x1 = q.x;
    line(c, x0, from.y, x1, q.y, on ? BLUE : INK, on ? 3 : 1.5);
    if (d.probs) {
      const shown = [q.p ?? '?'], w = run(null, shown, 0, 0, { size: 14 }), t = 0.56, x = x0 + (x1 - x0) * t, y = from.y + (q.y - from.y) * t, tall = isStacked(shown[0]) ? 33 : 19;
      labels.push(() => { c.fillStyle = PAPER; c.fillRect(x - w / 2 - 3, y - tall / 2, w + 6, tall); run(c, shown, x - w / 2, y, { size: 14, colour: on ? BLUE : INK }); });
    }
    text(c, q.name, q.x + 7, q.y, { align: 'left', style: '600', colour: on ? BLUE : INK });
    q.kids.forEach(r => limb({ x: q.x + 10 + widthOf(q.name, 15, '600'), y: q.y }, r));
  };
  p.nodes.forEach(q => limb(p.start, q)); labels.forEach(f => f());
  for (const e of p.ends) {
    const colour = p.picked.has(e.end) ? BLUE : INK;
    if (d.ends) text(c, e.path.join(', '), p.endX, e.y, { align: 'left', colour });
    if (d.work) run(c, p.parts(e), p.endX + p.nameW, e.y, { colour });
  }
  if (p.sumParts) run(c, p.sumParts, 16, p.h - 24, { size: 17, style: '600', colour: BLUE });
}

const fresh = { how: 'bag', bag: 'Red 3, Blue 5', back: false, draws: 2, sets: ['Rain 0.3, Dry 0.7', 'Late 0.4, On time 0.6', 'Yes 1/2, No 1/2'], after: ['Late 0.4, On time 0.6', 'Late 0.1, On time 0.9'], each: true, probs: true, ends: true, work: true, simple: true, titles: true, pick: [] };
let kept = fresh;

export function open(app, item) {
  const d = structuredClone(item?.d ?? kept); if (!item) kept = d;
  let p = plan(d), b;
  const again = (keep = false) => { if (!keep) d.pick = []; p = plan(d); b?.say(p.note || 'Tap outcomes to add up their probabilities.', !!p.note); b?.draw(); };
  const box = app.make('div', { className: 'fields' });
  const fill = () => {
    box.replaceChildren(...(d.how === 'bag' ? [
      field(app, 'In the bag', d.bag, v => { d.bag = v; again(); }),
      choice(app, [[false, 'Without replacement'], [true, 'With replacement']], () => d.back, v => { d.back = v; again(); }),
    ] : [
      field(app, 'First', d.sets[0], v => { const n = branches(d.sets[0]).length; d.sets[0] = v; again(); if (d.each && branches(v).length !== n) after(); }),
      ...(d.draws > 1 ? [bits(app, toggle(app, 'Second depends on the first', () => d.each, v => { d.each = v; again(); fill(); }))] : []),
      ...(d.draws > 1 && !d.each ? [field(app, 'Second', d.sets[1], v => { d.sets[1] = v; again(); })] : []),
      ...(d.draws > 1 && d.each ? [each] : []),
      ...(d.draws > 2 ? [field(app, 'Third', d.sets[2], v => { d.sets[2] = v; again(); })] : []),
      app.make('p', { className: 'say', textContent: 'Name, then probability: 1/4, 0.25 or 25%. Leave it out, or type ?, for the class to fill in.' }),
    ]));
  };
  const each = app.make('div', { className: 'fields' });
  const after = () => each.replaceChildren(...branches(d.sets[0]).map((q, i) => field(app, `After ${q.name}`, d.after[i] ??= d.after[0] ?? '', v => { d.after[i] = v; again(); })));
  after(); fill();
  b = bench(app, {
    id: 'tree', title: 'Tree diagram', w: 620, item, size: () => p, paint: c => paint(c, d, p),
    put: () => (p.nodes.length ? { t: 'w', kind: 'tree', d: structuredClone(d), w: p.w, h: p.h } : null),
    controls: [
      bits(app, ...choice(app, [['bag', 'Counters in a bag'], ['own', 'Own probabilities']], () => d.how, v => { d.how = v; again(); fill(); }).childNodes, counter(app, () => d.draws, v => { d.draws = v; again(); fill(); }, [1, 3], v => `${v} stage${v === 1 ? '' : 's'}`)),
      box,
      bits(app, ...[['probs', 'Probabilities'], ['ends', 'Outcomes'], ['work', 'Working'], ['simple', 'Simplify']].map(([k, name]) => toggle(app, name, () => d[k], v => { d[k] = v; again(true); }))),
    ],
  });
  b.canvas.addEventListener('click', e => {
    const [x, y] = b.at(e), end = p.ends.find(q => Math.abs(q.y - y) <= p.row / 2);
    if (!end || x < end.x - 20) return;
    if (!end.prob) { b.say('Give every branch on this path a probability first.'); return; }
    d.pick = d.pick.includes(end.end) ? d.pick.filter(i => i !== end.end) : [...d.pick, end.end].sort((a, q) => a - q);
    again(true);
  });
  again(true);
}
export const edit = (item, app) => open(app, item);
export function draw(c, it) { const p = plan(it.d); fit(c, it, p, () => paint(c, it.d, p)); }
