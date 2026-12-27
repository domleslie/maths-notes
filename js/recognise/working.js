// Checks working line by line: does each line follow from the one before?
//
// checkWorking(lines) takes the readings of the lines, top to bottom, as token lists, and returns one
// verdict a line: { state, reason }.
//   first  nothing to compare with yet       ok     it follows
//   wrong  it does not follow                lost   a solution has gone missing
//   extra  a solution appeared               unsure this kind of step cannot be judged
// It works by trying numbers, so it never needs to know which rule was used.
//
// checkPage(lines) takes what the reader saw instead: for each line, a list of { tokens, p }, likeliest first.
// A misread line looks just like a mistake, so a fault is only reported if no other likely reading clears it.
import { readingOf, treeOf, words } from './formula-text.js';

const CANT = 'I can’t check this kind of line.';
const CONST = { '\\pi': Math.PI, e: Math.E };
const FN = {
  sqrt: Math.sqrt, ln: Math.log, log: Math.log10, exp: Math.exp, sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
  sec: x => 1 / Math.cos(x), cosec: x => 1 / Math.sin(x), cot: x => 1 / Math.tan(x),
};
const TRIG = new Set(['sin', 'cos', 'tan', 'sec', 'cosec', 'cot']), ARC = new Set(['asin', 'acos', 'atan']);
const isVar = t => typeof t === 'string' && (/^[a-zA-Z]$/.test(t) || /^\\(theta|alpha|beta|gamma|lambda|mu|phi|omega|rho|sigma|delta|epsilon)$/.test(t)) && !(t in CONST);

