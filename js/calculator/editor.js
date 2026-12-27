/* fx-991ZA PLUS II simulator — expression editor, parser, evaluator, renderer */
(function (G) {
'use strict';
const K = G.CasioMath;
const { err } = K;

// ================================================================ token table
// kinds: dig op pre post fn atom lp rp sep eq colon lfrac E
const T = {};
function def(kind, list, disp) { for (const v of list) T[v] = { kind, disp: disp && disp[v] !== undefined ? disp[v] : v }; }
def('dig', ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '.']);
def('dig', ['hA', 'hB', 'hC', 'hD', 'hE', 'hF'], { hA: 'A', hB: 'B', hC: 'C', hD: 'D', hE: 'E', hF: 'F' });
def('op', ['+', '-', '*', '/', 'divR', 'nPr', 'nCr', 'dot', 'angle', 'and', 'or', 'xor', 'xnor'],
  { '-': '−', '*': '×', '/': '÷', divR: '÷R', nPr: 'P', nCr: 'C', dot: '•', angle: '∠', and: ' and ', or: ' or ', xor: ' xor ', xnor: ' xnor ' });
def('pre', ['neg', 'bd', 'bh', 'bb', 'bo'], { neg: '−', bd: 'd', bh: 'h', bb: 'b', bo: 'o' });
def('post', ['²', '³', '⁻¹', '!', '%', '°', 'drgD', 'drgR', 'drgG', 'x̂', 'ŷ', 'x̂1', 'x̂2', 'toPolar', 'toRect'],
  { drgD: '°', drgR: 'ʳ', drgG: 'ᵍ', 'x̂1': 'x̂₁', 'x̂2': 'x̂₂', toPolar: '▶r∠θ', toRect: '▶a+bi' });
def('fn', ['sin(', 'cos(', 'tan(', 'sin⁻¹(', 'cos⁻¹(', 'tan⁻¹(', 'sinh(', 'cosh(', 'tanh(', 'sinh⁻¹(', 'cosh⁻¹(', 'tanh⁻¹(',
  'log(', 'ln(', '√(', '∛(', 'Abs(', 'Pol(', 'Rec(', 'Rnd(', 'GCD(', 'LCM(', 'RanInt#(', 'det(', 'Trn(', 'arg(', 'Conjg(',
  'Not(', 'Neg(', '10^(', 'e^(', '∫(', 'd/dx(', 'Σ(', '^(', 'ˣ√(']);
def('atom', ['Ans', 'PreAns', 'π', 'e', 'i', 'Ran#', 'vA', 'vB', 'vC', 'vD', 'vE', 'vF', 'vX', 'vY', 'vM',
  'MatA', 'MatB', 'MatC', 'MatAns', 'VctA', 'VctB', 'VctC', 'VctAns',
  'n', 'x̄', 'σx', 'sx', 'ȳ', 'σy', 'sy', 'Σx', 'Σx²', 'Σy', 'Σy²', 'Σxy', 'Σx³', 'Σx²y', 'Σx⁴',
  'minX', 'maxX', 'minY', 'maxY', 'Q1', 'med', 'Q3', 'stA', 'stB', 'stC', 'r'],
  { vA: 'A', vB: 'B', vC: 'C', vD: 'D', vE: 'E', vF: 'F', vX: 'X', vY: 'Y', vM: 'M', stA: 'A', stB: 'B', stC: 'C', 'Ran#': 'Ran#',
    minX: 'minX', maxX: 'maxX', minY: 'minY', maxY: 'maxY', Q1: 'Q₁', Q3: 'Q₃', 'σx': 'σx', 'σy': 'σy' });
def('lp', ['(']); def('rp', [')']); def('sep', [';']); def('eq', ['=']); def('colon', [':']); def('lfrac', ['⌟']); def('E', ['E']);
const tokInfo = (it) => (it.v === 'const' ? { kind: 'atom', disp: K.CONSTS[it.id - 1][0] } : it.v === 'conv' ? { kind: 'post', disp: K.CONVS[it.id - 1][0] } : T[it.v]);

// ================================================================ editor model
const SLOTS = { frac: 2, mixed: 3, sqrt: 1, cbrt: 1, root: 2, pow: 1, tenpow: 1, epow: 1, logb: 2, abs: 1, int: 3, diff: 2, sum: 3, exp10: 1 };
const tok = (v, extra) => Object.assign({ v }, extra || {});
const tpl = (k) => ({ k, s: Array.from({ length: SLOTS[k] }, () => []) });
const clone = (x) => JSON.parse(JSON.stringify(x));

class Editor {
  constructor() { this.root = []; this.path = []; this.i = 0; this.wrap = false; }
  clear() { this.root = []; this.path = []; this.i = 0; this.wrap = false; }
  list(path) { let l = this.root; for (const [ii, si] of (path || this.path)) l = l[ii].s[si]; return l; }
  get empty() { return this.root.length === 0; }
  setRoot(items, atStart) { this.root = items; this.path = []; this.i = atStart ? 0 : items.length; }
  insert(item) {
    const l = this.list();
    if (this.wrap && item.s) { this.wrapInsert(item); return; }
    l.splice(this.i, 0, item); this.i++;
  }
  insertMany(items) { for (const it of items) this.insert(it); }
  // insert a template, moving cursor into its first slot (or slot `slot`)
  insertTpl(k, opts) {
    opts = opts || {};
    const t = tpl(k);
    const l = this.list();
    if (this.wrap) { this.wrapInsert(t); return; }
    if (opts.pullNumber) {
      // pull preceding digits into the first slot (Casio fraction behaviour)
      let j = this.i;
      while (j > 0 && !l[j - 1].s && T[l[j - 1].v] && T[l[j - 1].v].kind === 'dig') j--;
      if (j < this.i) { t.s[0] = l.splice(j, this.i - j); this.i = j; }
    }
    l.splice(this.i, 0, t);
    let slot = opts.slot !== undefined ? opts.slot : 0;
    if (opts.pullNumber && t.s[0].length) slot = 1;
    this.path = this.path.concat([[this.i, slot]]);
    this.i = 0;
  }
  // SHIFT INS: wrap the operand to the right of the cursor into the template's main slot
  wrapInsert(t) {
    this.wrap = false;
    const l = this.list();
    let j = this.i;
    if (j < l.length) {
      const it = l[j];
      if (it.s) j++;
      else if (T[it.v] && T[it.v].kind === 'dig') { while (j < l.length && !l[j].s && T[l[j].v] && T[l[j].v].kind === 'dig') j++; }
      else if (it.v === '(' || (T[it.v] && T[it.v].kind === 'fn')) {
        let depth = 0;
        for (; j < l.length; j++) {
          const v = l[j].v; if (l[j].s) continue;
          if (v === '(' || (T[v] && T[v].kind === 'fn')) depth++;
          else if (v === ')') { depth--; if (depth === 0) { j++; break; } }
        }
      } else if (T[it.v] && T[it.v].kind === 'atom') j++;
    }
    const target = { sqrt: 0, cbrt: 0, abs: 0, frac: 0, root: 1, logb: 1, pow: 0, tenpow: 0, epow: 0, mixed: 0, int: 0, diff: 0, sum: 0, exp10: 0 }[t.k] || 0;
    t.s[target] = l.splice(this.i, j - this.i);
    l.splice(this.i, 0, t);
    this.path = this.path.concat([[this.i, target]]);
    this.i = t.s[target].length;
  }
  right() {
    const l = this.list();
    if (this.i < l.length) {
      const it = l[this.i];
      if (it.s) { this.path = this.path.concat([[this.i, 0]]); this.i = 0; } else this.i++;
      return;
    }
    if (!this.path.length) { this.i = 0; return; } // wrap around
    const p = this.path.slice(); const [ii, si] = p.pop();
    const parent = this.list(p)[ii];
    if (si + 1 < parent.s.length) { this.path = p.concat([[ii, si + 1]]); this.i = 0; } else { this.path = p; this.i = ii + 1; }
  }
  left() {
    const l = this.list();
    if (this.i > 0) {
      const it = l[this.i - 1];
      if (it.s) { const last = it.s.length - 1; this.path = this.path.concat([[this.i - 1, last]]); this.i = it.s[last].length; } else this.i--;
      return;
    }
    if (!this.path.length) { this.i = l.length; return; }
    const p = this.path.slice(); const [ii, si] = p.pop();
    const parent = this.list(p)[ii];
    if (si > 0) { this.path = p.concat([[ii, si - 1]]); this.i = parent.s[si - 1].length; } else { this.path = p; this.i = ii; }
  }
  vert(dir) {
    // move between numerator/denominator (and integral/sum limits)
    for (let d = this.path.length - 1; d >= 0; d--) {
      const p = this.path.slice(0, d); const [ii, si] = this.path[d];
      const t = this.list(p)[ii];
      const map = { frac: { 0: [null, 1], 1: [0, null] }, mixed: { 1: [null, 2], 2: [1, null] }, int: { 2: [null, 1], 1: [2, null], 0: [2, 1] }, sum: { 2: [null, 1], 1: [2, null], 0: [2, 1] } }[t.k];
      if (!map || !map[si]) continue;
      const to = map[si][dir < 0 ? 0 : 1];
      if (to === null || to === undefined) continue;
      this.path = p.concat([[ii, to]]); this.i = Math.min(this.i, t.s[to].length);
      return true;
    }
    return false;
  }
  del() {
    const l = this.list();
    if (this.i > 0) {
      const it = l[this.i - 1];
      if (it.s && !it.s.every((s) => s.length === 0)) {
        // step into the template from the right instead of destroying its contents
        this.left(); this.delInside(); return;
      }
      l.splice(this.i - 1, 1); this.i--; return;
    }
    if (!this.path.length) return;
    // at start of a slot: if template empty -> remove it, otherwise unwrap the slot content
    const p = this.path.slice(); const [ii] = p.pop();
    const parentList = this.list(p), t = parentList[ii];
    const content = [].concat(...t.s);
    parentList.splice(ii, 1, ...content);
    this.path = p; this.i = ii;
  }
  delInside() {
    // cursor now at end of last slot; delete last char there if any
    const l = this.list();
    if (this.i > 0 && !l[this.i - 1].s) { l.splice(this.i - 1, 1); this.i--; }
  }
}

// ================================================================ lexer
function lex(list, ctx) {
  const out = [];
  const isDig = (it) => !it.s && T[it.v] && T[it.v].kind === 'dig' && (ctx.baseN || it.v[0] !== 'h');
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    if (it.s) { out.push({ t: 'tpl', it }); continue; }
    if (isDig(it)) {
      let s = '';
      while (i < list.length && isDig(list[i])) { s += list[i].v; i++; }
      let exp = null;
      // line-mode exponent: E [neg|-] digits
      if (i < list.length && !list[i].s && list[i].v === 'E') {
        let j = i + 1, sg = '';
        if (j < list.length && !list[j].s && (list[j].v === 'neg' || list[j].v === '-')) { sg = '-'; j++; }
        let ds = '';
        while (j < list.length && !list[j].s && /^[0-9]$/.test(list[j].v)) { ds += list[j].v; j++; }
        if (!ds) throw err('Syntax');
        exp = parseInt(sg + ds, 10); i = j;
      }
      i--;
      out.push({ t: 'num', s, exp });
      continue;
    }
    if (it.v === 'E') {
      // E without mantissa → 1E..
      let j = i + 1, sg = '', ds = '';
      if (j < list.length && !list[j].s && (list[j].v === 'neg' || list[j].v === '-')) { sg = '-'; j++; }
      while (j < list.length && !list[j].s && /^[0-9]$/.test(list[j].v)) { ds += list[j].v; j++; }
      if (!ds) throw err('Syntax');
      out.push({ t: 'num', s: '1', exp: parseInt(sg + ds, 10) }); i = j - 1; continue;
    }
    const info = tokInfo(it);
    if (!info) throw err('Syntax');
    out.push({ t: info.kind, v: it.v, it });
  }
  return out;
}

