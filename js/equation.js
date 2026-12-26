// Typeset equations drawn straight onto the canvas.
// Written the way you would type them: x^2, (a+b)/(2c), sqrt(x+1), a_1, 2 <= x, theta.
// LaTeX from the handwriting reader (\frac{a}{b}, ^{2}, \sqrt{x}) works too.

const SIGNS = {
  Delta: 'Δ', Rightarrow: '⇒', Sigma: 'Σ', alpha: 'α', angle: '∠', approx: '≈', beta: 'β', cap: '∩', cdot: '·', circ: '°', cup: '∪',
  delta: 'δ', div: '÷', epsilon: 'ε', equiv: '≡', gamma: 'γ', ge: '≥', in: '∈', infty: '∞', int: '∫', lambda: 'λ', le: '≤', mp: '∓', mu: 'μ',
  ne: '≠', omega: 'ω', perp: '⊥', phi: 'φ', pi: 'π', pm: '±', prime: '′', rho: 'ρ', rightarrow: '→', sigma: 'σ', sum: '∑', therefore: '∴',
  theta: 'θ', times: '×', triangle: '△',
};
// Words that may be typed without a backslash. Short ones such as "in" and "ge" would clash with letters.
const TYPED = ['Delta', 'Sigma', 'alpha', 'angle', 'approx', 'beta', 'delta', 'gamma', 'infty', 'lambda', 'omega', 'phi', 'pi', 'sigma', 'theta', 'therefore', 'times', 'triangle'];
const FUNCS = ['cosec', 'arcsin', 'arccos', 'arctan', 'asin', 'acos', 'atan', 'sin', 'cos', 'tan', 'sec', 'cot', 'log', 'lim', 'ln', 'exp', 'max', 'min'];
const OVER = ['overline', 'vec', 'hat'];
const BIN = '+-=<>≤≥≠≈≡×÷·±∓→⇒∈∩∪⊥∴';

/** Text to a tree: rows of { k:'ch'|'num'|'fn'|'frac'|'sqrt'|'par'|'group'|'over', …, sup?, sub? }. Throws if it cannot be read. */
export function parseEquation(src) {
  let s = src.replace(/<=/g, '≤').replace(/>=/g, '≥').replace(/!=/g, '≠').replace(/->/g, '→').replace(/\*/g, '×').replace(/√/g, 'sqrt').replace(/²/g, '^2').replace(/³/g, '^3').replace(/−/g, '-'), i = 0;
  const skip = () => { while (/\s/.test(s[i] ?? '')) i++; };
  const eat = c => { skip(); if (s[i] !== c) throw new Error(`Missing “${c}”`); i++; };
  function row(end) {
    const out = [];
    for (skip(); i < s.length && s[i] !== end; skip()) {
      if (s[i] === ')' || s[i] === '}') throw new Error(`“${s[i]}” has no partner`);
      if ('^_'.includes(s[i])) {
        const key = s[i++] === '^' ? 'sup' : 'sub', to = out.at(-1) ?? out[out.push({ k: 'ch', v: '' }) - 1];
        to[key] = arg(); continue;
      }
      if (s[i] === '/' && out.length && !BIN.includes(out.at(-1).v)) {
        i++; const top = out.pop(), below = scripts(atom());
        out.push({ k: 'frac', a: bare(top), b: bare(below) }); continue;
      }
      out.push(atom());
    }
    if (end) eat(end);
    return out;
  }
  const bare = n => ((n.k === 'par' || n.k === 'group') && !n.sup && !n.sub ? n.a : [n]);
  const scripts = n => { for (skip(); '^_'.includes(s[i] || ' '); skip()) { const key = s[i++] === '^' ? 'sup' : 'sub'; n[key] = arg(); } return n; };
  function arg() { skip(); if (s[i] === '-') { i++; return [{ k: 'ch', v: '-' }, ...bare(atom())]; } return bare(atom()); }
  function atom() {
    skip();
    if (i >= s.length) throw new Error('The equation stops too early');
    if (s[i] === '(') { i++; return { k: 'par', a: row(')') }; }
    if (s[i] === '{') { i++; return { k: 'group', a: row('}') }; }
    const num = /^\d+([.,]\d+)?/.exec(s.slice(i));
    if (num) { i += num[0].length; return { k: 'num', v: num[0] }; }
    const slash = s[i] === '\\';
    if (slash) i++;
    if (slash && '{}%'.includes(s[i])) return { k: 'num', v: s[i++] };
    const rest = s.slice(i), name = (slash ? /^[a-zA-Z]+/.exec(rest)?.[0] : null);
    if (name === 'operatorname') { i += name.length; eat('{'); const j = s.indexOf('}', i), v = s.slice(i, j); i = j + 1; return { k: 'fn', v }; }
    const word = list => (slash ? list.find(w => w === name) : list.find(w => rest.startsWith(w)));
    let w;
    if ((w = word(['frac']))) { i += w.length; eat('{'); const a = row('}'); eat('{'); return { k: 'frac', a, b: row('}') }; }
    if ((w = word(['sqrt']))) { i += w.length; return { k: 'sqrt', a: bare(atom()) }; }
    if ((w = word(OVER))) { i += w.length; return { k: 'over', v: w, a: bare(atom()) }; }
    if ((w = word(FUNCS))) { i += w.length; return { k: 'fn', v: w }; }
    if ((w = word(slash ? Object.keys(SIGNS) : TYPED))) { i += w.length; return { k: 'ch', v: SIGNS[w] }; }
    if (slash) throw new Error(`I can't read “\\${name ?? ''}”`);
    return { k: 'ch', v: s[i++] };
  }
  const tree = row();
  if (!tree.length) throw new Error('Nothing written yet');
  return tree;
}