/** A row of symbols to { f(env, k), vars, trig, digits }. k is the size of an angle unit. Throws if it is not an expression. */
function compile(row, defs) {
  const t = words(row), vars = new Set(); let i = 0, bars = 0, trig = false, digits = null;
  const sub = r => { const c = compile(r, defs); c.vars.forEach(v => vars.add(v)); trig ||= c.trig; if (c.digits !== null) digits = Math.max(digits ?? 0, c.digits); return c.f; };
  const is = c => t[i] === c, no = () => { throw new Error('unclear'); };
  function sum() {
    let a = product();
    while (is('+') || is('-')) { const s = t[i++] === '+' ? 1 : -1, l = a, r = product(); a = (e, k) => l(e, k) + s * r(e, k); }
    return a;
  }
  const starts = () => { const c = t[i]; return c !== undefined && (typeof c === 'object' ? !['sup', 'sub'].includes(c.k) : /^\d$/.test(c) || c === '(' || c === '[' || (c === '|' && !bars) || isVar(c) || c in CONST); };
  function product() {
    let a = signed();
    for (;;) {
      const l = a;
      if (is('\\cdot') || is('\\times') || is('*')) { i++; const r = signed(); a = (e, k) => l(e, k) * r(e, k); }
      else if (is('/') || is('\\div') || is(':')) { i++; const r = signed(); a = (e, k) => l(e, k) / r(e, k); }
      else if (starts()) { const r = power(); a = (e, k) => l(e, k) * r(e, k); }
      else return a;
    }
  }
  function signed() { if (is('-')) { i++; const a = signed(); return (e, k) => -a(e, k); } if (is('+')) { i++; return signed(); } return power(); }
  function power() {
    let a = atom();
    while (t[i]?.k === 'sup') {
      const s = t[i++].a, l = a;
      if (s.length === 1 && s[0] === '\\circ') continue; // a degree sign
      const r = sub(s);
      a = (e, k) => { const b = l(e, k), p = r(e, k); return b < 0 && Math.abs(p * 3 - Math.round(p * 3)) < 1e-9 && Math.round(p * 3) % 3 ? (Math.round(p * 3) % 2 ? -1 : 1) * (-b) ** p : b ** p; };
    }
    return a;
  }
  function atom() {
    const c = t[i];
    if (c === undefined) no();
    if (/^\d$/.test(c)) {
      let s = '';
      while (/^\d$/.test(t[i]) || ((t[i] === '.' || t[i] === ',') && /^\d$/.test(t[i + 1]) && !/[.,]/.test(s))) s += t[i++];
      const n = +s.replace(',', '.'), d = s.split(/[.,]/)[1];
      if (d) digits = Math.max(digits ?? 0, d.length);
      if (t[i]?.k === 'frac' && !d && t[i].a.concat(t[i].b).every(x => /^\d$/.test(x))) { const q = sub([t[i++]]); return (e, k) => n + q(e, k); } // 2½
      return () => n;
    }
    if (c === '(' || c === '[') { i++; const b = bars; bars = 0; const a = sum(); bars = b; if (!is(c === '(' ? ')' : ']')) no(); i++; return a; }
    if (c === '|') { i++; bars++; const a = sum(); if (!is('|')) no(); i++; bars--; return (e, k) => Math.abs(a(e, k)); }
    if (typeof c === 'string') {
      if (c in CONST) { i++; return () => CONST[c]; }
      if (!isVar(c)) no();
      i++;
      let name = c;
      if (defs?.[c] && t[i] === '(') { const a = atom(); return (e, k) => defs[c].f({ ...e, [defs[c].v]: a(e, k) }, k); }
      if (t[i]?.k === 'sub') name += '_' + t[i++].a.map(x => (typeof x === 'string' ? x : no())).join('');
      vars.add(name); return e => e[name];
    }
    i++;
    if (c.k === 'frac') { const a = sub(c.a), b = sub(c.b); return (e, k) => a(e, k) / b(e, k); }
    if (c.k === 'sqrt') { const a = sub(c.a); return (e, k) => Math.sqrt(a(e, k)); }
    if (c.k === 'group') return sub(c.a);
    if (c.k === 'fn') {
      let g = FN[c.name], p = null, name = c.name;
      if (!g) no();
      if (name === 'log' && t[i]?.k === 'sub') { const b = sub(t[i++].a); const arg = argument(); return (e, k) => Math.log(arg(e, k)) / Math.log(b(e, k)); }
      if (t[i]?.k === 'sup') {
        const s = t[i++].a;
        if (s.join('') === '-1' && FN['a' + name]) { name = 'a' + name; g = FN[name]; } else p = sub(s);
      }
      if (TRIG.has(name) || ARC.has(name)) trig = true;
      const arg = argument(), v = (e, k) => (TRIG.has(name) ? g(arg(e, k) * k) : ARC.has(name) ? g(arg(e, k)) / k : g(arg(e, k)));
      return p ? (e, k) => v(e, k) ** p(e, k) : v;
    }
    return no();
  }
  function argument() {
    if (t[i] === '(' || t[i]?.k === 'frac' || t[i]?.k === 'sqrt') return power();
    let a = signed();
    while (starts() && t[i]?.k !== 'fn' && t[i] !== '(') { const l = a, r = power(); a = (e, k) => l(e, k) * r(e, k); }
    return a;
  }
  const f = sum();
  if (i < t.length) no();
  return { f, vars, trig, digits };
}

const split = (row, is) => { const out = [[]]; row.forEach((c, i) => (is(c, i) ? out.push([]) : out.at(-1).push(c))); return out; };

const ORDER = { '<': (a, b) => a < b, '>': (a, b) => a > b, '\\le': (a, b) => a <= b, '\\ge': (a, b) => a >= b };

