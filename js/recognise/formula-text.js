// Turns recognised tokens into LaTeX for showing and plain text for plotting.

const OPENERS = new Set(['^{', '_{', '\\frac{', '\\sqrt{', '\\overline{', '\\vec{', '\\hat{', '{']);
const WORDS = ['arcsin', 'arccos', 'arctan', 'asin', 'acos', 'atan', 'sin', 'cos', 'tan', 'log', 'ln', 'exp', 'sec', 'cosec', 'cot'].sort((a, b) => b.length - a.length);
const PLAIN = { '\\cdot': '*', '\\times': '*', '\\div': '/', '\\pi': 'pi', '\\le': '<=', '\\ge': '>=' };

/** Nested form: strings, and { k:'frac'|'sqrt'|'sup'|'sub'|…, a:[…], b:[…] }. Null if the braces do not match. */
export function treeOf(tokens) {
  let i = 0;
  const run = ends => {
    const out = [];
    while (i < tokens.length) {
      const t = tokens[i];
      if (t === '}' || t === '}{') { if (ends === t) return out; throw 0; }
      i++;
      if (!OPENERS.has(t)) { out.push(t); continue; }
      const k = t.replace(/[\\{]/g, '') || 'group', node = { k: { '^': 'sup', _: 'sub' }[k] ?? k };
      node.a = run(k === 'frac' ? '}{' : '}'); i++;
      if (k === 'frac') { node.b = run('}'); i++; }
      if (!node.a.length || (node.b && !node.b.length)) throw 0;
      out.push(node);
    }
    if (ends) throw 0;
    return out;
  };
  try { return run(null); } catch { return null; }
}

/** Joins letters into function names: s, i, n becomes sin. */
export function words(row) {
  const out = [];
  for (let i = 0; i < row.length;) {
    const w = WORDS.find(w => [...w].every((c, k) => row[i + k] === c));
    if (w) { out.push({ k: 'fn', name: w.replace('arc', 'a') }); i += w.length; } else out.push(row[i++]);
  }
  return out;
}

export function latexOf(row) {
  return words(row).map(t => {
    if (typeof t === 'string') return /^\\[a-zA-Z]/.test(t) ? t + ' ' : t;
    if (t.k === 'fn') return (['asin', 'acos', 'atan'].includes(t.name) ? '\\arc' + t.name.slice(1) : t.name === 'cosec' ? '\\operatorname{cosec}' : '\\' + t.name) + ' ';
    if (t.k === 'sup') return `^{${latexOf(t.a)}}`;
    if (t.k === 'sub') return `_{${latexOf(t.a)}}`;
    if (t.k === 'frac') return `\\frac{${latexOf(t.a)}}{${latexOf(t.b)}}`;
    return t.k === 'group' ? `{${latexOf(t.a)}}` : `\\${t.k}{${latexOf(t.a)}}`;
  }).join('').trim();
}

const simple = s => /^(\d+([.,]\d+)?|[a-z]|pi)$/i.test(s);
function plain(row) {
  const t = words(row);
  let out = '';
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (typeof c === 'string') {
      if (/^\\/.test(c) && !PLAIN[c] && c !== '\\theta') throw 0;
      const s = PLAIN[c] ?? c;
      out += s === '+' || s === '-' ? (/[\w)|]\s*$/.test(out) ? ` ${s} ` : s) : s;
      continue;
    }
    if (c.k === 'fn') {
      const next = t[i + 1];
      if (c.name === 'log' && next?.k === 'sub') { // log base 2 of x is log(x) / log(2)
        const base = plain(next.a); let j = i + 2, arg;
        if (t[j] === '(') { let d = 0, e = j; do { d += t[e] === '(' ? 1 : t[e] === ')' ? -1 : 0; e++; } while (d && e < t.length); arg = plain(t.slice(j, e)); j = e; }
        else { const s = j; while (typeof t[j] === 'string' && /^[\da-z.,]$/.test(t[j])) j++; arg = `(${plain(t.slice(s, j))})`; }
        if (arg === '()') throw 0;
        out += `(log${arg}/log(${base}))`; i = j - 1; continue;
      }
      let name = c.name;
      if (next?.k === 'sup' && plain(next.a) === '-1' && ['sin', 'cos', 'tan'].includes(name)) { name = 'a' + name; i++; }
      if (['sec', 'cosec', 'cot'].includes(name)) throw 0;
      out += (/\w$/.test(out) ? ' ' : '') + name + (typeof t[i + 1] === 'string' && t[i + 1] !== '(' ? ' ' : '');
    } else if (c.k === 'sup') { const e = plain(c.a); out += simple(e) || /^\([^()]*\)$/.test(e) ? `^${e}` : `^(${e})`; }
    else if (c.k === 'frac') { const a = plain(c.a), b = plain(c.b); out += `(${simple(a) ? a : `(${a})`}/${simple(b) ? b : `(${b})`})`; }
    else if (c.k === 'sqrt') out += `sqrt(${plain(c.a)})`;
    else if (c.k === 'group') out += `(${plain(c.a)})`;
    else throw 0;
  }
  return out;
}

