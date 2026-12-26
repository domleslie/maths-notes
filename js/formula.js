// Reads formulas the way they are written on a board: 2x^2 - 3x, 2sin x, |x-1|, √x.

const FUNCS = {
  sin: 1, cos: 1, tan: 1, asin: 2, acos: 2, atan: 2,
  sqrt: Math.sqrt, abs: Math.abs, ln: Math.log, log: Math.log10, exp: Math.exp,
};
// Single letters that stand for numbers with a slider, as in y = ax² + bx + c.
const LETTERS = ['a', 'b', 'c', 'd', 'h', 'k', 'm', 'n', 'p', 'q'];
const NAMES = ['asin', 'acos', 'atan', 'sqrt', 'sin', 'cos', 'tan', 'abs', 'exp', 'log', 'ln', 'pi', 'x', 'e', ...LETTERS];

function tokens(src) {
  const s = src.toLowerCase().replace(/[−–]/g, '-').replace(/[×·]/g, '*').replace(/÷/g, '/')
    .replace(/²/g, '^2').replace(/³/g, '^3').replace(/√/g, 'sqrt').replace(/π/g, 'pi').replace(/,/g, '.');
  const out = [];
  for (let i = 0; i < s.length;) {
    if (/\s/.test(s[i])) { i++; continue; }
    const num = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i));
    if (num) { out.push({ n: +num[0] }); i += num[0].length; continue; }
    if ('+-*/^()|'.includes(s[i])) { out.push({ op: s[i++] }); continue; }
    const name = NAMES.find(n => s.startsWith(n, i));
    if (!name) throw new Error(`I can't read “${s[i]}”`);
    out.push({ id: name }); i += name.length;
  }
  return out;
}

/**
 * Returns { f, letters } for y = f(x), or { vertical, letters } for x = a number.
 * `values` holds the number for each letter and is read as the curve is drawn.
 */
export function parseFormula(src, degrees = false, values = {}) {
  let text = src.trim();
  const side = /^\s*(y|f\s*\(\s*x\s*\)|x)\s*=/i.exec(text);
  const vertical = side && /^x$/i.test(side[1]);
  if (side) text = text.slice(side[0].length);
  const t = tokens(text);
  if (!t.length) throw new Error('Nothing to plot yet');
  let i = 0, bars = 0;
  const op = o => t[i] && t[i].op === o;
  const need = o => { if (!op(o)) throw new Error(`Missing “${o}”`); i++; };
  const isFunc = k => k && k.id in FUNCS;
  const startsFactor = () => t[i] && ('n' in t[i] || t[i].id || op('(') || (op('|') && !bars));

  function sum() {
    let a = product();
    while (op('+') || op('-')) {
      const plus = t[i++].op === '+', l = a, r = product();
      a = plus ? x => l(x) + r(x) : x => l(x) - r(x);
    }
    return a;
  }
  function product() {
    let a = signed();
    for (;;) {
      const l = a;
      if (op('*')) { i++; const r = signed(); a = x => l(x) * r(x); }
      else if (op('/')) { i++; const r = signed(); a = x => l(x) / r(x); }
      else if (startsFactor()) { const r = power(); a = x => l(x) * r(x); }
      else return a;
    }
  }
  function signed() {
    if (op('-')) { i++; const a = signed(); return x => -a(x); }
    if (op('+')) { i++; return signed(); }
    return power();
  }
  function power() {
    const a = atom();
    if (!op('^')) return a;
    i++;
    const b = signed();
    return x => a(x) ** b(x);
  }
  function atom() {
    const k = t[i++];
    if (!k) throw new Error('The formula stops too early');
    if ('n' in k) return () => k.n;
    if (k.op === '(') { const saved = bars; bars = 0; const a = sum(); bars = saved; need(')'); return a; }
    if (k.op === '|') { bars++; const a = sum(); need('|'); bars--; return x => Math.abs(a(x)); }
    if (k.id === 'x') return x => x;
    if (LETTERS.includes(k.id)) return () => values[k.id] ?? 1;
    if (k.id === 'pi') return () => Math.PI;
    if (k.id === 'e') return () => Math.E;
    if (isFunc(k)) return call(k.id);
    throw new Error(`“${k.op}” is in an odd place`);
  }
  function call(name) {
    let pow = null;
    if (op('^')) { i++; pow = atom(); }          // sin^2 x
    let arg;
    if (op('(')) arg = atom();
    else {                                        // sin 2x takes everything up to + - * / or another function
      arg = signed();
      while (startsFactor() && !isFunc(t[i])) { const l = arg, r = power(); arg = x => l(x) * r(x); }
    }
    const k = degrees ? Math.PI / 180 : 1, kind = FUNCS[name];
    const g = kind === 1 ? v => Math[name](v * k) : kind === 2 ? v => Math[name](v) / k : kind;
    return pow ? x => g(arg(x)) ** pow(x) : x => g(arg(x));
  }

  const f = sum();
  if (i < t.length) throw new Error(`“${t[i].op ?? t[i].id ?? t[i].n}” is in an odd place`);
  const letters = [...new Set(t.map(k => k.id).filter(id => LETTERS.includes(id)))];
  if (!vertical) return { f, letters };
  if (t.some(k => k.id === 'x')) throw new Error('Use a number after x =');
  return { vertical: f(0), letters };
}