/** What a line says: { kind:'expr'|'cont'|'eq'|'order'|'bad', key, … }. */
function parse(tokens, defs) {
  const p = parse1(tokens, defs);
  p.key = `${tokens.join('')} ${Object.values(defs).map(d => d.key).join()}`;
  return p;
}
function parse1(tokens, defs) {
  let row = treeOf(tokens);
  if (!row?.length) return { kind: 'bad' };
  while (['\\therefore', '\\Rightarrow', '\\rightarrow'].includes(row[0])) row = row.slice(1);
  try {
    if (row.some(c => c in ORDER) && !row.some(c => ['=', 'o', ',', '\\ne', '\\approx', '\\equiv'].includes(c)) && !tokens.includes('\\pm')) {
      const sides = split(row, c => c in ORDER).map(q => compile(q, defs)), signs = row.filter(c => c in ORDER);
      return { kind: 'order', sides, holds: (e, k) => signs.every((g, i) => ORDER[g](sides[i].f(e, k), sides[i + 1].f(e, k))) };
    }
    if (row.some(c => ['<', '>', '\\le', '\\ge', '\\ne', '\\approx', '\\equiv'].includes(c))) return { kind: 'bad' };
    // x = 2 or x = 3; x = 2, x = 3
    let parts = split(row.filter((c, i) => !(c === 'r' && row[i - 1] === 'o')), (c, i) => c === 'o' && row[i + 1] === 'r');
    if (parts.length === 1) parts = split(row, (c, i) => c === ',' && isVar(row[i + 1]) && row.slice(i).includes('='));
    if (parts.length > 1) {
      if (parts.every(p => p.length && !p.includes('=')) || parts.some(p => !p.length)) return { kind: 'bad' };
      const lead = parts[0].slice(0, parts[0].indexOf('=') + 1);
      const all = parts.map(p => parse2(p.includes('=') ? p : [...lead, ...p], defs));
      return { kind: 'eq', any: all.flatMap(e => e.any) };
    }
    const swap = (r, s) => r.map(c => (c === '\\pm' ? s : typeof c === 'object' ? { ...c, a: swap(c.a, s), ...(c.b && { b: swap(c.b, s) }) } : c));
    if (tokens.includes('\\pm') && row.includes('=')) return { kind: 'eq', any: ['+', '-'].flatMap(s => parse2(swap(row, s), defs).any), solo: isVar(row[0]) && row[1] === '=' ? row[0] : null };
    return parse2(row, defs);
  } catch { return { kind: 'bad' }; }
}
function parse2(row, defs) {
  const sides = split(row, c => c === '=');
  if (sides.length === 1) return { kind: 'expr', e: compile(row, defs) };
  if (!sides[0].length) return { kind: 'cont', chain: sides.slice(1).map(s => compile(s, defs)) };
  const L = sides[0], rest = sides.slice(1).map(s => compile(s, defs));
  // dy/dx = …, f'(x) = …, f(x) = …
  const d = L.length === 1 && L[0].k === 'frac' && L[0].a[0] === 'd' && L[0].b[0] === 'd' && L[0].b.length === 2 ? { of: L[0].a[1] ?? 'y', by: L[0].b[1] } : null;
  if (d && L[0].a.length <= 2) return { kind: 'slope', ...d, e: rest[0], chain: rest };
  const prime = L[1] === "'" || L[1] === '\\prime' || (L[1]?.k === 'sup' && ['\\prime', "'"].includes(L[1].a[0]) && L[1].a.length === 1);
  if (isVar(L[0]) && prime && (L.length === 2 || (L[2] === '(' && isVar(L[3]) && L.length === 5))) return { kind: 'slope', of: L[0], by: L[3] ?? 'x', e: rest[0], chain: rest };
  if (/^[fghk]$/.test(L[0]) && L.length === 4 && L[1] === '(' && L[3] === ')' && isVar(L[2])) return { kind: 'def', name: L[0], v: L[2], e: rest[0], chain: rest };
  const l = compile(L, defs), one = { l, r: rest[0] };
  return { kind: 'eq', any: [one], chain: rest, solo: L.length === 1 && isVar(L[0]) ? L[0] : null };
}

// ---------- comparing by trying numbers ----------

const TRY = [1.3717, 2.6131, 0.4173, -1.7291, 3.8347, -0.6183, 5.2719, 0.8629, -2.9437, 7.1153];
const envs = vars => TRY.map((_, n) => Object.fromEntries([...vars].map((v, j) => [v, TRY[(n * 3 + j * 7) % 10] + j * 0.0931])));
const near = (a, b, tol = 1e-7) => Math.abs(a - b) <= tol * (1 + Math.abs(a) + Math.abs(b));
const units = (...c) => (c.some(e => e.trig) ? [Math.PI / 180, 1] : [1]);