const splitAt = (row, t) => { const i = row.indexOf(t); return i < 0 || row.indexOf(t, i + 1) >= 0 ? null : [row.slice(0, i), row.slice(i + 1)]; };
const swap = (row, from, to) => row.map(c => (c === from ? to : typeof c === 'object' ? { ...c, a: swap(c.a, from, to), ...(c.b && { b: swap(c.b, from, to) }) } : c));
const uses = (row, v) => words(row).some(c => c === v || (c.a && uses(c.a, v)) || (c.b && uses(c.b, v)));

function fraction(v) {
  for (let d = 1; d <= 60; d++) { const n = Math.round(v * d); if (Math.abs(v * d - n) < 1e-7) return [n, d]; }
  return null;
}
/** y = mx + c from a straight-line equation such as 2x + 3y = 6. */
function straight(L, R, parse) {
  // Reads both sides as functions of x while y is held at a number.
  const at = (x, y) => {
    const v = side => {
      const p = parse('y=' + plain(swap(side, 'y', { k: 'group', a: [...String(y)] })));
      if ([...(p.letters ?? [])].length) throw 0; // a letter could be any number, so there is no one line
      return p.f(x);
    };
    return v(L) - v(R);
  };
  const c = at(0, 0), a = at(1, 0) - c, b = at(0, 1) - c;
  for (const [x, y] of [[2, 3], [5, 1], [3, 7]]) if (!(Math.abs(at(x, y) - (a * x + b * y + c)) < 1e-6)) return null;
  if (Math.abs(b) < 1e-9) return null;
  const m = fraction(-a / b), k = fraction(-c / b);
  if (!m || !k) return null;
  const f = ([n, d]) => (d === 1 ? `${Math.abs(n)}` : `(${Math.abs(n)}/${d})`);
  const mx = m[0] ? `${m[0] < 0 ? '-' : ''}${m[0] === m[1] || m[0] === -m[1] ? '' : f(m)}x` : '';
  const end = k[0] || !mx ? `${mx ? (k[0] < 0 ? ' - ' : ' + ') : k[0] < 0 ? '-' : ''}${f(k)}` : '';
  return `y = ${mx}${end}`;
}

/** { text, latex, plottable }. parse is the app's parseFormula. */
export function readingOf(tokens, parse) {
  // A big X or Y is only a big X or Y if there is a small one to tell it from.
  const row = treeOf(tokens.map(t => ((t === 'X' && !tokens.includes('x')) || (t === 'Y' && !tokens.includes('y')) ? t.toLowerCase() : t)));
  if (!row?.length) return null;
  const out = { latex: latexOf(row), text: '', plottable: false };
  try { out.text = plain(row); } catch { return out; }
  if (/[<>]/.test(out.text)) return out;
  const ok = s => { try { const p = parse(s); return 'vertical' in p ? Number.isFinite(p.vertical) : typeof p.f(1.3) === 'number'; } catch { return false; } };
  const done = s => { if (!ok(s)) return false; out.text = s; out.plottable = true; out.sliders = [...(parse(s).letters ?? [])]; return true; };
  try {
    const sides = splitAt(row, '=');
    if (!sides) {
      if (row.includes('=')) return out;
      const v = ['x', '\\theta', 't'].find(v => uses(row, v));
      if (v) done('y = ' + plain(swap(row, v, 'x')));
      return out;
    }
    const [L, R] = sides;
    // f(x) = …, g(t) = …
    if (L.length === 4 && /^[a-zA-Z]$/.test(L[0]) && L[1] === '(' && L[3] === ')' && typeof L[2] === 'string') { done(`y = ${plain(swap(R, L[2], 'x'))}`); return out; }
    if (L.length === 1 && L[0] === 'x' && !uses(R, 'x') && !uses(R, 'y')) { done(`x = ${plain(R)}`); return out; }
    if (L.length === 1 && L[0] === 'y' && !uses(R, 'y')) {
      const v = ['x', '\\theta', 't'].find(v => uses(R, v)) ?? 'x';
      done(`y = ${plain(swap(R, v, 'x'))}`); return out;
    }
    if (uses(row, 'y')) { const s = straight(L, R, parse); if (s) done(s); }
  } catch { /* it stays readable, just not plottable */ }
  return out;
}