// ================================================================ parser
const STARTS = new Set(['num', 'atom', 'lp', 'fn', 'tpl', 'pre']);
function parseList(list, ctx) {
  const toks = lex(list, ctx);
  const P = new Parser(toks, ctx);
  const node = P.statements();
  return node;
}
class Parser {
  constructor(toks, ctx) { this.t = toks; this.p = 0; this.ctx = ctx; }
  peek(o) { return this.t[this.p + (o || 0)]; }
  next() { return this.t[this.p++]; }
  atEnd() { return this.p >= this.t.length; }
  isOp(v) { const k = this.peek(); return k && k.t === 'op' && k.v === v; }
  statements() {
    const list = [this.relation()];
    while (!this.atEnd() && this.peek().t === 'colon') { this.next(); list.push(this.relation()); }
    if (!this.atEnd()) throw err('Syntax');
    return list.length === 1 ? list[0] : { n: 'multi', list };
  }
  relation() {
    const a = this.expr();
    if (!this.atEnd() && this.peek().t === 'eq') { this.next(); const b = this.expr(); return { n: 'eq', a, b }; }
    return a;
  }
  expr() { return this.logicOr(); }
  logicOr() {
    let a = this.logicAnd();
    while (this.isOp('or') || this.isOp('xor') || this.isOp('xnor')) { const op = this.next().v; a = { n: 'bin', op, a, b: this.logicAnd() }; }
    return a;
  }
  logicAnd() {
    let a = this.add();
    while (this.isOp('and')) { this.next(); a = { n: 'bin', op: 'and', a, b: this.add() }; }
    return a;
  }
  add() {
    let a = this.mul();
    while (this.isOp('+') || this.isOp('-')) { const op = this.next().v; a = { n: 'bin', op, a, b: this.mul() }; }
    return a;
  }
  mul() {
    let a = this.dot();
    while (this.isOp('*') || this.isOp('/') || this.isOp('divR')) { const op = this.next().v; a = { n: 'bin', op, a, b: this.dot() }; }
    return a;
  }
  dot() {
    let a = this.perm();
    while (this.isOp('dot')) { this.next(); a = { n: 'bin', op: 'dot', a, b: this.perm() }; }
    return a;
  }
  perm() {
    let a = this.implied();
    while (this.isOp('nPr') || this.isOp('nCr') || this.isOp('angle')) { const op = this.next().v; a = { n: 'bin', op, a, b: this.implied() }; }
    return a;
  }
  implied() {
    let a = this.unary();
    while (!this.atEnd() && STARTS.has(this.peek().t) && !(this.peek().t === 'pre' && this.peek().v === 'neg') && !(this.peek().t === 'tpl' && (this.peek().it.k === 'pow' || this.peek().it.k === 'exp10'))) {
      a = { n: 'bin', op: 'imul', a, b: this.unary() };
    }
    return a;
  }
  unary() {
    const k = this.peek();
    if (!k) throw err('Syntax');
    if ((k.t === 'pre' && k.v === 'neg') || (k.t === 'op' && k.v === '-')) { this.next(); return { n: 'neg', a: this.unary() }; }
    if (k.t === 'op' && k.v === '+') { this.next(); return this.unary(); }
    return this.power();
  }
  power() {
    let a = this.postfix();
    for (;;) {
      const k = this.peek();
      if (!k) break;
      if (k.t === 'fn' && k.v === '^(') { this.next(); const b = this.parenTail(); a = { n: 'pow', a, b }; a = this.postOps(a); continue; }
      if (k.t === 'fn' && k.v === 'ˣ√(') { this.next(); const b = this.parenTail(); a = { n: 'root', idx: a, a: b }; a = this.postOps(a); continue; }
      if (k.t === 'lfrac') {
        this.next(); const b = this.postfix();
        if (this.peek() && this.peek().t === 'lfrac') { this.next(); const c = this.postfix(); a = { n: 'mixed', w: a, a: b, b: c }; }
        else a = { n: 'frac', a, b };
        continue;
      }
      break;
    }
    return a;
  }
  parenTail() {
    const e = this.expr();
    if (!this.atEnd() && this.peek().t === 'rp') this.next();
    else if (!this.atEnd()) throw err('Syntax');
    return e;
  }
  postfix() { return this.postOps(this.primary()); }
  postOps(a) {
    for (;;) {
      const k = this.peek();
      if (!k) break;
      if (k.t === 'post') {
        this.next();
        if (k.v === '°') a = this.dms(a);
        else if (k.v === 'conv') a = { n: 'conv', id: k.it.id, a };
        else a = { n: 'post', op: k.v, a };
        continue;
      }
      if (k.t === 'tpl' && k.it.k === 'pow') { this.next(); a = { n: 'pow', a, b: sub(k.it.s[0], this.ctx) }; continue; }
      if (k.t === 'tpl' && k.it.k === 'exp10') { this.next(); a = { n: 'e10', a, b: sub(k.it.s[0], this.ctx) }; continue; }
      break;
    }
    return a;
  }
  dms(a) {
    // a° [b° [c°]]
    const parts = [a];
    for (let n = 0; n < 2; n++) {
      const k0 = this.peek(), k1 = this.peek(1);
      if (k0 && k1 && (k0.t === 'num') && k1.t === 'post' && k1.v === '°') {
        this.next(); this.next(); parts.push({ n: 'num', tok: k0 });
      } else break;
    }
    return { n: 'dms', parts };
  }
  primary() {
    const k = this.next();
    if (!k) throw err('Syntax');
    switch (k.t) {
      case 'num': return { n: 'num', tok: k };
      case 'atom': return { n: 'atom', v: k.v, it: k.it };
      case 'pre': {
        // base prefix: next must be a number
        const nx = this.next();
        if (!nx || nx.t !== 'num') throw err('Syntax');
        return { n: 'num', tok: nx, base: { bd: 10, bh: 16, bb: 2, bo: 8 }[k.v] };
      }
      case 'lp': return { n: 'paren', a: this.parenTail() };
      case 'fn': {
        if (k.v === '^(' || k.v === 'ˣ√(') throw err('Syntax');
        const args = [];
        if (!this.atEnd() && this.peek().t !== 'rp') {
          args.push(this.expr());
          while (!this.atEnd() && this.peek().t === 'sep') { this.next(); args.push(this.expr()); }
        }
        if (!this.atEnd() && this.peek().t === 'rp') this.next();
        else if (!this.atEnd()) throw err('Syntax');
        return { n: 'fn', f: k.v, args };
      }
      case 'tpl': {
        const it = k.it, s = (i) => sub(it.s[i], this.ctx);
        switch (it.k) {
          case 'frac': return { n: 'frac', a: s(0), b: s(1) };
          case 'mixed': return { n: 'mixed', w: s(0), a: s(1), b: s(2) };
          case 'sqrt': return { n: 'fn', f: '√(', args: [s(0)] };
          case 'cbrt': return { n: 'fn', f: '∛(', args: [s(0)] };
          case 'root': return { n: 'root', idx: s(0), a: s(1) };
          case 'tenpow': return { n: 'fn', f: '10^(', args: [s(0)] };
          case 'epow': return { n: 'fn', f: 'e^(', args: [s(0)] };
          case 'logb': return { n: 'fn', f: 'log(', args: [s(0), s(1)] };
          case 'abs': return { n: 'fn', f: 'Abs(', args: [s(0)] };
          case 'int': return { n: 'fn', f: '∫(', args: [s(0), s(1), s(2)] };
          case 'diff': return { n: 'fn', f: 'd/dx(', args: [s(0), s(1)] };
          case 'sum': return { n: 'fn', f: 'Σ(', args: [s(0), s(1), s(2)] };
          case 'exp10': return { n: 'e10', a: null, b: s(0) };
          default: throw err('Syntax');
        }
      }
      default: throw err('Syntax');
    }
  }
}
function sub(list, ctx) {
  if (!list.length) throw err('Syntax');
  const P = new Parser(lex(list, ctx), ctx);
  const e = P.expr();
  if (!P.atEnd()) throw err('Syntax');
  return e;
}