/** true, false, or null if nothing could be worked out. Rounded decimals are given their last digit. */
function sameValue(a, b) {
  const vars = new Set([...a.vars, ...b.vars]), d = b.digits, slack = d === null ? 0 : 0.51 * 10 ** -d;
  let any = null;
  for (const k of units(a, b)) {
    let seen = 0, bad = 0;
    for (const e of envs(vars)) {
      const x = a.f(e, k), y = b.f(e, k);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      seen++; if (!near(x, y) && !(vars.size === 0 && Math.abs(x - y) <= slack)) bad++;
    }
    if (seen && !bad) return true;
    if (seen) any = false;
  }
  return any;
}

/** Real solutions of g(v) = 0 between -1000 and 1000. */
function roots(g) {
  const xs = []; for (let i = -3000; i <= 3000; i++) xs.push(Math.sinh(i / 3000 * 7.6) + 1e-4 * Math.PI);
  for (let i = -720; i <= 720; i++) xs.push(i / 2 + 0.0137);
  xs.sort((a, b) => a - b);
  const ys = xs.map(g), out = [];
  const add = r => { const n = Math.round(r * 5040) / 5040, v = near(r, n, 1e-7) && Math.abs(g(n)) <= Math.abs(g(r)) + 1e-9 ? n : r; if (!out.some(o => near(o, v, 1e-5))) out.push(v); };
  for (let i = 1; i < xs.length; i++) {
    let [a, b, ya, yb] = [xs[i - 1], xs[i], ys[i - 1], ys[i]];
    if (!Number.isFinite(ya) || !Number.isFinite(yb)) {
      // The edge of where the equation makes sense, as at 0 for √x.
      if (Number.isFinite(ya) === Number.isFinite(yb)) continue;
      const inside = Number.isFinite(ya); for (let k = 0; k < 60; k++) { const m = (a + b) / 2; if (Number.isFinite(g(m)) === inside) a = m; else b = m; }
      const r = inside ? a : b; if (Math.abs(g(r)) < 1e-6) add(r); continue;
    }
    if (ya === 0) { add(a); continue; }
    if (ya * yb < 0) {
      const big = Math.max(Math.abs(ya), Math.abs(yb));
      for (let k = 0; k < 80; k++) { const m = (a + b) / 2, y = g(m); if (y === 0) { a = b = m; break; } if (y * ya < 0) b = m; else { a = m; ya = y; } }
      if (Math.abs(g((a + b) / 2)) <= big * 1e-3 + 1e-9) add((a + b) / 2); // not a jump, as in 1/x
      continue;
    }
    const yc = ys[i + 1], c = xs[i + 1];
    if (Number.isFinite(yc) && Math.abs(yb) <= Math.abs(ya) && Math.abs(yb) <= Math.abs(yc) && yb * yc > 0) { // touches zero
      let lo = a, hi = c; for (let k = 0; k < 90; k++) { const p = lo + (hi - lo) * 0.382, q = lo + (hi - lo) * 0.618; if (Math.abs(g(p)) < Math.abs(g(q))) hi = q; else lo = p; }
      if (Math.abs(g((lo + hi) / 2)) < 1e-9 * (1 + Math.abs(ya) + Math.abs(yc))) add((lo + hi) / 2);
    }
  }
  return out;
}
const varsOf = eq => new Set(eq.any.flatMap(o => [...o.l.vars, ...o.r.vars]));
const trigOf = eq => eq.any.some(o => o.l.trig || o.r.trig);
const gap = (o, e, k) => { const a = o.l.f(e, k), b = o.r.f(e, k); return [a - b, 1 + Math.abs(a) + Math.abs(b)]; };
const solves = (eq, e, k, v, slack) => eq.any.some(o => {
  const [d, size] = gap(o, e, k);
  if (Math.abs(d) <= 1e-6 * size) return true;
  if (!slack) return false;
  const s = [-slack, slack].map(h => gap(o, { ...e, [v]: e[v] + h }, k)[0]); // a rounded answer
  return s[0] * s[1] < 0;
});
const slackOf = eq => { const d = Math.max(...eq.any.map(o => Math.max(o.l.digits ?? 0, o.r.digits ?? 0))); return d ? 0.51 * 10 ** -d : 0; };
const show = v => { for (let d = 1; d <= 12; d++) if (Math.abs(v * d - Math.round(v * d)) < 1e-6) return `${Math.round(v * d)}${d > 1 ? '/' + d : ''}`.replace('-', '−'); return String(+v.toFixed(3)).replace('-', '−'); };
const name = v => ({ '\\theta': 'θ', '\\alpha': 'α', '\\beta': 'β' })[v] ?? v.replace('\\', '');