/** The same equation in the form a person would type. */
export function typedForm(src) {
  const back = Object.fromEntries(Object.entries(SIGNS).map(([k, v]) => [v, v]));
  const one = a => (a.length === 1 && ['ch', 'num'].includes(a[0].k) && !a[0].sup && !a[0].sub ? write(a) : `(${write(a)})`);
  function write(row) {
    let out = '';
    for (const n of row) {
      const v = n.k === 'frac' ? `${one(n.a)}/${one(n.b)}` : n.k === 'sqrt' ? `sqrt(${write(n.a)})` : n.k === 'par' ? `(${write(n.a)})`
        : n.k === 'group' ? `{${write(n.a)}}` : n.k === 'over' ? `\\${n.v}(${write(n.a)})` : n.k === 'fn' ? `${n.v}` : '{}'.includes(n.v) && n.v ? `\\${n.v}` : back[n.v] ?? n.v;
      // A fraction next to a letter needs brackets, or typing it back would divide by both.
      const scripts = (n.sub ? `_${one(n.sub)}` : '') + (n.sup ? `^${one(n.sup)}` : '');
      const body = n.k === 'frac' && scripts ? `{${v}}` : v;
      out += n.k === 'ch' && BIN.includes(n.v) && out ? ` ${body} ` : body + scripts + (n.k === 'fn' ? ' ' : '');
    }
    return out.replace(/ +/g, ' ').trim();
  }
  return write(parseEquation(src));
}

// ---------- layout, in units of the font size ----------

let pen;
const face = (size, italic) => `${italic ? 'italic ' : ''}${size}px "Times New Roman", Times, serif`;
function glyph(v, z, italic, pad = 0) {
  pen ??= document.createElement('canvas').getContext('2d');
  pen.font = face(100, italic);
  const w = pen.measureText(v).width / 100 * z;
  return { w: w + 2 * pad * z, up: 0.7 * z, down: 0.21 * z, draw(c, x, y) { c.font = face(z, italic); c.fillText(v, x + pad * z, y); } };
}
const line = (c, w, ...p) => { c.lineWidth = w; c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); };

function side(v, z, up, down, right) {
  const h = up + down, g = glyph(v, z);
  if (h < z * 1.05) return g;
  // Tall brackets are drawn, so they do not get thicker as they stretch.
  const w = 0.34 * z;
  return { w, up, down, draw(c, x, y) {
    const a = right ? x + w * 0.2 : x + w * 0.8, b = right ? x + w * 1.05 : x - w * 0.05;
    c.lineWidth = 0.055 * z; c.beginPath(); c.moveTo(a, y - up); c.quadraticCurveTo(b, y - (up - down) / 2, a, y + down); c.stroke();
  } };
}