// ================================================================ evaluator
const BASE_RANGE = { 2: [-32768, 32767], 8: [-2147483648, 2147483647], 10: [-2147483648, 2147483647], 16: [-2147483648, 2147483647] };
function bnCheck(v, ctx) {
  const [lo, hi] = BASE_RANGE[ctx.base];
  if (!Number.isFinite(v) || v < lo || v > hi) throw err('Math');
  return K.RQ(v);
}
function parseBaseLiteral(s, base, ctx) {
  const digs = s.replace(/h/g, '');
  if (s.indexOf('.') >= 0) throw err('Syntax');
  const valid = { 2: /^[01]+$/, 8: /^[0-7]+$/, 10: /^[0-9]+$/, 16: /^[0-9A-F]+$/ }[base];
  if (!valid.test(digs)) throw err('Syntax');
  let v = parseInt(digs, base);
  if (base === 10) { if (v > 2147483647) throw err('Math'); return v; }
  const bits = base === 2 ? 16 : 32;
  if (base === 2 && digs.length > 16) throw err('Math');
  if (v >= 2 ** bits) throw err('Math');
  if (v >= 2 ** (bits - 1)) v -= 2 ** bits;
  return v;
}

function ev(node, ctx) {
  ctx.steps = (ctx.steps || 0) + 1;
  if (ctx.steps > 3e6) throw err('TimeOut');
  switch (node.n) {
    case 'multi': { let r; for (const s of node.list) { r = ev(s, ctx); ctx.onStatement && ctx.onStatement(r); } return r; }
    case 'eq': throw err('Syntax');
    case 'num': {
      const tk = node.tok;
      if (ctx.baseN) return bnCheck(parseBaseLiteral(tk.s, node.base || ctx.base, ctx), ctx);
      if (node.base) throw err('Syntax');
      const parts = tk.s.split('.');
      if (parts.length > 2 || tk.s === '.') throw err('Syntax');
      return K.rfromLiteral(parts[0], parts[1] || '', tk.exp || 0);
    }
    case 'paren': return ev(node.a, ctx);
    case 'atom': return atom(node, ctx);
    case 'neg': {
      const a = ev(node.a, ctx);
      if (ctx.baseN) return bnCheck(-a.v, ctx);
      return negate(a);
    }
    case 'bin': return binop(node.op, ev(node.a, ctx), ev(node.b, ctx), ctx);
    case 'post': return postop(node.op, ev(node.a, ctx), ctx);
    case 'pow': return power(ev(node.a, ctx), ev(node.b, ctx), ctx);
    case 'root': { noBase(ctx); const idx = real(ev(node.idx, ctx)), a = ev(node.a, ctx); return K.rroot(idx, real(a)); }
    case 'e10': {
      noBase(ctx);
      const e = real(ev(node.b, ctx));
      const p = K.rten(e);
      return node.a ? binop('*', ev(node.a, ctx), p, ctx) : p;
    }
    case 'frac': {
      noBase(ctx);
      return binop('/', ev(node.a, ctx), ev(node.b, ctx), ctx);
    }
    case 'mixed': {
      noBase(ctx);
      const w = real(ev(node.w, ctx)), a = real(ev(node.a, ctx)), b = real(ev(node.b, ctx));
      const f = K.rdiv(a, b);
      return w.v < 0 ? K.rsub(w, f) : K.radd(w, f);
    }
    case 'dms': {
      noBase(ctx);
      let v = K.R0(); const divs = [1, 60, 3600];
      node.parts.forEach((p, i) => { v = K.radd(v, K.rdiv(real(p.n ? ev(p, ctx) : p), K.RQ(divs[i]))); });
      return v;
    }
    case 'conv': return K.applyConv(node.id, real(ev(node.a, ctx)));
    case 'fn': return fn(node, ctx);
  }
  throw err('Syntax');
}
function noBase(ctx) { if (ctx.baseN) throw err('Syntax'); }
function real(a) {
  if (!a) throw err('Syntax');
  if (a.T === 'R') return a;
  if (a.T === 'C') { if (K.cIsReal(a)) return a.re; throw err('Math'); }
  if (a.T === 'pair' || a.T === 'qr') return a.a || a.q;
  throw err('Dimension');
}
function negate(a) {
  switch (a.T) {
    case 'R': return K.rneg(a);
    case 'C': return K.cneg(a);
    case 'M': return K.mscale(a, K.RQ(-1));
    case 'V': return K.V(a.a.map(K.rneg));
  }
  throw err('Syntax');
}
function atom(node, ctx) {
  const v = node.v;
  if (v === 'const') { noBase(ctx); return K.litFromString(K.CONSTS[node.it.id - 1][2]); }
  if (v[0] === 'v' && v.length === 2) { const r = ctx.vars[v[1]]; return ctx.baseN ? bnCheck(Math.trunc(r.v), ctx) : r; }
  switch (v) {
    case 'Ans': return ctx.baseN && ctx.ans.T === 'R' ? bnCheck(Math.trunc(ctx.ans.v), ctx) : ctx.ans;
    case 'PreAns': return ctx.preAns;
    case 'π': noBase(ctx); return K.RX({ a: K.Q0, c: K.Q1, k: -1 });
    case 'e': noBase(ctx); return K.RN(Math.E);
    case 'i': if (!ctx.cmplx) throw err('Syntax'); return K.C(K.R0(), K.R1());
    case 'Ran#': noBase(ctx); return K.RQ(Math.floor(Math.random() * 1000), 1000);
    case 'MatA': case 'MatB': case 'MatC': case 'MatAns': {
      const m = ctx.mats[v.slice(3)]; if (!m) throw err('Dimension'); return m;
    }
    case 'VctA': case 'VctB': case 'VctC': case 'VctAns': {
      const m = ctx.vcts[v.slice(3)]; if (!m) throw err('Dimension'); return m;
    }
  }
  // statistics
  if (!ctx.stat) throw err('Syntax');
  const st = ctx.stat();
  return st.get(v);
}
function cmplxify(a, b, ctx) { return ctx.cmplx || a.T === 'C' || b.T === 'C'; }
function binop(op, a, b, ctx) {
  if (ctx.baseN) {
    const x = a.v, y = b.v;
    switch (op) {
      case '+': return bnCheck(x + y, ctx);
      case '-': return bnCheck(x - y, ctx);
      case '*': case 'imul': return bnCheck(x * y, ctx);
      case '/': if (y === 0) throw err('Math'); return bnCheck(Math.trunc(x / y), ctx);
      case 'and': return bnCheck(bnWrap(x & y, ctx), ctx);
      case 'or': return bnCheck(bnWrap(x | y, ctx), ctx);
      case 'xor': return bnCheck(bnWrap(x ^ y, ctx), ctx);
      case 'xnor': return bnCheck(bnWrap(~(x ^ y), ctx), ctx);
    }
    throw err('Syntax');
  }
  if (['and', 'or', 'xor', 'xnor'].includes(op)) throw err('Syntax');
  // matrices / vectors
  if (a.T === 'M' || b.T === 'M' || a.T === 'V' || b.T === 'V') return linop(op, a, b);
  if (a.T === 'pair' || b.T === 'pair' || a.T === 'qr' || b.T === 'qr') throw err('Syntax');
  switch (op) {
    case 'nPr': return K.rperm(real(a), real(b));
    case 'nCr': return K.rcomb(real(a), real(b));
    case 'divR': { if (ctx.nested) throw err('Syntax'); const r = K.rdivRem(real(a), real(b)); return { T: 'qr', q: r.q, r: r.r }; }
    case 'angle': {
      if (!ctx.cmplx) throw err('Syntax');
      return K.cpolar(real(a), real(b), ctx.ang);
    }
    case 'dot': throw err('Syntax');
  }
  if (cmplxify(a, b, ctx)) {
    const A = K.toC(a), B = K.toC(b);
    switch (op) {
      case '+': return K.cadd(A, B); case '-': return K.csub(A, B);
      case '*': case 'imul': return K.cmul(A, B); case '/': return K.cdiv(A, B);
    }
  }
  switch (op) {
    case '+': return K.radd(a, b); case '-': return K.rsub(a, b);
    case '*': case 'imul': return K.rmul(a, b); case '/': return K.rdiv(a, b);
  }
  throw err('Syntax');
}
function bnWrap(v, ctx) {
  if (ctx.base === 2) { v &= 0xffff; if (v >= 0x8000) v -= 0x10000; }
  return v;
}
function linop(op, a, b) {
  const t = a.T + b.T;
  switch (op) {
    case '+': case '-':
      if (t === 'MM') return K.madd(a, b, op === '-');
      if (t === 'VV') return K.vadd(a, b, op === '-');
      throw err('Dimension');
    case '*': case 'imul':
      if (t === 'MM') return K.mmul(a, b);
      if (t === 'RM') return K.mscale(b, a);
      if (t === 'MR') return K.mscale(a, b);
      if (t === 'VV') return K.vcross(a, b);
      if (t === 'RV') return K.V(b.a.map((x) => K.rmul(x, a)));
      if (t === 'VR') return K.V(a.a.map((x) => K.rmul(x, b)));
      if (t === 'MV') {
        // matrix × column vector
        const col = K.M(b.a.map((x) => [x]));
        const r = K.mmul(a, col);
        return K.V(r.a.map((row) => row[0]));
      }
      throw err('Dimension');
    case '/':
      if (t === 'MR') return K.mscale(a, K.rdiv(K.R1(), b));
      if (t === 'VR') return K.V(a.a.map((x) => K.rdiv(x, b)));
      throw err('Dimension');
    case 'dot':
      if (t === 'VV') return K.vdot(a, b);
      throw err('Dimension');
  }
  throw err('Syntax');
}
function power(a, b, ctx) {
  noBase(ctx);
  if (a.T === 'M') {
    const n = real(b); if (!K.isInt(n) || n.v < 0) throw err('Math');
    let r = a; for (let i = 1; i < n.v; i++) r = K.mmul(r, a);
    if (n.v === 0) throw err('Math');
    return r;
  }
  if (a.T === 'C' || b.T === 'C') {
    const n = real(b);
    if (!K.isInt(n)) throw err('Math');
    return K.cpowInt(K.toC(a), n.v);
  }
  if (ctx.cmplx && a.v < 0 && !K.isInt(b)) {
    const q = K.ratOf(b);
    if (q && q.d === 2n) return K.cpowInt(K.csqrt(K.toC(a)), Number(q.n));
  }
  return K.rpow(real(a), real(b));
}
function postop(op, a, ctx) {
  if (ctx.baseN) throw err('Syntax');
  if (a.T === 'M') {
    switch (op) {
      case '²': return K.mmul(a, a); case '³': return K.mmul(K.mmul(a, a), a);
      case '⁻¹': return K.minv(a);
    }
    throw err('Dimension');
  }
  if (a.T === 'V') throw err('Dimension');
  if (a.T === 'C') {
    switch (op) {
      case '²': return K.cmul(a, a); case '³': return K.cmul(K.cmul(a, a), a);
      case '⁻¹': return K.cdiv(K.C(K.R1(), K.R0()), a);
      case 'toPolar': a.polar = true; return Object.assign(K.C(a.re, a.im), { form: 'polar' });
      case 'toRect': return Object.assign(K.C(a.re, a.im), { form: 'rect' });
    }
    if (K.cIsReal(a)) a = a.re; else throw err('Math');
  }
  switch (op) {
    case 'toPolar': return Object.assign(K.toC(a), { form: 'polar' });
    case 'toRect': return Object.assign(K.toC(a), { form: 'rect' });
    case '²': return K.rpowInt(a, 2);
    case '³': return K.rpowInt(a, 3);
    case '⁻¹': return K.rdiv(K.R1(), a);
    case '!': return K.rfact(a);
    case '%': return K.rdiv(a, K.RQ(100));
    case 'drgD': return angConv(a, 'D', ctx.ang);
    case 'drgR': return angConv(a, 'R', ctx.ang);
    case 'drgG': return angConv(a, 'G', ctx.ang);
    case 'x̂': case 'ŷ': case 'x̂1': case 'x̂2': {
      if (!ctx.stat) throw err('Syntax');
      return ctx.stat().est(op, a);
    }
  }
  throw err('Syntax');
}
function angConv(a, from, to) {
  if (from === to) return a;
  // exact path via degrees
  const dq = K.exactDeg(a, from);
  if (dq) return K.degToAngle(dq, to);
  return K.RN(K.fromRad(K.toRad(a.v, from), to));
}
function fn(node, ctx) {
  const f = node.f, A = node.args;
  const need = (n) => { if (A.length !== n) throw err('Syntax'); };
  const arg = (i) => ev(A[i], ctx);
  if (ctx.baseN) {
    if (f === 'Not(' || f === 'Neg(') {
      need(1); const x = arg(0).v;
      return bnCheck(f === 'Not(' ? bnWrap(~x, ctx) : -x, ctx);
    }
    throw err('Syntax');
  }
  switch (f) {
    case 'sin(': case 'cos(': case 'tan(': need(1); return K.rtrig(f.slice(0, 3), real(arg(0)), ctx.ang);
    case 'sin⁻¹(': case 'cos⁻¹(': case 'tan⁻¹(': need(1); return K.rinvtrig('a' + f.slice(0, 3), real(arg(0)), ctx.ang);
    case 'sinh(': case 'cosh(': case 'tanh(': need(1); return K.rhyp(f.slice(0, 4), real(arg(0)));
    case 'sinh⁻¹(': case 'cosh⁻¹(': case 'tanh⁻¹(': need(1); return K.rhyp('a' + f.slice(0, 4), real(arg(0)));
    case 'log(':
      if (A.length === 1) return K.rlog10(real(arg(0)));
      need(2); return K.rlogb(real(arg(0)), real(arg(1)));
    case 'ln(': need(1); return K.rln(real(arg(0)));
    case '√(': {
      need(1); const a = arg(0);
      if (a.T === 'C') return K.csqrt(a);
      if (ctx.cmplx && a.v < 0) return K.csqrt(K.toC(a));
      return K.rsqrt(real(a));
    }
    case '∛(': need(1); return K.rnroot(real(arg(0)), 3);
    case '10^(': need(1); return K.rten(real(arg(0)));
    case 'e^(': need(1); return K.rexp(real(arg(0)));
    case 'Abs(': {
      need(1); const a = arg(0);
      if (a.T === 'C') return K.cabs(a);
      if (a.T === 'V') return K.vabs(a);
      if (a.T === 'M') return K.M(a.a.map((r) => r.map(K.rabs)));
      return K.rabs(real(a));
    }
    case 'Pol(': {
      need(2); if (ctx.nested) throw err('Syntax');
      const x = real(arg(0)), y = real(arg(1));
      const r = K.rsqrt(K.radd(K.rmul(x, x), K.rmul(y, y)));
      return { T: 'pair', kind: 'pol', a: r, b: K.rangle(x, y, ctx.ang) };
    }
    case 'Rec(': {
      need(2); if (ctx.nested) throw err('Syntax');
      const r = real(arg(0)), th = real(arg(1));
      return { T: 'pair', kind: 'rec', a: K.rmul(r, K.rtrig('cos', th, ctx.ang)), b: K.rmul(r, K.rtrig('sin', th, ctx.ang)) };
    }
    case 'Rnd(': need(1); return K.rround(real(arg(0)), ctx.disp);
    case 'GCD(': need(2); return K.rgcd(real(arg(0)), real(arg(1)));
    case 'LCM(': need(2); return K.rlcm(real(arg(0)), real(arg(1)));
    case 'RanInt#(': {
      need(2); const a = real(arg(0)), b = real(arg(1));
      if (!K.isInt(a) || !K.isInt(b) || a.v > b.v) throw err('Math');
      return K.RQ(a.v + Math.floor(Math.random() * (b.v - a.v + 1)));
    }
    case 'det(': { need(1); const m = arg(0); if (m.T !== 'M') throw err('Dimension'); return K.mdet(m); }
    case 'Trn(': { need(1); const m = arg(0); if (m.T !== 'M') throw err('Dimension'); return K.mtrn(m); }
    case 'arg(': { need(1); return K.carg(K.toC(arg(0)), ctx.ang); }
    case 'Conjg(': { need(1); return K.cconj(K.toC(arg(0))); }
    case '∫(': { need(3); return integrate(A[0], real(arg(1)), real(arg(2)), ctx); }
    case 'd/dx(': { need(2); return derivative(A[0], real(arg(1)), ctx); }
    case 'Σ(': { need(3); return summation(A[0], real(arg(1)), real(arg(2)), ctx); }
  }
  throw err('Syntax');
}
function withX(ctx, x) { return Object.assign({}, ctx, { vars: Object.assign({}, ctx.vars, { X: x }), nested: true }); }
function fnOfX(node, ctx) {
  return (x) => {
    const r = ev(node, withX(ctx, K.RN(x)));
    return real(r).v;
  };
}
// adaptive Gauss–Kronrod (7/15)
const XGK = [0.991455371120812639206854697526329, 0.949107912342758524526189684047851, 0.864864423359769072789712788640926, 0.741531185599394439863864773280788, 0.586087235467691130294144845693013, 0.405845151377397166906606412076961, 0.207784955007898467600689403773245, 0];
const WGK = [0.022935322010529224963732008058970, 0.063092092629978553290700663189204, 0.104790010322250183839876322541518, 0.140653259715525918745189590510238, 0.169004726639267902826583426598550, 0.190350578064785409913256402421014, 0.204432940075298892414161999234649, 0.209482141084727828012999174891714];
const WG = [0.129484966168869693270611432679082, 0.279705391489276667901467771423780, 0.381830050505118944950369775488975, 0.417959183673469387755102040816327];
function gk(f, a, b) {
  const c = (a + b) / 2, h = (b - a) / 2;
  const fc = f(c);
  let K15 = fc * WGK[7], G7 = fc * WG[3];
  for (let j = 0; j < 7; j++) {
    const dx = h * XGK[j], f1 = f(c - dx), f2 = f(c + dx);
    K15 += WGK[j] * (f1 + f2);
    if (j % 2 === 1) G7 += WG[(j - 1) / 2] * (f1 + f2);
  }
  return { k: K15 * h, e: Math.abs((K15 - G7) * h) };
}
function integrate(node, a, b, ctx) {
  const f = fnOfX(node, ctx);
  if (a.v === b.v) return K.R0();
  const intervals = [[a.v, b.v, gk(f, a.v, b.v)]];
  for (let it = 0; it < 400; it++) {
    let total = 0, errSum = 0, worst = 0;
    intervals.forEach((iv, i) => { total += iv[2].k; errSum += iv[2].e; if (iv[2].e > intervals[worst][2].e) worst = i; });
    if (errSum <= Math.max(1e-13, 1e-11 * Math.abs(total))) return clean(total);
    const [lo, hi] = intervals[worst]; const mid = (lo + hi) / 2;
    intervals.splice(worst, 1, [lo, mid, gk(f, lo, mid)], [mid, hi, gk(f, mid, hi)]);
  }
  let total = 0, errSum = 0; intervals.forEach((iv) => { total += iv[2].k; errSum += iv[2].e; });
  if (errSum > 1e-6 * Math.max(1, Math.abs(total))) throw err('TimeOut');
  return clean(total);
}
function clean(v) {
  // remove floating noise: round to 13 significant digits
  if (v === 0) return K.R0();
  const r = Number(v.toPrecision(13));
  return K.RN(Math.abs(r) < 1e-14 ? 0 : r);
}
function derivative(node, a, ctx) {
  const f = fnOfX(node, ctx);
  const x = a.v;
  // Ridders' method
  let h = 0.05 * Math.max(1, Math.abs(x));
  const CON = 1.4, CON2 = CON * CON, NTAB = 12;
  const tab = Array.from({ length: NTAB }, () => new Array(NTAB));
  tab[0][0] = (f(x + h) - f(x - h)) / (2 * h);
  let best = tab[0][0], errBest = Infinity;
  for (let i = 1; i < NTAB; i++) {
    h /= CON;
    tab[0][i] = (f(x + h) - f(x - h)) / (2 * h);
    let fac = CON2;
    for (let j = 1; j <= i; j++) {
      tab[j][i] = (tab[j - 1][i] * fac - tab[j - 1][i - 1]) / (fac - 1);
      fac *= CON2;
      const e = Math.max(Math.abs(tab[j][i] - tab[j - 1][i]), Math.abs(tab[j][i] - tab[j - 1][i - 1]));
      if (e <= errBest) { errBest = e; best = tab[j][i]; }
    }
    if (Math.abs(tab[i][i] - tab[i - 1][i - 1]) >= 2 * errBest) break;
  }
  if (!isFinite(best)) throw err('Math');
  if (errBest > 1e-5 * Math.max(1, Math.abs(best))) throw err('TimeOut');
  return clean(best);
}
function summation(node, a, b, ctx) {
  if (!K.isInt(a) || !K.isInt(b) || b.v < a.v) throw err('Math');
  if (b.v - a.v > 100000) throw err('TimeOut');
  let s = K.R0();
  for (let x = a.v; x <= b.v; x++) {
    const r = ev(node, withX(ctx, K.RQ(x)));
    s = ctx.cmplx ? binop('+', s, r, ctx) : K.radd(s, real(r));
  }
  return s;
}