/** Inequalities agree if the same numbers fit both. */
function sameOrder(p, q) {
  const all = [...p.sides, ...q.sides], vars = [...new Set(all.flatMap(e => [...e.vars]))], digits = Math.max(...all.map(e => e.digits ?? 0));
  if (!vars.length || p.sides.every(e => !e.vars.size) || q.sides.every(e => !e.vars.size)) return { state: 'unsure', reason: 'I can’t compare this with the line before.' };
  let r = null;
  for (const k of units(...all)) {
    r = { state: 'ok' };
    for (const base of vars.length > 1 ? envs(vars) : [{}]) for (let i = -1200; i <= 1200 && r.state === 'ok'; i++) {
      // Whole and half numbers catch < changed to ≤; the others lie between, away from where answers change.
      const x = i % 2 ? i / 8 + 0.0137 : i / 4, e = { ...base, [vars[0]]: x };
      if (all.some(s => !Number.isFinite(s.f(e, k))) || p.holds(e, k) === q.holds(e, k)) continue;
      if (digits && [-1, 1].some(s => p.holds({ ...e, [vars[0]]: x + s * 0.51 * 10 ** -digits }, k) === q.holds(e, k))) continue;
      const say = vars.length > 1 ? '' : `${name(vars[0])} = ${show(x)}`, was = p.holds(e, k);
      r = { state: 'wrong', reason: say ? (was ? `${say} fits the line before, but not this one.` : `${say} fits this line, but not the one before.`) : 'This does not say the same as the line before.' };
    }
    if (r.state === 'ok') return r;
  }
  return r;
}