function layRow(row, z) {
  const parts = row.map((n, i) => layNode(n, z, row[i - 1], row[i + 1]));
  return {
    w: parts.reduce((s, p) => s + p.w, 0), up: Math.max(0.5 * z, ...parts.map(p => p.up)), down: Math.max(0.05 * z, ...parts.map(p => p.down)),
    draw(c, x, y) { for (const p of parts) { p.draw(c, x, y); x += p.w; } },
  };
}
function layNode(n, z, before, after) {
  let b;
  if (n.k === 'num') b = glyph(n.v, z);
  else if (n.k === 'fn') b = { ...glyph(n.v, z, false, 0.06) };
  else if (n.k === 'ch') {
    const bin = BIN.includes(n.v) && n.v, sign = '+-±∓'.includes(n.v) && n.v && (!before || (before.k === 'ch' && BIN.includes(before.v) && before.v));
    if (n.v === '∑' || n.v === '∫') { const g = glyph(n.v, z * 1.5); b = { ...g, up: z * 0.95, down: z * 0.4, draw: (c, x, y) => g.draw(c, x, y + z * 0.18) }; }
    else b = glyph(n.v === '-' ? '−' : n.v === "'" ? '′' : n.v, z, /[a-zA-Zα-ω]/.test(n.v), bin && !sign && after ? 0.22 : 0.01);
  } else if (n.k === 'frac') {
    const a = layRow(n.a, z * 0.86), d = layRow(n.b, z * 0.86), w = Math.max(a.w, d.w) + 0.24 * z, axis = 0.26 * z, gap = 0.13 * z;
    b = { w: w + 0.12 * z, up: axis + gap + a.down + a.up, down: gap + d.up + d.down - axis, draw(c, x, y) {
      x += 0.06 * z;
      a.draw(c, x + (w - a.w) / 2, y - axis - gap - a.down); d.draw(c, x + (w - d.w) / 2, y - axis + gap + d.up);
      line(c, 0.05 * z, x, y - axis, x + w, y - axis);
    } };
  } else if (n.k === 'sqrt') {
    const a = layRow(n.a, z), up = a.up + 0.16 * z, l = 0.55 * z;
    b = { w: a.w + l + 0.1 * z, up: up + 0.04 * z, down: a.down, draw(c, x, y) {
      line(c, 0.05 * z, x + 0.05 * z, y - up * 0.42, x + 0.16 * z, y - up * 0.5, x + 0.32 * z, y + a.down, x + l - 0.06 * z, y - up, x + l + a.w + 0.06 * z, y - up);
      a.draw(c, x + l, y);
    } };
  } else if (n.k === 'par') {
    const a = layRow(n.a, z), l = side('(', z, a.up, a.down, false), r = side(')', z, a.up, a.down, true);
    b = { w: l.w + a.w + r.w, up: Math.max(l.up, a.up), down: Math.max(l.down, a.down), draw(c, x, y) { l.draw(c, x, y); a.draw(c, x + l.w, y); r.draw(c, x + l.w + a.w, y); } };
  } else if (n.k === 'over') {
    const a = layRow(n.a, z), top = a.up + 0.1 * z;
    b = { ...a, up: top + 0.12 * z, draw(c, x, y) {
      a.draw(c, x, y); const t = y - top, e = x + a.w;
      if (n.v === 'hat') line(c, 0.05 * z, x + a.w * 0.2, t, x + a.w / 2, t - 0.12 * z, x + a.w * 0.8, t);
      else { line(c, 0.05 * z, x, t, e, t); if (n.v === 'vec') line(c, 0.05 * z, e - 0.12 * z, t - 0.09 * z, e, t, e - 0.12 * z, t + 0.09 * z); }
    } };
  } else b = layRow(n.a, z);
  if (!n.sup && !n.sub) return b;
  const p = n.sup && layRow(n.sup, z * 0.7), q = n.sub && layRow(n.sub, z * 0.7), base = b;
  const lift = Math.max(0.36 * z, base.up - 0.28 * z), drop = Math.max(0.18 * z, base.down - 0.05 * z);
  return {
    w: base.w + Math.max(p?.w ?? 0, q?.w ?? 0) + 0.05 * z, up: Math.max(base.up, p ? lift + p.up : 0), down: Math.max(base.down, q ? drop + q.down : 0),
    draw(c, x, y) { base.draw(c, x, y); p?.draw(c, x + base.w + 0.03 * z, y - lift); q?.draw(c, x + base.w + 0.03 * z, y + drop); },
  };
}

const laid = new Map();
function layout(src) {
  if (!laid.has(src)) { let l = null; try { l = layRow(parseEquation(src), 1); } catch { /* drawn as plain text */ } laid.set(src, l); }
  return laid.get(src);
}
export function equationSize(src, size) { const l = layout(src); return l ? { w: l.w * size + 4, h: (l.up + l.down) * size + 4 } : { w: 100, h: size }; }

/** item: { src, c, size, x, y } */
export function drawEquation(c, it) {
  const l = layout(it.src);
  c.save();
  c.fillStyle = c.strokeStyle = it.c; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.lineCap = c.lineJoin = 'round';
  if (!l) { c.font = face(it.size); c.fillText(it.src, it.x, it.y + it.size); }
  else {
    c.translate(it.x + 2, it.y + 2); c.scale(it.size / 100, it.size / 100);
    // Browsers refuse fonts of one pixel, so the layout is made again at a workable size.
    big(it.src).draw(c, 0, l.up * 100);
  }
  c.restore();
}
const large = new Map();
function big(src) { if (!large.has(src)) large.set(src, layRow(parseEquation(src), 100)); return large.get(src); }