// collect variable names used in an expression (for CALC / SOLVE prompts)
function varsIn(list, out) {
  out = out || [];
  for (const it of list) {
    if (it.s) { for (const s of it.s) varsIn(s, out); continue; }
    if (/^v[A-FXYM]$/.test(it.v) && !out.includes(it.v[1])) out.push(it.v[1]);
  }
  return out;
}
function containsTok(list, pred) {
  for (const it of list) {
    if (it.s) { for (const s of it.s) if (containsTok(s, pred)) return true; continue; }
    if (pred(it)) return true;
  }
  return false;
}

// evaluate a full input list. Returns value (R, C, M, V, pair, qr)
function evaluate(list, ctx) {
  if (!list.length) throw err('Syntax');
  const node = parseList(list, ctx);
  ctx.steps = 0;
  return ev(node, ctx);
}

// SOLVE: find root of lhs - rhs in variable `v`, starting at x0
function solve(list, v, ctx) {
  const node = parseList(list, ctx);
  let L = node, Rn = null;
  if (node.n === 'eq') { L = node.a; Rn = node.b; }
  else if (node.n === 'multi') throw err('Syntax');
  const g = (x) => {
    const c = Object.assign({}, ctx, { vars: Object.assign({}, ctx.vars, { [v]: K.RN(x) }), nested: true, steps: 0 });
    const l = real(ev(L, c)).v, r = Rn ? real(ev(Rn, c)).v : 0;
    return l - r;
  };
  let x = ctx.vars[v].v;
  let fx;
  try { fx = g(x); } catch (e) { fx = NaN; }
  const tryNewton = (x0) => {
    let x = x0;
    for (let i = 0; i < 150; i++) {
      let f0; try { f0 = g(x); } catch (e) { return null; }
      if (f0 === 0) return x;
      const h = Math.max(1e-7, Math.abs(x) * 1e-7);
      let f1; try { f1 = g(x + h); } catch (e) { return null; }
      const d = (f1 - f0) / h;
      if (!isFinite(d) || d === 0) return null;
      let step = f0 / d;
      let nx = x - step;
      // damping
      let tries = 0;
      while (tries < 30) {
        let fn; try { fn = g(nx); } catch (e) { fn = NaN; }
        if (isFinite(fn) && Math.abs(fn) <= Math.abs(f0) * 1.0001 + 1e-300) break;
        step /= 2; nx = x - step; tries++;
      }
      if (Math.abs(nx - x) <= 1e-14 * Math.max(1, Math.abs(x))) return nx;
      x = nx;
      if (!isFinite(x)) return null;
    }
    let f; try { f = g(x); } catch (e) { return null; }
    return Math.abs(f) < 1e-9 ? x : null;
  };
  let root = isFinite(fx) ? tryNewton(x) : null;
  if (root === null) {
    for (const s of [0, 1, -1, 10, -10, 0.5, 100, -100]) { root = tryNewton(x + s); if (root !== null) break; }
  }
  if (root === null) throw err('CantSolve');
  // tidy up near-integers / short decimals
  const rr = Number(root.toPrecision(12));
  let use = root;
  try { if (Math.abs(g(rr)) <= Math.abs(g(root))) use = rr; } catch (e) { /* keep */ }
  const lr = g(use);
  return { x: K.rFromString(use), lr: K.RN(Math.abs(lr) < 1e-13 ? 0 : lr) };
}