const known = new Map(); // trying readings asks the same thing again and again
function compare(p, q) {
  const key = p.key && q.key && `${p.key}|${q.key}`;
  if (!key) return compare1(p, q);
  if (!known.has(key)) { if (known.size > 500) known.clear(); known.set(key, compare1(p, q)); }
  return { ...known.get(key) };
}
function compare1(p, q) {
  // The same equation, multiplied or moved about?
  const pv = varsOf(p), qv = varsOf(q);
  if (!pv.size && !qv.size) return { state: 'ok' };
  const same = [...pv].filter(v => qv.has(v));
  if (!same.length) return { state: 'unsure', reason: 'It uses different letters from the line before.' };
  if (pv.size !== qv.size || same.length !== pv.size) {
    // A letter may cancel out; otherwise something was put in for it.
    if (pv.size > 1 || qv.size > 1) { const r = judge(p, q, same, new Set([...pv, ...qv])); return r?.state === 'ok' ? r : { state: 'unsure', reason: 'A letter appeared or went away.' }; }
  }
  return judge(p, q, same, new Set([...pv, ...qv])) ?? { state: 'unsure', reason: 'I found no real solutions to compare.' };
}
function judge(p, q, same, vars) {
  const v = q.solo && same.includes(q.solo) ? q.solo : p.solo && same.includes(p.solo) ? p.solo : same.includes('x') ? 'x' : same[0];
  const others = [...vars].filter(o => o !== v), trig = trigOf(p) || trigOf(q);
  const sp = slackOf(p), sq = slackOf(q);
  let best = null;
  for (const k of trig ? [Math.PI / 180, 1] : [1]) {
    let met = 0, lost = null, extra = null, hits = 0;
    for (const base of others.length ? envs(others).slice(0, 4) : [{}]) {
      const env = x => ({ ...base, [v]: x }), find = eq => eq.any.flatMap(o => roots(x => gap(o, env(x), k)[0]));
      const a = find(p), b = find(q);
      if (!a.length && !b.length) continue;
      met++;
      // A rounded answer counts for the exact one it stands for.
      const l = a.find(x => !solves(q, env(x), k, v, sp || sq) && !b.some(y => Math.abs(x - y) <= sq)), e = b.find(x => !solves(p, env(x), k, v, sp || sq));
      hits += a.some(x => solves(q, env(x), k, v, sq)) || b.some(x => solves(p, env(x), k, v, sp || sq)) ? 1 : 0;
      if (l !== undefined) lost ??= l; if (e !== undefined) extra ??= e;
    }
    if (!met) continue;
    const say = x => (others.length ? '' : `${name(v)} = ${show(x)}`);
    let r;
    if (lost === null && extra === null) r = { state: 'ok' };
    else if (!hits || (lost !== null && extra !== null)) r = { state: 'wrong', reason: say(lost ?? extra) ? (lost !== null ? `${say(lost)} fits the line before, but not this one.` : `${say(extra)} fits this line, but not the one before.`) : 'This does not balance with the line before.' };
    else if (lost !== null) r = trig && q.any.every(o => o.l.vars.size + o.r.vars.size === 1) ? { state: 'ok', reason: 'There may be other solutions.' } : { state: 'lost', reason: say(lost) ? `The solution ${say(lost)} is lost here.` : 'Some solutions are lost here.' };
    else r = { state: 'extra', reason: say(extra) ? `${say(extra)} fits this line, but not the one before.` : 'This line allows more than the one before.' };
    const rank = { ok: 0, lost: 1, extra: 1, wrong: 2 };
    if (!best || rank[r.state] < rank[best.state]) best = r;
  }
  return best;
}
const slopeOf = (d, v) => ({ vars: d.vars, trig: d.trig, digits: null, f: (e, k) => { const h = 1e-4 * (1 + Math.abs(e[v])), g = x => d.f({ ...e, [v]: x }, k); return (8 * (g(e[v] + h) - g(e[v] - h)) - (g(e[v] + 2 * h) - g(e[v] - 2 * h))) / (12 * h); } });
const sameSlope = (a, b) => { // numerical slopes are less exact, and calculus works in radians
  let seen = 0; for (const e of envs(new Set([...a.vars, ...b.vars]))) { const x = a.f(e, 1), y = b.f(e, 1); if (!Number.isFinite(x) || !Number.isFinite(y)) continue; seen++; if (!near(x, y, 1e-5)) return false; } return seen ? true : null;
};