// ================================================================ rendering (HTML strings)
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const CUR = '<span class="cur"></span>';
function dispTok(it, o) {
  if (it.v === '.') return o.comma ? ',' : '.';
  if (it.v === ';') return o.comma ? ';' : ',';
  const info = tokInfo(it);
  let d = info ? info.disp : it.v;
  return d;
}
function tokHTML(it, o) {
  const info = tokInfo(it) || { kind: 'x' };
  const d = esc(dispTok(it, o));
  switch (info.kind) {
    case 'op': return `<span class="op">${d}</span>`;
    case 'post':
      if (it.v === '²' || it.v === '³') return `<sup class="sp">${it.v === '²' ? 2 : 3}</sup>`;
      if (it.v === '⁻¹') return '<sup class="sp">−1</sup>';
      if (it.v === 'conv') return `<span class="conv">${d}</span>`;
      return `<span class="t">${d}</span>`;
    case 'atom':
      if (it.v === 'e' || it.v === 'i') return `<span class="t ie">${d}</span>`;
      if (it.v === 'const') return `<span class="t cst">${d}</span>`;
      return `<span class="t">${d}</span>`;
    case 'E': return '<span class="t e10">×₁₀</span>';
    default: return `<span class="t">${d}</span>`;
  }
}
// cursor: {path, i} relative to this list (curPath = path of this list)
function renderList(list, o, cur, here) {
  here = here || [];
  const isCur = cur && samePath(cur.path, here);
  if (!list.length) return here.length ? `<span class="slot">${isCur ? CUR : ''}</span>` : (isCur ? CUR : '');
  let h = '';
  list.forEach((it, idx) => {
    if (isCur && cur.i === idx) h += CUR;
    h += it.s ? tplHTML(it, o, cur, here, idx) : tokHTML(it, o);
  });
  if (isCur && cur.i === list.length) h += CUR;
  return h;
}
const samePath = (a, b) => a.length === b.length && a.every((p, i) => p[0] === b[i][0] && p[1] === b[i][1]);
function tplHTML(it, o, cur, here, idx) {
  const S = (si) => renderList(it.s[si], o, cur, here.concat([[idx, si]]));
  switch (it.k) {
    case 'frac': return `<span class="frac"><span class="fn">${S(0)}</span><span class="fd">${S(1)}</span></span>`;
    case 'mixed': return `<span class="mix">${S(0)}</span><span class="frac"><span class="fn">${S(1)}</span><span class="fd">${S(2)}</span></span>`;
    case 'sqrt': return sqrtHTML(S(0));
    case 'cbrt': return `<span class="root"><span class="ridx">3</span>${sqrtHTML(S(0))}</span>`;
    case 'root': return `<span class="root"><span class="ridx">${S(0)}</span>${sqrtHTML(S(1))}</span>`;
    case 'pow': return `<sup class="sp">${S(0)}</sup>`;
    case 'tenpow': return `<span class="t">10</span><sup class="sp">${S(0)}</sup>`;
    case 'epow': return `<span class="t ie">e</span><sup class="sp">${S(0)}</sup>`;
    case 'exp10': return `<span class="t e10">×10</span><sup class="sp">${S(0)}</sup>`;
    case 'logb': return `<span class="t">log</span><sub class="sb">${S(0)}</sub><span class="t">(</span>${S(1)}<span class="t">)</span>`;
    case 'abs': return `<span class="abs">${S(0)}</span>`;
    case 'int': return `<span class="bigop"><span class="lim">${S(2)}</span><span class="sym int">∫</span><span class="lim">${S(1)}</span></span>${S(0)}<span class="t">dx</span>`;
    case 'diff': return `<span class="frac ddx"><span class="fn">d</span><span class="fd">dx</span></span><span class="t">(</span>${S(0)}<span class="t">)</span><span class="evalat"><span class="bar"></span><sub class="sb">x=${S(1)}</sub></span>`;
    case 'sum': return `<span class="bigop"><span class="lim">${S(2)}</span><span class="sym">Σ</span><span class="lim">x=${S(1)}</span></span><span class="t">(</span>${S(0)}<span class="t">)</span>`;
  }
  return '';
}
const sqrtHTML = (inner) => `<span class="sqrt"><span class="rad"><svg viewBox="0 0 10 24" preserveAspectRatio="none"><path d="M0 14 L3 12 L6 22 L10 0" fill="none" stroke="currentColor" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg></span><span class="under">${inner}</span></span>`;