export function checkWorking(lines) {
  const defs = {}, out = [];
  let prev = null, value = null, options = null, before = null; // options: solutions still to be named on lines of their own
  const verdict = same => (same === null ? { state: 'unsure', reason: 'I could not work this out.' } : same ? { state: 'ok' } : { state: 'wrong', reason: 'This is not equal to the step before.' });
  for (const tokens of lines) {
    const p = parse(tokens, defs);
    let r = { state: prev || value ? 'unsure' : 'first' };
    if (p.kind === 'bad') { out.push({ state: 'unsure', reason: CANT }); continue; }
    // Steps joined by = signs on one line must all be equal.
    const chain = p.chain ?? [], broken = chain.findIndex((e, i) => i && sameValue(chain[i - 1], e) === false);
    if (p.kind === 'cont') r = value ? verdict(sameValue(value, chain[0])) : { state: 'unsure', reason: 'I can’t see what this is equal to.' };
    else if (p.kind === 'expr') r = value && !(prev && prev.kind === 'eq') ? verdict(sameValue(value, p.e)) : value ? { state: 'unsure', reason: 'The line before is an equation, but this is not.' } : r;
    else if (p.kind === 'slope') {
      const from = defs[p.of], old = defs[`${p.of}'`];
      if (old) r = verdict(sameSlope(old, p.e));
      else if (from && from.v === p.by) { r = verdict(sameSlope(slopeOf(from, p.by), p.e)); if (r.state === 'wrong') r.reason = 'This is not the derivative of the function above.'; }
      defs[`${p.of}'`] ??= { ...p.e, v: p.by, key: p.key };
    } else if (p.kind === 'def') {
      r = defs[p.name] ? verdict(sameValue(defs[p.name], p.e)) : { state: 'first' };
      defs[p.name] ??= { ...p.e, v: p.v, key: p.key };
    } else if (p.kind === 'order') {
      if (prev) r = prev.sides ? sameOrder(prev, p) : { state: 'unsure', reason: 'I can’t compare this with the line before.' };
    } else if (p.any.every(o => !o.l.vars.size && !o.r.vars.size)) {
      const bad = p.any.some(o => sameValue(o.l, o.r) === false);
      r = bad ? { state: 'wrong', reason: 'The two sides are not equal.' } : { state: 'ok' };
    } else if (prev?.kind === 'eq') {
      r = compare(prev, p);
      const answer = p.solo && p.any.every(o => !o.r.vars.size);
      if (answer && options) { // x = 2, then x = 3 on the next line
        options.any.push(...p.any);
        r = compare(options.of, { kind: 'eq', any: options.any, solo: p.solo, key: (options.key += ';' + p.key) });
        if (r.state === 'ok' && options.at >= 0) out[options.at] = { state: 'ok' };
      } else options = answer && r.state === 'lost' ? { of: prev, any: [...p.any], at: out.length, key: p.key } : null;
    } else if (prev || value) r = { state: 'unsure', reason: 'I can’t compare this with the line before.' };
    // The line after a slip may go back to what was right before it.
    if (r.state === 'wrong' && before && ((p.kind === 'eq' && before.prev?.kind === 'eq' && compare(before.prev, p).state === 'ok') || (p.kind === 'order' && before.prev?.kind === 'order' && before.prev.sides && sameOrder(before.prev, p).state === 'ok')
      || (['expr', 'cont'].includes(p.kind) && before.value && sameValue(before.value, p.e ?? chain[0])))) r = { state: 'ok' };
    before = r.state === 'wrong' ? { prev, value } : null;
    if (broken > 0 && r.state !== 'wrong') r = { state: 'wrong', reason: 'Two parts joined by = on this line are not equal.' };
    if (p.kind === 'eq' && p.solo && p.any.length === 1 && p.any[0].r.vars.size === 1 && !p.any[0].r.vars.has(p.solo)) defs[p.solo] ??= { ...p.any[0].r, v: [...p.any[0].r.vars][0], key: tokens.join('') };
    out.push(r);
    // After a mistake, carry on from the new line, so one slip is marked once.
    if (!(options && options.any.length > 1)) { if (p.kind === 'eq' && !p.any.every(o => !o.l.vars.size && !o.r.vars.size)) prev = p; else if (p.kind === 'order') prev = p; else if (p.kind !== 'cont' && p.kind !== 'eq') prev = { kind: p.kind }; }
    if (options && options.any.length === 1 && options.at === out.length - 1) prev = p;
    value = chain.length ? chain.at(-1) : p.e ?? value;
  }
  return out;
}

/** Reads down the page. Returns { tokens, text, latex, state, reason } for each line. */
export function checkPage(lines) {
  const plainX = t => t.map(c => ((c === 'X' && !t.includes('x')) || (c === 'Y' && !t.includes('y')) ? c.toLowerCase() : c));
  const usesX = lines.filter(l => l[0]?.tokens.some(c => c === 'x' || c === 'X')).length, usesC = lines.some(l => { const t = l[0]?.tokens ?? []; return t.some((c, i) => c === 'c' && t[i - 1] !== '-'); });
  // A letter or a | seen in one line only is more likely a misread digit.
  const odd = (t, i) => new Set(t.filter(c => (isVar(c) || c === '|') && c !== 'x' && !(c === 'o' || c === 'r') && !lines.some((l, j) => j !== i && l[0]?.tokens.includes(c)))).size;
  const all = lines.map((l, n) => {
    const seen = new Map(), put = (t, p) => { const k = plainX(t), o = seen.get(k.join('')); if (o) o.p += p; else seen.set(k.join(''), { tokens: k, p }); };
    for (let [i, { tokens, p }] of l.entries()) {
      // A stray closing bracket of a fraction or root, which nobody writes.
      if (!treeOf(tokens)) { let d = 0; tokens = tokens.filter(c => (c.endsWith('{') && c !== '}{' ? ++d : c === '}' ? d-- > 0 || (d = 0) : true)); if (!treeOf(tokens)) p *= 0.05; }
      put(tokens, p);
      // The "or" between two answers, with its o taken for a zero.
      if (tokens.includes('r') && tokens.filter(c => c === '=').length > 1) put(tokens.map((c, j) => (c === '0' && tokens[j + 1] === 'r' ? 'o' : c === 'l' ? '1' : c)), p * 2);
      // A curly x is easily read as "-c".
      const x = []; for (const t of tokens) if (t === 'c' && x.at(-1) === '-') x[x.length - 1] = 'x'; else x.push(t);
      if (i < 3 && x.length < tokens.length) put(x, p * (usesC ? 0.05 : usesX || !tokens.includes('x') ? 3 : 0.3));
    }
    if (lines.length > 1) for (const r of seen.values()) r.p *= 0.05 ** odd(r.tokens, n);
    const list = [...seen.values()].sort((a, b) => b.p - a.p), top = list[0]?.p ?? 0;
    return list.filter(r => r.p > top * 0.01).slice(0, 6).map(r => ({ ...r, share: r.p / top }));
  });
  const pick = all.map(l => l[0]), fault = s => s === 'wrong' || s === 'lost' || s === 'extra';
  const run = n => checkWorking(pick.slice(0, n + 1).map(r => r?.tokens ?? [])), doubt = new Map();
  for (let i = 0; i < pick.length; i++) {
    const now = run(i);
    if (!pick[i] || !(fault(now[i].state) || now[i].reason === CANT)) continue;
    // Try the other readings of this line, then of the one before it, likeliest first.
    const tries = [...all[i].slice(1).map(r => [i, r]), ...(i ? all[i - 1].filter(r => r !== pick[i - 1]).map(r => [i - 1, r]) : [])].sort((a, b) => b[1].share - a[1].share);
    for (const [at, r] of tries) {
      const old = pick[at]; pick[at] = r;
      const then = run(i), good = ['ok', 'first'].includes(then[i].state) && (at === i || !fault(then[at].state) || fault(now[at].state));
      if (good && r.share >= 0.1) break;
      pick[at] = old;
      if (good && fault(now[i].state)) { doubt.set(i, 'I may have misread this line or the one before.'); break; }
    }
  }
  const unclear = i => (lines[i][0]?.p ?? 0) < 0.2;
  return run(pick.length - 1).map((r, i) => {
    const line = pick[i], as = line && readingOf(line.tokens, null);
    if (fault(r.state) && (doubt.has(i) || (!line.tokens.some(isVar) && pick[i + 1]?.tokens.includes('x')) || unclear(i) || (i && unclear(i - 1)))) r = { state: 'unsure', reason: doubt.get(i) ?? 'The writing is hard for me to read here.' };
    return { tokens: line?.tokens ?? [], text: as?.text ?? '', latex: as?.latex ?? '', ...r };
  });
}