// ---------- result rendering
function decHTML(v, o) {
  let p;
  if (o.eng !== undefined && o.eng !== null) p = K.fmtEng(v, o.eng);
  else p = K.fmtDecimal(v, o.disp);
  let m = p.m;
  const neg = m[0] === '-'; if (neg) m = m.slice(1);
  if (o.comma) m = m.replace('.', ',');
  let h = (neg ? '−' : '') + m;
  if (p.e !== null && p.e !== undefined) h += `<span class="e10">×10</span><sup class="sp">${p.e < 0 ? '−' + -p.e : p.e}</sup>`;
  return h;
}
function decText(v, o) {
  const p = o.eng !== undefined && o.eng !== null ? K.fmtEng(v, o.eng) : K.fmtDecimal(v, o.disp);
  let m = p.m.replace('-', '−');
  if (o.comma) m = m.replace('.', ',');
  return m + (p.e !== null && p.e !== undefined ? '×10^' + p.e : '');
}
const big = (b) => K.babs(b).toString();
function fracHTML(n, d, prefix) { return `<span class="frac"><span class="fn">${n}</span><span class="fd">${d}</span></span>`; }
function ratHTML(q, o) {
  const neg = q.n < 0n ? '−' : '';
  if (q.d === 1n) return neg + big(q.n);
  if (o.line) {
    if (o.mixed && K.babs(q.n) > q.d) { const w = K.babs(q.n) / q.d, r = K.babs(q.n) % q.d; return `${neg}${w}⌟${r}⌟${q.d}`; }
    return `${neg}${big(q.n)}⌟${q.d}`;
  }
  if (o.mixed && K.babs(q.n) > q.d) {
    const w = K.babs(q.n) / q.d, r = K.babs(q.n) % q.d;
    return `${neg}<span class="mix">${w}</span>${fracHTML(r, q.d)}`;
  }
  return neg + fracHTML(big(q.n), q.d);
}
function surdNum(cAbs, k) { return (cAbs === '1' ? '' : cAbs) + sqrtHTML(String(k)); }
function exactHTML(x, o) {
  if (x.k === 0) return ratHTML(x.a, o);
  if (x.k === -1) {
    const c = x.c, neg = c.n < 0n ? '−' : '';
    const num = (big(c.n) === '1' ? '' : big(c.n)) + '<span class="t">π</span>';
    return neg + (c.d === 1n ? num : fracHTML(num, c.d));
  }
  // a + c√k
  if (K.qz(x.a)) {
    const c = x.c, neg = c.n < 0n ? '−' : '';
    const num = surdNum(big(c.n), x.k);
    return neg + (c.d === 1n ? num : fracHTML(num, c.d));
  }
  const L = x.a.d * x.c.d / K.bgcd(x.a.d, x.c.d);
  const A = x.a.n * (L / x.a.d), Cn = x.c.n * (L / x.c.d);
  // common factor
  const g = K.bgcd(K.bgcd(A, Cn), L);
  const a2 = A / g, c2 = Cn / g, L2 = L / g;
  let num = (a2 < 0n ? '−' : '') + big(a2) + `<span class="op">${c2 < 0n ? '−' : '+'}</span>` + surdNum(big(c2), x.k);
  if (L2 === 1n) return num;
  return fracHTML(num, L2.toString());
}
function useExact(r, o) {
  if (!r.x || o.dec) return false;
  if (o.line) return r.x.k === 0 && o.fracInput && K.fracFits(r.x.a, o.mixed);
  if (r.x.k === 0) return K.fracFits(r.x.a, o.mixed);
  return K.exactFits(r.x);
}
function realHTML(r, o) {
  if (o.eng !== undefined && o.eng !== null) return decHTML(r.v, o);
  if (o.disp && o.disp.t !== 'Norm' && r.x && r.x.k === 0 && K.qint(r.x.a)) return decHTML(r.v, o);
  if (useExact(r, o)) return exactHTML(r.x, o);
  return decHTML(r.v, o);
}
function canToggleSD(r, o) {
  if (!r || r.T !== 'R' || !r.x) return false;
  if (r.x.k === 0 && K.qint(r.x.a)) return false;
  const a = useExact(r, Object.assign({}, o, { dec: false }));
  return a;
}
function cmplxHTML(c, o) {
  if (c.form === 'polar' || (o.polar && c.form !== 'rect')) {
    const r = K.cabs(c), th = K.carg(c, o.ang);
    return realHTML(r, o) + '<span class="op">∠</span>' + realHTML(th, o);
  }
  const reZ = K.isZero(c.re), imZ = K.isZero(c.im);
  if (imZ) return realHTML(c.re, o);
  let im = c.im, neg = im.v < 0;
  if (neg) im = K.rneg(im);
  const one = im.x && im.x.k === 0 && K.qeq(im.x.a, K.Q1) && !o.dec;
  const imH = (one ? '' : realHTML(im, o)) + '<span class="t ie">i</span>';
  if (reZ) return (neg ? '−' : '') + imH;
  return realHTML(c.re, o) + `<span class="op">${neg ? '−' : '+'}</span>` + imH;
}
function baseText(v, base) {
  if (base === 10) return String(v);
  const bits = base === 2 ? 16 : 32;
  let u = v < 0 ? v + 2 ** bits : v;
  const width = { 2: 16, 8: 11, 16: 8 }[base];
  return u.toString(base).toUpperCase().padStart(width, '0');
}
function valueHTML(val, o) {
  switch (val.T) {
    case 'R':
      if (o.baseN) return esc(baseText(val.v, o.base));
      if (o.dms) {
        const d = K.toDMS(val.v);
        let s = (d.neg ? '−' : '') + d.d + '°' + d.m + '°' + String(d.s).replace('.', o.comma ? ',' : '.') + '°';
        return `<span class="t">${s}</span>`;
      }
      if (o.fact) {
        const f = K.factorize(val);
        const parts = f.f.map(([p, e]) => p + (e > 1 ? `<sup class="sp">${e}</sup>` : ''));
        if (f.rest) parts.push('(' + f.rest + ')');
        return parts.join('<span class="op">×</span>') || '1';
      }
      return realHTML(val, o);
    case 'C': return cmplxHTML(val, o);
    case 'pair': {
      const [l1, l2] = val.kind === 'pol' ? ['r=', 'θ='] : ['X=', 'Y='];
      return `<span class="t">${l1}</span>${realHTML(val.a, o)}<span class="t">,&nbsp;&nbsp;${l2}</span>${realHTML(val.b, o)}`;
    }
    case 'qr': return `<span class="t">Q=</span>${realHTML(val.q, o)}<span class="t">,&nbsp;R=</span>${realHTML(val.r, o)}`;
  }
  return '';
}
// short text for grid cells (max ~7 chars)
function cellText(r, o) {
  if (!r) return '';
  if (r.T === 'C') return 'cmplx';
  let v = r.v;
  if (r.x && r.x.k === 0 && !o.dec) {
    const q = r.x.a;
    if (q.d === 1n) { const s = (q.n < 0n ? '−' : '') + big(q.n); if (s.length <= 7) return s; }
  }
  if (v === 0) return '0';
  const av = Math.abs(v);
  let s;
  for (let sig = 6; sig >= 1; sig--) {
    if (av >= 1e6 || av < 1e-3) {
      const p = v.toExponential(Math.max(0, sig - 4)).split('e');
      s = p[0] + 'ᴇ' + parseInt(p[1], 10);
    } else s = String(Number(v.toPrecision(sig)));
    s = s.replace('-', '−');
    if (o.comma) s = s.replace('.', ',');
    if (s.length <= 7) return s;
  }
  return s;
}

G.CasioExpr = { T, tok, tpl, Editor, clone, lex, parseList, evaluate, ev, solve, varsIn, containsTok, renderList, valueHTML, realHTML, decHTML, decText, cellText, canToggleSD, baseText, esc, sqrtHTML, real, useExact };
})(typeof window !== 'undefined' ? window : globalThis);

