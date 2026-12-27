/* fx-991ZA PLUS II simulator — calculator state machine & UI */
(function () {
'use strict';
const K = window.CasioMath, X = window.CasioExpr;
const { tok, Editor, esc } = X;
const clone = (o) => JSON.parse(JSON.stringify(o));

// ================================================================ state
const DEFAULT_SETUP = { io: 'Math', out: 'MathO', ang: 'D', disp: { t: 'Norm', n: 1 }, frac: 'd/c', cmplx: 'a+bi', freq: false, table: 1, comma: true, contrast: 5 };
const MODES = { COMP: 'COMP', CMPLX: 'CMPLX', STAT: 'STAT', BASEN: 'BASE-N', EQN: 'EQN', MATRIX: 'MATRIX', TABLE: 'TABLE', VECTOR: 'VECTOR', DIST: 'DIST' };
const st = {
  on: true, mode: 'COMP', setup: clone(DEFAULT_SETUP),
  shift: false, alpha: false, sto: false, rcl: false,
  vars: {}, ans: null, preAns: null,
  mats: { A: null, B: null, C: null, Ans: null }, vcts: { A: null, B: null, C: null, Ans: null },
  statType: '1-VAR', statRows: [], base: 10,
  eqnType: 3, eqnCoef: {}, tableF: null, tableG: null, tableRange: null,
  stack: [],
};
function resetMemory() {
  for (const c of 'ABCDEFXYM') st.vars[c] = K.R0();
  st.ans = K.R0(); st.preAns = K.R0();
  st.mats = { A: null, B: null, C: null, Ans: null }; st.vcts = { A: null, B: null, C: null, Ans: null };
}
resetMemory();
st.tableRange = { start: K.R1(), end: K.RQ(5), step: K.R1() };

const top = () => st.stack[st.stack.length - 1];
const push = (s) => { st.stack.push(s); };
const pop = () => { if (st.stack.length > 1) st.stack.pop(); };
const replaceTop = (s) => { st.stack[st.stack.length - 1] = s; };
const isLine = () => st.setup.io === 'Line';

function ctx() {
  return {
    vars: st.vars, ans: st.ans, preAns: st.preAns, ang: st.setup.ang, disp: st.setup.disp, mats: st.mats, vcts: st.vcts,
    cmplx: st.mode === 'CMPLX', baseN: st.mode === 'BASEN', base: st.base, stat: st.mode === 'STAT' ? statProvider : null,
  };
}
function dopts(extra) {
  return Object.assign({
    disp: st.setup.disp, comma: st.setup.comma, ang: st.setup.ang,
    line: st.setup.io === 'Line' || st.setup.out === 'LineO', mixed: st.setup.frac === 'ab/c',
    polar: st.setup.cmplx === 'r∠θ', baseN: st.mode === 'BASEN', base: st.base,
  }, extra || {});
}

// ================================================================ statistics provider
const STAT_TYPES = ['1-VAR', 'A+BX', '_+CX²', 'lnX', 'e^X', 'A•B^X', 'A•X^B', '1/X'];
const STAT_TYPE_LABEL = { '1-VAR': '1-VAR', 'A+BX': 'A+BX', '_+CX²': '_+CX²', lnX: 'ln X', 'e^X': 'e^X', 'A•B^X': 'A•B^X', 'A•X^B': 'A•X^B', '1/X': '1/X' };
function statProvider() {
  const two = st.statType !== '1-VAR';
  const S = K.statCalc(st.statRows, st.statType, st.setup.freq);
  const N = (v) => K.RN(v);
  let regC = null;
  const reg = () => { if (!two) throw K.err('Syntax'); return regC || (regC = K.regression(S, st.statType)); };
  const needN = () => { if (S.n <= 0) throw K.err('Math'); };
  const mean = (k) => { needN(); return S[k] / S.n; };
  const pvar = (k, k2) => { needN(); const m = S[k] / S.n; return Math.max(0, S[k2] / S.n - m * m); };
  return {
    get(v) {
      switch (v) {
        case 'n': return K.rFromString(S.n);
        case 'x̄': return N(mean('sx'));
        case 'σx': return N(Math.sqrt(pvar('sx', 'sx2')));
        case 'sx': needN(); if (S.n < 2) throw K.err('Math'); return N(Math.sqrt(pvar('sx', 'sx2') * S.n / (S.n - 1)));
        case 'ȳ': if (!two) throw K.err('Syntax'); return N(mean('sy'));
        case 'σy': if (!two) throw K.err('Syntax'); return N(Math.sqrt(pvar('sy', 'sy2')));
        case 'sy': if (!two) throw K.err('Syntax'); if (S.n < 2) throw K.err('Math'); return N(Math.sqrt(pvar('sy', 'sy2') * S.n / (S.n - 1)));
        case 'Σx': return K.rFromString(S.sx); case 'Σx²': return K.rFromString(S.sx2);
        case 'Σy': return K.rFromString(S.sy); case 'Σy²': return K.rFromString(S.sy2);
        case 'Σxy': return K.rFromString(S.sxy); case 'Σx³': return K.rFromString(S.sx3);
        case 'Σx²y': return K.rFromString(S.sx2y); case 'Σx⁴': return K.rFromString(S.sx4);
        case 'minX': case 'maxX': case 'minY': case 'maxY': {
          needN(); const key = v[3] === 'X' ? 'x' : 'y';
          const vals = S.data.filter((d) => d.f > 0).map((d) => d[key]);
          return K.rFromString(v.startsWith('min') ? Math.min(...vals) : Math.max(...vals));
        }
        case 'Q1': case 'med': case 'Q3': { const q = K.quartiles(S.data); return K.rFromString(q[v]); }
        case 'stA': return N(reg().A); case 'stB': return N(reg().B);
        case 'stC': { const r = reg(); if (r.C === undefined) throw K.err('Syntax'); return N(r.C); }
        case 'r': { const r = reg(); if (r.r === undefined) throw K.err('Syntax'); return N(r.r); }
      }
      throw K.err('Syntax');
    },
    est(op, a) {
      const r = reg();
      const kind = op === 'ŷ' ? 'y' : op === 'x̂1' ? 'x1' : op === 'x̂2' ? 'x2' : 'x';
      if (st.statType === '_+CX²' && op === 'x̂') throw K.err('Syntax');
      if (st.statType !== '_+CX²' && (op === 'x̂1' || op === 'x̂2')) throw K.err('Syntax');
      return K.RN(K.regEstimate(st.statType, r, kind, X.real(a).v));
    },
  };
}

// ================================================================ editing keys (shared)
const DIGITS = /^[0-9]$/;
function editKey(ed, k, opts) {
  opts = opts || {};
  const line = isLine();
  const ins = (v, extra) => ed.insert(tok(v, extra));
  const tplOr = (lineTok, kind, o) => (line ? ins(lineTok) : ed.insertTpl(kind, o));
  if (DIGITS.test(k)) { ins(k); return true; }
  if (/^h[A-F]$/.test(k) || /^v[A-FXYM]$/.test(k)) { ins(k); return true; }
  switch (k) {
    case '.': ins('.'); return true;
    case '+': case '-': case '*': case '/': case '(': case ')': case ';': ins(k); return true;
    case 'neg': ins('neg'); return true;
    case 'eqsign': ins('='); return true;
    case 'colon': ins(':'); return true;
    case 'frac': tplOr('⌟', 'frac', { pullNumber: true }); return true;
    case 'mixed': tplOr('⌟', 'mixed'); return true;
    case 'divR': ins('divR'); return true;
    case 'sqrt': tplOr('√(', 'sqrt'); return true;
    case 'cbrt': tplOr('∛(', 'cbrt'); return true;
    case 'sq': ins('²'); return true;
    case 'cube': ins('³'); return true;
    case 'inv': ins('⁻¹'); return true;
    case 'fact': ins('!'); return true;
    case 'pct': ins('%'); return true;
    case 'pow': tplOr('^(', 'pow'); return true;
    case 'xroot': tplOr('ˣ√(', 'root'); return true;
    case 'log': ins('log('); return true;
    case 'ln': ins('ln('); return true;
    case 'tenpow': tplOr('10^(', 'tenpow'); return true;
    case 'epow': tplOr('e^(', 'epow'); return true;
    case 'logb': tplOr('log(', 'logb'); return true;
    case 'abs': tplOr('Abs(', 'abs'); return true;
    case 'int': tplOr('∫(', 'int'); return true;
    case 'diff': tplOr('d/dx(', 'diff'); return true;
    case 'sigma': tplOr('Σ(', 'sum'); return true;
    case 'exp10': tplOr('E', 'exp10'); return true;
    case 'sin': case 'cos': case 'tan': ins(k + '('); return true;
    case 'asin': case 'acos': case 'atan': ins(k.slice(1) + '⁻¹('); return true;
    case 'dms': ins('°'); return true;
    case 'angle': ins('angle'); return true;
    case 'pol': ins('Pol('); return true;
    case 'rec': ins('Rec('); return true;
    case 'rnd': ins('Rnd('); return true;
    case 'ran': ins('Ran#'); return true;
    case 'ranint': ins('RanInt#('); return true;
    case 'gcd': ins('GCD('); return true;
    case 'lcm': ins('LCM('); return true;
    case 'npr': ins('nPr'); return true;
    case 'ncr': ins('nCr'); return true;
    case 'pi': ins('π'); return true;
    case 'e': ins('e'); return true;
    case 'i': ins('i'); return true;
    case 'ans': ins('Ans'); return true;
    case 'preans': ins('PreAns'); return true;
    case 'left': ed.left(); return true;
    case 'right': ed.right(); return true;
    case 'up': return ed.vert(-1);
    case 'down': return ed.vert(1);
    case 'del': ed.del(); return true;
    case 'ins': if (!line) ed.wrap = !ed.wrap; return true;
  }
  if (k.startsWith('tok:')) { ins(k.slice(4)); return true; }
  if (k.startsWith('const:')) { ed.insert({ v: 'const', id: +k.slice(6) }); return true; }
  if (k.startsWith('conv:')) { ed.insert({ v: 'conv', id: +k.slice(5) }); return true; }
  return false;
}
// keys that continue from Ans when a result is displayed
const ANS_CONT = new Set(['+', '-', '*', '/', 'sq', 'cube', 'inv', 'pow', 'fact', 'pct', 'xroot', 'npr', 'ncr', 'divR', 'tok:dot', 'tok:x̂', 'tok:ŷ', 'tok:x̂1', 'tok:x̂2', 'tok:and', 'tok:or', 'tok:xor', 'tok:xnor', 'tok:drgD', 'tok:drgR', 'tok:drgG', 'tok:toPolar', 'tok:toRect']);
const isInsertKey = (k) => DIGITS.test(k) || /^h[A-F]$/.test(k) || /^v[A-FXYM]$/.test(k) || k.startsWith('tok:') || k.startsWith('const:') || k.startsWith('conv:') ||
  ['.', '(', ')', ';', 'neg', 'eqsign', 'colon', 'frac', 'mixed', 'sqrt', 'cbrt', 'log', 'ln', 'tenpow', 'epow', 'logb', 'abs', 'int', 'diff', 'sigma', 'exp10',
    'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'dms', 'angle', 'pol', 'rec', 'rnd', 'ran', 'ranint', 'gcd', 'lcm', 'pi', 'e', 'i', 'ans', 'preans'].includes(k);

// ================================================================ screens
function errorScreen(kind, onBack) {
  return {
    kind: 'error',
    render() {
      const t = K.ERR_TEXT[kind] || kind;
      return `<div class="msg"><div class="msg-title">${esc(t)}</div><div class="msg-help">[AC]&nbsp;:Cancel<br>[◀][▶]:Goto</div></div>`;
    },
    key(k) {
      if (k === 'ac') { pop(); onBack && onBack('ac'); }
      else if (k === 'left' || k === 'right') { pop(); onBack && onBack('goto'); }
    },
  };
}
function messageScreen(lines, onClose) {
  return {
    kind: 'msg',
    render() { return `<div class="msg">${lines.map((l, i) => `<div class="${i ? 'msg-help' : 'msg-title'}">${l}</div>`).join('')}</div>`; },
    key(k) { if (k === 'ac' || k === 'exe' || k === 'left' || k === 'right') { pop(); onClose && onClose(k); } },
  };
}
function showError(e, onBack) {
  if (!(e instanceof K.CalcError)) { console.error(e); e = K.err('Math'); }
  push(errorScreen(e.kind, onBack));
}

// ---------- menus
// pages: array of arrays of {label, fn}; cols: 1|2
function menuScreen(pages, opts) {
  opts = opts || {};
  let page = 0;
  return {
    kind: 'menu',
    pages: () => pages.length, page: () => page,
    render() {
      const items = pages[page];
      const cols = opts.cols || 2;
      let h = opts.title ? `<div class="menu-title">${opts.title}</div>` : '';
      h += `<div class="menu cols${cols}">`;
      items.forEach((it, idx) => { if (it) h += `<div class="mi"><span class="mn">${idx + 1}:</span>${it.label}</div>`; else h += '<div class="mi"></div>'; });
      h += '</div>';
      return h;
    },
    key(k) {
      if (DIGITS.test(k)) {
        const it = pages[page][+k - 1];
        if (it) it.fn();
        return;
      }
      if (k === 'down' && page < pages.length - 1) page++;
      else if (k === 'up' && page > 0) page--;
      else if (k === 'ac' || (opts.backKeys || []).includes(k)) { if (opts.onCancel) opts.onCancel(); else pop(); }
    },
    arrows() { return { up: page > 0, down: page < pages.length - 1 }; },
  };
}
// a prompt that waits for one digit within a range, e.g. "Fix 0~9?"
function digitPrompt(text, lo, hi, fn, digits) {
  let buf = '';
  return {
    kind: 'menu',
    render() { return `<div class="prompt"><div>${text}</div><div class="prompt-buf">${buf}</div></div>`; },
    key(k) {
      if (DIGITS.test(k)) {
        if (digits === 2) { buf += k; if (buf.length === 2) { const n = +buf; buf = ''; if (n >= lo && n <= hi) fn(n); } return; }
        const n = +k; if (n >= lo && n <= hi) fn(n);
      } else if (k === 'ac') pop();
      else if (k === 'del') buf = buf.slice(0, -1);
    },
  };
}
function confirmScreen(title, fn) {
  return {
    kind: 'menu',
    render() { return `<div class="msg"><div class="msg-title">${title}</div><div class="msg-help">[=]&nbsp;:Yes<br>[AC]:Cancel</div></div>`; },
    key(k) { if (k === 'exe') fn(); else if (k === 'ac') pop(); },
  };
}

// ---------- the main calculation screen
class CalcScreen {
  constructor(opts) {
    this.opts = opts || {};
    this.ed = new Editor();
    this.shown = null;
    this.hist = [];
    this.hi = -1;
    this.kind = 'calc';
    this.prompt = null;     // CALC / SOLVE prompting
    this.solveRes = null;
  }
  clear() { this.ed.clear(); this.shown = null; this.hi = -1; this.solveRes = null; this.prompt = null; }
  arrows() {
    if (this.prompt) return {};
    const canHist = this.hist.length && (this.shown || this.ed.empty);
    if (!canHist) return {};
    const i = this.hi >= 0 ? this.hi : this.shown ? this.hist.length - 1 : this.hist.length;
    return { up: i > 0, down: i < this.hist.length - 1 };
  }
  editShown(atStart) {
    const items = this.shown.items;
    this.shown = null; this.solveRes = null; this.hi = -1;
    this.ed.setRoot(clone(items), atStart);
  }
  histMove(d) {
    if (!this.hist.length) return;
    let i = this.hi >= 0 ? this.hi : this.shown ? this.hist.length - 1 : this.hist.length;
    i += d;
    if (i < 0 || i >= this.hist.length) return;
    this.hi = i;
    const h = this.hist[i];
    this.shown = { items: clone(h.items), val: h.val, o: {}, suffix: h.suffix };
    this.solveRes = null;
  }
  execute(items, extra) {
    items = items || this.ed.root;
    if (!items.length) return;
    let val;
    try {
      const c = ctx();
      val = X.evaluate(items, c);
    } catch (e) {
      const saved = clone(items);
      this.shown = null;
      showError(e, (how) => {
        if (how === 'ac') this.clear();
        else { this.ed.setRoot(saved); this.shown = null; }
      });
      return null;
    }
    this.store(val);
    this.shown = { items: clone(items), val, o: {}, suffix: extra && extra.suffix };
    this.hist.push({ items: clone(items), val, suffix: extra && extra.suffix });
    if (this.hist.length > 30) this.hist.shift();
    this.hi = -1;
    if (val.T === 'M' || val.T === 'V') this.showLin(val);
    return val;
  }
  store(val) {
    if (val.T === 'pair') { st.vars.X = val.a; st.vars.Y = val.b; setAns(val.a); }
    else if (val.T === 'qr') setAns(val.q);
    else if (val.T === 'M') st.mats.Ans = val;
    else if (val.T === 'V') st.vcts.Ans = val;
    else setAns(val);
  }
  showLin(val) {
    if (val.T === 'M') push(gridView('MatAns', val));
    else push(gridView('VctAns', val));
  }
  // ----- CALC / SOLVE
  startCalc() {
    const items = this.shown ? this.shown.items : this.ed.root;
    if (!items.length) return;
    let assignTo = null, vars = X.varsIn(items);
    // equation "Y=..." assigns to left variable
    const eqIdx = items.findIndex((it) => !it.s && it.v === '=');
    if (eqIdx === 1 && /^v[A-FXYM]$/.test(items[0].v)) { assignTo = items[0].v[1]; vars = X.varsIn(items.slice(2)); }
    this.shown = null; this.solveRes = null;
    this.prompt = { type: 'calc', items: clone(items), vars, idx: 0, ed: new Editor(), assignTo };
    if (!vars.length) this.finishCalc();
  }
  startSolve() {
    const items = this.shown ? this.shown.items : this.ed.root;
    if (!items.length) return;
    const vars = X.varsIn(items.filter((it) => true));
    if (!vars.length) { showError(K.err('Syntax')); return; }
    const sv = vars.includes('X') ? 'X' : vars[0];
    // prompt other variables first, solve variable last (as initial value)
    const order = vars.filter((v) => v !== sv).concat([sv]);
    this.shown = null; this.solveRes = null;
    this.prompt = { type: 'solve', items: clone(items), vars: order, idx: 0, ed: new Editor(), solveVar: sv };
  }
  promptKey(k) {
    const p = this.prompt;
    if (k === 'exe') {
      if (!p.ed.empty) {
        try { st.vars[p.vars[p.idx]] = X.real(X.evaluate(p.ed.root, ctx())); }
        catch (e) { showError(e, () => {}); return; }
      }
      p.ed = new Editor(); p.idx++;
      if (p.idx >= p.vars.length) { if (p.type === 'calc') this.finishCalc(); else this.finishSolve(); }
      return;
    }
    if (k === 'ac') {
      if (!p.ed.empty) { p.ed = new Editor(); return; }
      this.prompt = null; this.ed.setRoot(p.items); return;
    }
    if (k === 'up' && p.idx > 0 && p.ed.empty) { p.idx--; return; }
    if (k === 'down' && p.ed.empty && p.idx < p.vars.length - 1) { p.idx++; return; }
    editKey(p.ed, k);
  }
  finishCalc() {
    const p = this.prompt; this.prompt = null;
    let items = p.items;
    if (p.assignTo) items = p.items.slice(2);
    const val = this.execute(items);
    if (val && this.shown) {
      this.shown.items = p.items; this.shown.calc = true;
      if (p.assignTo && val.T === 'R') st.vars[p.assignTo] = val;
    }
    if (!val) this.ed.setRoot(p.items);
  }
  finishSolve() {
    const p = this.prompt; this.prompt = null;
    this.ed.setRoot(p.items);
    try {
      const r = X.solve(p.items, p.solveVar, ctx());
      st.vars[p.solveVar] = r.x; setAns(r.x);
      this.solveRes = { items: p.items, v: p.solveVar, x: r.x, lr: r.lr };
    } catch (e) {
      showError(e, () => {});
    }
  }
  key(k) {
    if (this.prompt) { this.promptKey(k); return; }
    if (this.solveRes) {
      if (k === 'exe' || k === 'solve') { this.ed.setRoot(this.solveRes.items); this.solveRes = null; this.startSolve(); return; }
      if (k === 'ac') { this.solveRes = null; this.ed.clear(); return; }
      if (k === 'left' || k === 'right') { const it = this.solveRes.items; this.solveRes = null; this.ed.setRoot(clone(it), k === 'right'); return; }
      this.solveRes = null; this.ed.clear();
    }
    if (this.opts.keyHook && this.opts.keyHook(k, this)) return;
    if (k === 'calc') { this.startCalc(); return; }
    if (k === 'solve') { this.startSolve(); return; }
    if (this.shown) {
      const sh = this.shown;
      switch (k) {
        case 'ac': this.clear(); return;
        case 'left': case 'del': this.editShown(false); return;
        case 'right': this.editShown(true); return;
        case 'up': this.histMove(-1); return;
        case 'down': this.histMove(1); return;
        case 'exe':
          if (sh.calc) { this.ed.setRoot(sh.items); this.shown = null; this.startCalc(); return; }
          if (this.opts.onExe) { this.opts.onExe(sh.items, this); return; }
          this.execute(sh.items); return;
        case 'sd':
          if (X.canToggleSD(sh.val, dopts())) { sh.o.dec = !sh.o.dec; sh.o.eng = null; }
          else if (sh.val.T === 'C') sh.o.dec = !sh.o.dec;
          return;
        case 'mixconv': if (sh.val.T === 'R' && sh.val.x && sh.val.x.k === 0) sh.o.mixedFlip = !sh.o.mixedFlip; return;
        case 'eng': if (sh.val.T === 'R' && st.mode !== 'BASEN') sh.o.eng = sh.o.eng === null || sh.o.eng === undefined ? 0 : sh.o.eng + 1; return;
        case 'engL': if (sh.val.T === 'R' && st.mode !== 'BASEN') sh.o.eng = sh.o.eng === null || sh.o.eng === undefined ? -1 : sh.o.eng - 1; return;
        case 'dms': if (sh.val.T === 'R') { sh.o.dms = !sh.o.dms; sh.o.fact = false; } return;
        case 'FACT':
          if (sh.val.T === 'R') { try { K.factorize(sh.val); sh.o.fact = !sh.o.fact; } catch (e) { showError(e, () => {}); } }
          return;
        case 'mplus': case 'mminus': this.memAdd(k, sh.val, sh.items); return;
      }
      if (k === 'frac' && !isLine()) {
        this.shown = null; this.ed.clear(); this.ed.insertTpl('frac'); this.ed.root[0].s[0] = [tok('Ans')]; this.ed.path = [[0, 1]]; this.ed.i = 0; return;
      }
      if (ANS_CONT.has(k)) { this.shown = null; this.ed.setRoot([tok('Ans')]); editKey(this.ed, k); return; }
      if (isInsertKey(k)) { this.shown = null; this.ed.clear(); editKey(this.ed, k); return; }
      return;
    }
    switch (k) {
      case 'ac': this.clear(); return;
      case 'exe':
        if (this.opts.onExe) { this.opts.onExe(this.ed.root, this); return; }
        this.execute(); return;
      case 'up': if (this.ed.empty) { this.histMove(-1); return; } this.ed.vert(-1); return;
      case 'down': this.ed.vert(1); return;
      case 'mplus': case 'mminus': {
        if (this.ed.empty) return;
        const items = clone(this.ed.root);
        const val = this.execute(items, { suffix: k === 'mplus' ? 'M+' : 'M−' });
        if (val) this.memAdd(k, val, items, true);
        return;
      }
      case 'sd': case 'eng': case 'engL': case 'dms': case 'FACT': case 'mixconv':
        if (k === 'dms') { editKey(this.ed, 'dms'); return; }
        return;
    }
    editKey(this.ed, k);
  }
  memAdd(k, val, items, already) {
    const v = val.T === 'pair' ? val.a : val.T === 'qr' ? val.q : val;
    if (v.T !== 'R' && v.T !== 'C') return;
    try {
      const r = X.real(v);
      st.vars.M = k === 'mplus' ? K.radd(st.vars.M, r) : K.rsub(st.vars.M, r);
    } catch (e) { showError(e, () => {}); return; }
    if (!already) {
      setAns(v);
      this.shown = { items: [tok('Ans')], val: v, o: {}, suffix: k === 'mplus' ? 'M+' : 'M−' };
    }
  }
  render() {
    const o = dopts();
    if (this.prompt) {
      const p = this.prompt;
      const name = p.vars[p.idx];
      const cur = st.vars[name];
      const body = p.ed.empty ? X.valueHTML(cur, o) : X.renderList(p.ed.root, o, { path: p.ed.path, i: p.ed.i });
      const head = p.type === 'solve' && name === p.solveVar ? `<div class="sub">Solve for ${name}</div>` : '';
      return `<div class="calc-scr">${head}<div class="in">${name}?</div><div class="out ${p.ed.empty ? '' : 'left'}"><span class="res">${body}</span></div></div>`;
    }
    if (this.solveRes) {
      const s = this.solveRes;
      return `<div class="calc-scr solve"><div class="in"><span class="ln">${X.renderList(s.items, o, null)}</span></div>`
        + `<div class="row2"><span>${s.v}=</span><span class="r">${X.valueHTML(s.x, dopts({ dec: true }))}</span></div>`
        + `<div class="row2 small"><span>L−R=</span><span class="r">${X.valueHTML(s.lr, o)}</span></div></div>`;
    }
    const pre = this.opts.prefix ? `<span class="t pre">${this.opts.prefix}</span>` : '';
    if (this.shown) {
      const sh = this.shown;
      const so = dopts(sh.o);
      if (sh.o.mixedFlip) so.mixed = !so.mixed;
      so.fracInput = X.containsTok(sh.items, (it) => it.v === '⌟');
      let out;
      try {
        if (sh.val.T === 'M') out = '<span class="t">MatAns</span>';
        else if (sh.val.T === 'V') out = '<span class="t">VctAns</span>';
        else out = X.valueHTML(sh.val, so);
      } catch (e) { out = '<span class="t">Math ERROR</span>'; }
      const suf = sh.suffix ? `<span class="op">${sh.suffix}</span>` : '';
      const baseTag = st.mode === 'BASEN' ? `<span class="basetag">${{ 10: 'Dec', 16: 'Hex', 2: 'Bin', 8: 'Oct' }[st.base]}</span>` : '';
      return `<div class="calc-scr"><div class="in"><span class="ln">${pre}${X.renderList(sh.items, o, null)}${suf}</span></div><div class="out">${baseTag}<span class="res">${out}</span></div></div>`;
    }
    const baseTag = st.mode === 'BASEN' ? `<span class="basetag">${{ 10: 'Dec', 16: 'Hex', 2: 'Bin', 8: 'Oct' }[st.base]}</span>` : '';
    const curInfo = { path: this.ed.path, i: this.ed.i };
    return `<div class="calc-scr"><div class="in${this.ed.wrap ? ' wrap' : ''}"><span class="ln">${pre}${X.renderList(this.ed.root, o, curInfo)}</span></div><div class="out">${baseTag}</div></div>`;
  }
}
function setAns(v) { if (v.T === 'R' || v.T === 'C') { st.preAns = st.ans; st.ans = v; } }

// ---------- generic grid / spreadsheet editor
// cfg: { cols:[names], rowCount():n, get(r,c), set(r,c,R), del(r), maxRows, grow, readOnly, move:'down'|'right', onExe(), onAC(), title }
function gridScreen(cfg) {
  let r = 0, c = 0, topRow = 0, ed = null;
  const vis = 3;
  const rows = () => cfg.rowCount() + (cfg.grow && cfg.rowCount() < cfg.maxRows ? 1 : 0);
  const clampTop = () => { if (r < topRow) topRow = r; if (r >= topRow + vis) topRow = r - vis + 1; };
  const scr = {
    kind: 'grid',
    arrows() { return { up: topRow > 0, down: topRow + vis < rows() }; },
    render() {
      const o = dopts();
      const n = rows();
      let h = '<table class="grid"><tr><th></th>' + cfg.cols.map((cn, j) => `<th class="${j === c ? 'hc' : ''}">${cn}</th>`).join('') + '</tr>';
      for (let i = topRow; i < topRow + vis; i++) {
        if (i >= n) { h += '<tr><td class="rn"></td>' + cfg.cols.map(() => '<td></td>').join('') + '</tr>'; continue; }
        h += `<tr><td class="rn">${cfg.rowLabel ? cfg.rowLabel(i) : i + 1}</td>`;
        cfg.cols.forEach((_, j) => {
          const v = i < cfg.rowCount() ? cfg.get(i, j) : null;
          const sel = i === r && j === c;
          h += `<td class="${sel ? 'sel' : ''}">${v === undefined ? '' : esc(v === null ? '' : typeof v === 'string' ? v : X.cellText(v, o))}</td>`;
        });
        h += '</tr>';
      }
      h += '</table>';
      let bottom = '';
      if (ed) bottom = `<div class="gin">${X.renderList(ed.root, o, { path: ed.path, i: ed.i })}</div>`;
      else {
        const v = r < cfg.rowCount() ? cfg.get(r, c) : null;
        bottom = `<div class="gval">${v && typeof v !== 'string' ? X.valueHTML(v, o) : v ? esc(v) : ''}</div>`;
      }
      return `<div class="grid-scr">${cfg.title ? `<div class="gtitle">${cfg.title}</div>` : ''}${h}${bottom}</div>`;
    },
    key(k) {
      if (ed) {
        if (k === 'exe') {
          let val;
          try { val = X.real(X.evaluate(ed.root, ctx())); } catch (e) { showError(e, () => {}); return; }
          cfg.set(r, c, val); ed = null; advance(); return;
        }
        if (k === 'ac') { ed = null; return; }
        if (k === 'up' || k === 'down') { ed = null; }
        else { editKey(ed, k); return; }
      }
      switch (k) {
        case 'up': if (r > 0) r--; clampTop(); return;
        case 'down': if (r < rows() - 1) r++; clampTop(); return;
        case 'left': if (c > 0) c--; return;
        case 'right': if (c < cfg.cols.length - 1) c++; return;
        case 'exe': if (cfg.onExe) cfg.onExe(); return;
        case 'ac': if (cfg.onAC) cfg.onAC(); return;
        case 'del': if (cfg.del && r < cfg.rowCount()) { cfg.del(r); if (r >= rows()) r = Math.max(0, rows() - 1); clampTop(); } return;
      }
      if (!cfg.readOnly && (cfg.editable ? cfg.editable(r, c) : true) && isInsertKey(k)) { ed = new Editor(); editKey(ed, k); }
    },
  };
  function advance() {
    if (cfg.move === 'right') {
      if (c < cfg.cols.length - 1) c++;
      else if (r < rows() - 1) { r++; c = 0; }
    } else if (r < rows() - 1) r++;
    clampTop();
  }
  return scr;
}
function gridView(title, val) {
  const isM = val.T === 'M';
  const rowsN = isM ? val.a.length : 1;
  const colsN = isM ? val.a[0].length : val.a.length;
  return gridScreen({
    title, cols: Array.from({ length: colsN }, (_, j) => String(j + 1)), readOnly: true, move: 'right',
    rowCount: () => rowsN, get: (r, c) => (isM ? val.a[r][c] : val.a[c]),
    onAC: () => pop(), onExe: () => pop(),
  });
}

// ---------- parameter list (DIST Var, TABLE range)
function paramScreen(title, fields, onDone, opts) {
  opts = opts || {};
  let idx = 0, ed = null, topRow = 0;
  const vis = 3;
  const s = {
    kind: 'param',
    arrows() { return { up: topRow > 0, down: topRow + vis < fields.length }; },
    render() {
      const o = dopts();
      let h = title ? `<div class="ptitle">${title}</div>` : '';
      h += '<div class="plist">';
      const show = title ? vis - 1 : vis;
      if (idx < topRow) topRow = idx; if (idx >= topRow + show) topRow = idx - show + 1;
      for (let i = topRow; i < Math.min(fields.length, topRow + show); i++) {
        const f = fields[i];
        const val = i === idx && ed ? X.renderList(ed.root, o, { path: ed.path, i: ed.i }) : f.value ? X.valueHTML(f.value, o) : '';
        h += `<div class="prow${i === idx ? ' cur-row' : ''}"><span class="pl">${f.label}</span><span class="pv">${val}${i === idx && !ed ? '<span class="cur"></span>' : ''}</span></div>`;
      }
      h += '</div>';
      return h;
    },
    key(k) {
      if (k === 'exe') {
        if (ed) {
          if (!ed.empty) { try { fields[idx].value = X.real(X.evaluate(ed.root, ctx())); } catch (e) { showError(e, () => {}); return; } }
          ed = null;
        }
        if (idx < fields.length - 1) idx++;
        else onDone(fields.map((f) => f.value));
        return;
      }
      if (k === 'ac') { if (ed) ed = null; else if (opts.onAC) opts.onAC(); return; }
      if (!ed && k === 'up') { if (idx > 0) idx--; return; }
      if (!ed && k === 'down') { if (idx < fields.length - 1) idx++; return; }
      if (!ed && k === 'del') return;
      if (isInsertKey(k) || (ed && ['left', 'right', 'del', 'up', 'down', 'ins'].includes(k))) {
        if (!ed) ed = new Editor();
        editKey(ed, k);
      }
    },
  };
  return s;
}
// ---------- result list (EQN solutions, DIST results)
function resultList(items, onBack) {
  let i = 0;
  return {
    kind: 'result',
    arrows() { return { up: i > 0, down: i < items.length - 1 }; },
    render() {
      const it = items[i];
      return `<div class="calc-scr res-list"><div class="in">${it.label}</div><div class="out"><span class="res">${it.html()}</span></div></div>`;
    },
    key(k) {
      if (k === 'down') { if (i < items.length - 1) i++; return; }
      if (k === 'up') { if (i > 0) i--; return; }
      if (k === 'exe') { if (i < items.length - 1) i++; else onBack(); return; }
      if (k === 'ac') { onBack(); return; }
      if (k === 'sd') { items[i].dec = !items[i].dec; return; }
    },
  };
}

// ================================================================ modes
function enterMode(m) {
  st.mode = m;
  st.stack = [];
  st.shift = st.alpha = st.sto = st.rcl = false;
  switch (m) {
    case 'COMP': case 'CMPLX': push(new CalcScreen()); break;
    case 'BASEN': st.base = 10; push(new CalcScreen()); break;
    case 'STAT': push(new CalcScreen()); push(statTypeMenu(true)); break;
    case 'EQN': push(eqnTypeMenu()); break;
    case 'MATRIX': push(new CalcScreen()); push(chooseLin('MAT', 'dim', true)); break;
    case 'VECTOR': push(new CalcScreen()); push(chooseLin('VCT', 'dim', true)); break;
    case 'TABLE': startTable(); break;
    case 'DIST': push(distMenu()); break;
  }
}
function modeMenu() {
  const it = (label, m) => ({ label, fn: () => enterMode(m) });
  return menuScreen([
    [it('COMP', 'COMP'), it('CMPLX', 'CMPLX'), it('STAT', 'STAT'), it('BASE-N', 'BASEN'), it('EQN', 'EQN'), it('MATRIX', 'MATRIX'), it('TABLE', 'TABLE'), it('VECTOR', 'VECTOR')],
    [it('DIST', 'DIST')],
  ]);
}
// ---------- SETUP
function setupMenu() {
  const done = () => { returnToBase(); };
  const sub = (title, items) => () => push(menuScreen([items.map(([l, f]) => ({ label: l, fn: () => { f(); done(); } }))], { cols: 1, title }));
  const S = st.setup;
  return menuScreen([
    [
      { label: 'MthIO', fn: sub('', [['MathO', () => { S.io = 'Math'; S.out = 'MathO'; }], ['LineO', () => { S.io = 'Math'; S.out = 'LineO'; }]]) },
      { label: 'LineIO', fn: () => { S.io = 'Line'; S.out = 'LineO'; done(); } },
      { label: 'Deg', fn: () => { S.ang = 'D'; done(); } },
      { label: 'Rad', fn: () => { S.ang = 'R'; done(); } },
      { label: 'Gra', fn: () => { S.ang = 'G'; done(); } },
      { label: 'Fix', fn: () => push(digitPrompt('Fix&nbsp;&nbsp;0~9?', 0, 9, (n) => { S.disp = { t: 'Fix', n }; done(); })) },
      { label: 'Sci', fn: () => push(digitPrompt('Sci&nbsp;&nbsp;0~9?', 0, 9, (n) => { S.disp = { t: 'Sci', n }; done(); })) },
      { label: 'Norm', fn: () => push(digitPrompt('Norm&nbsp;&nbsp;1~2?', 1, 2, (n) => { S.disp = { t: 'Norm', n }; done(); })) },
    ],
    [
      { label: 'a<span class="mfr">b/c</span>', fn: () => { S.frac = 'ab/c'; done(); } },
      { label: 'd/c', fn: () => { S.frac = 'd/c'; done(); } },
      { label: 'CMPLX', fn: sub('', [['a+b<i>i</i>', () => { S.cmplx = 'a+bi'; }], ['r∠θ', () => { S.cmplx = 'r∠θ'; }]]) },
      { label: 'STAT', fn: sub('Frequency?', [['ON', () => { S.freq = true; }], ['OFF', () => { S.freq = false; }]]) },
      { label: 'TABLE', fn: sub('', [['f(x)', () => { S.table = 1; }], ['f(x),g(x)', () => { S.table = 2; }]]) },
      { label: 'Disp', fn: sub('', [['Dot', () => { S.comma = false; }], ['Comma', () => { S.comma = true; }]]) },
      { label: '◀CONT▶', fn: () => push(contrastScreen()) },
    ],
  ]);
}
function contrastScreen() {
  return {
    kind: 'menu',
    render() {
      const n = st.setup.contrast;
      return `<div class="prompt"><div>LIGHT&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;DARK</div><div class="cont">[◀]&nbsp;<span class="bar">${'■'.repeat(n)}${'□'.repeat(9 - n)}</span>&nbsp;[▶]</div></div>`;
    },
    key(k) {
      if (k === 'left' && st.setup.contrast > 1) st.setup.contrast--;
      else if (k === 'right' && st.setup.contrast < 9) st.setup.contrast++;
      else if (k === 'ac') returnToBase();
    },
  };
}
// back to the mode's base screen, clearing input
function returnToBase() {
  while (st.stack.length > 1) st.stack.pop();
  const b = st.stack[0];
  if (b && b.clear) b.clear();
}
function clrMenu() {
  return menuScreen([[
    { label: 'Setup', fn: () => replaceTop(confirmScreen('Reset Setup?', () => { st.setup = clone(DEFAULT_SETUP); doneMsg(); })) },
    { label: 'Memory', fn: () => replaceTop(confirmScreen('Clear Memory?', () => { resetMemory(); doneMsg(); })) },
    { label: 'All', fn: () => replaceTop(confirmScreen('Reset All?', () => { st.setup = clone(DEFAULT_SETUP); resetMemory(); st.statRows = []; enterMode('COMP'); doneMsg(); })) },
  ]], { cols: 1, title: 'Clear?' });
}
function doneMsg() {
  if (top().kind === 'menu') st.stack.pop();
  push(messageScreen(['Done', 'Press [AC] Key'], () => returnToBase()));
}
function hypMenu() {
  const it = (l, t) => ({ label: l, fn: () => { pop(); top().key('tok:' + t); } });
  return menuScreen([[it('sinh', 'sinh('), it('cosh', 'cosh('), it('tanh', 'tanh('), it('sinh⁻¹', 'sinh⁻¹('), it('cosh⁻¹', 'cosh⁻¹('), it('tanh⁻¹', 'tanh⁻¹(')]]);
}
function drgMenu() {
  const it = (l, t) => ({ label: l, fn: () => { pop(); top().key('tok:' + t); } });
  return menuScreen([[it('°', 'drgD'), it('ʳ', 'drgR'), it('ᵍ', 'drgG')]], { cols: 3 });
}
function insertMenu(pages, cols) {
  return menuScreen(pages.map((p) => p.map(([l, t]) => (l ? { label: l, fn: () => { pop(); top().key(t.startsWith('tok:') ? t : 'tok:' + t); } } : null))), { cols: cols || 2 });
}
function constPrompt() {
  return digitPrompt('CONST<br>Input 01~40?', 1, 40, (n) => { pop(); top().key('const:' + n); }, 2);
}
function convPrompt() {
  return digitPrompt('CONV<br>Input 01~40?', 1, 40, (n) => { pop(); top().key('conv:' + n); }, 2);
}

// ---------- STAT
function statTypeMenu(initial) {
  const items = STAT_TYPES.map((t) => ({
    label: STAT_TYPE_LABEL[t].replace('X²', 'X<sup>2</sup>').replace('e^X', 'e^X'),
    fn: () => { if (t !== st.statType) st.statRows = []; st.statType = t; if (initial) { st.statRows = []; } pop(); openStatEditor(); },
  }));
  return menuScreen([items], { onCancel: initial ? () => { pop(); openStatEditor(); } : null });
}
function openStatEditor() {
  const two = st.statType !== '1-VAR';
  const cols = two ? ['X', 'Y'] : ['X'];
  if (st.setup.freq) cols.push('FREQ');
  const maxRows = two ? (st.setup.freq ? 26 : 40) : (st.setup.freq ? 40 : 80);
  const fi = st.setup.freq ? cols.length - 1 : -1;
  push(gridScreen({
    cols, grow: true, maxRows, move: 'down',
    rowCount: () => st.statRows.length,
    get: (r, c) => { const row = st.statRows[r]; return c === fi ? row.f : c === 0 ? row.x : row.y; },
    set: (r, c, v) => {
      if (r >= st.statRows.length) st.statRows.push({ x: K.R0(), y: K.R0(), f: K.R1() });
      const row = st.statRows[r];
      if (c === fi) row.f = v; else if (c === 0) row.x = v; else row.y = v;
    },
    del: (r) => st.statRows.splice(r, 1),
    onAC: () => { pop(); },
  }));
}
function statMenu() {
  const two = st.statType !== '1-VAR';
  const ins = (l, t) => ({ label: l, fn: () => { returnToCalc(); top().key('tok:' + t); } });
  const subm = (pages) => () => push(menuScreen(pages.map((p) => p.map(([l, t]) => ins(l, t)))));
  const items = [
    { label: 'Type', fn: () => { pop(); push(statTypeMenu(false)); } },
    { label: 'Data', fn: () => { returnToCalc(); openStatEditor(); } },
    { label: 'Sum', fn: subm(two ? [[['Σx²', 'Σx²'], ['Σx', 'Σx'], ['Σy²', 'Σy²'], ['Σy', 'Σy'], ['Σxy', 'Σxy'], ['Σx³', 'Σx³'], ['Σx²y', 'Σx²y'], ['Σx⁴', 'Σx⁴']]] : [[['Σx²', 'Σx²'], ['Σx', 'Σx']]]) },
    { label: 'Var', fn: subm(two ? [[['n', 'n'], ['x̄', 'x̄'], ['σx', 'σx'], ['sx', 'sx'], ['ȳ', 'ȳ'], ['σy', 'σy'], ['sy', 'sy']]] : [[['n', 'n'], ['x̄', 'x̄'], ['σx', 'σx'], ['sx', 'sx']]]) },
  ];
  if (two) {
    const quad = st.statType === '_+CX²';
    items.push({ label: 'Reg', fn: subm(quad ? [[['A', 'stA'], ['B', 'stB'], ['C', 'stC'], ['x̂₁', 'x̂1'], ['x̂₂', 'x̂2'], ['ŷ', 'ŷ']]] : [[['A', 'stA'], ['B', 'stB'], ['r', 'r'], ['x̂', 'x̂'], ['ŷ', 'ŷ']]]) });
    items.push({ label: 'MinMax', fn: subm([[['minX', 'minX'], ['maxX', 'maxX'], ['minY', 'minY'], ['maxY', 'maxY']]]) });
  } else {
    items.push({ label: 'MinMax', fn: subm([[['minX', 'minX'], ['maxX', 'maxX'], ['Q₁', 'Q1'], ['med', 'med'], ['Q₃', 'Q3']]]) });
  }
  return menuScreen([items]);
}
function returnToCalc() { while (st.stack.length > 1) st.stack.pop(); }

// ---------- EQN
const EQN_TYPES = [
  { label: 'a<sub>n</sub>X+b<sub>n</sub>Y=c<sub>n</sub>', cols: ['a', 'b', 'c'], rows: 2 },
  { label: 'a<sub>n</sub>X+b<sub>n</sub>Y+c<sub>n</sub>Z=d<sub>n</sub>', cols: ['a', 'b', 'c', 'd'], rows: 3 },
  { label: 'aX<sup>2</sup>+bX+c=0', cols: ['a', 'b', 'c'], rows: 1 },
  { label: 'aX<sup>3</sup>+bX<sup>2</sup>+cX+d=0', cols: ['a', 'b', 'c', 'd'], rows: 1 },
];
function eqnTypeMenu() {
  return menuScreen([EQN_TYPES.map((t, i) => ({ label: t.label, fn: () => { st.eqnType = i; st.stack = []; openEqnEditor(); } }))], { cols: 1, onCancel: () => {} });
}
function openEqnEditor() {
  const T = EQN_TYPES[st.eqnType];
  const key = 't' + st.eqnType;
  if (!st.eqnCoef[key]) st.eqnCoef[key] = Array.from({ length: T.rows }, () => T.cols.map(() => K.R0()));
  const A = st.eqnCoef[key];
  push(gridScreen({
    cols: T.cols, move: 'right', rowCount: () => T.rows,
    get: (r, c) => A[r][c], set: (r, c, v) => { A[r][c] = v; },
    onExe: () => solveEqn(st.eqnType, A),
    onAC: () => {},
  }));
}
function solveEqn(type, A) {
  let items;
  try {
    if (type <= 1) items = solveLinear(A, type === 0 ? 2 : 3);
    else if (type === 2) items = solveQuad(A[0][0], A[0][1], A[0][2]);
    else items = solveCubic(A[0]);
  } catch (e) {
    if (e && (e.noSol || e.inf)) { push(messageScreen([e.noSol ? 'No Solution' : 'Infinite Sol', ''], () => {})); return; }
    showError(e, () => {}); return;
  }
  push(resultList(items.map((it) => ({ label: it.label, html() { return X.valueHTML(it.val, dopts({ dec: this.dec })); } })), () => pop()));
  const first = items[0];
  if (first && first.val.T === 'R') setAns(first.val);
}
function solveLinear(A, n) {
  const M = K.M(A.map((row) => row.slice(0, n)));
  const b = A.map((row) => row[n]);
  const det = K.mdet(M);
  if (K.isZero(det)) {
    // distinguish no solution vs infinite: compare rank of augmented matrix
    const rank = (rows) => {
      const a = rows.map((r) => r.map((x) => x.v)); let rk = 0;
      const cols = a[0].length;
      for (let c = 0; c < cols && rk < a.length; c++) {
        let p = rk; for (let i = rk + 1; i < a.length; i++) if (Math.abs(a[i][c]) > Math.abs(a[p][c])) p = i;
        if (Math.abs(a[p][c]) < 1e-12) continue;
        [a[p], a[rk]] = [a[rk], a[p]];
        for (let i = 0; i < a.length; i++) if (i !== rk) { const f = a[i][c] / a[rk][c]; for (let j = c; j < cols; j++) a[i][j] -= f * a[rk][j]; }
        rk++;
      }
      return rk;
    };
    const r1 = rank(A.map((row) => row.slice(0, n))), r2 = rank(A);
    throw r1 < r2 ? { noSol: true } : { inf: true };
  }
  const inv = K.minv(M);
  const sol = inv.a.map((row) => row.reduce((s, x, j) => K.radd(s, K.rmul(x, b[j])), K.R0()));
  return sol.map((v, i) => ({ label: ['X', 'Y', 'Z'][i] + '=', val: v }));
}
function solveQuad(a, b, c) {
  if (K.isZero(a)) throw K.err('Math');
  const D = K.rsub(K.rmul(b, b), K.rmul(K.RQ(4), K.rmul(a, c)));
  const two_a = K.rmul(K.RQ(2), a);
  const mb = K.rneg(b);
  if (K.isZero(D) || Math.abs(D.v) < 1e-300) {
    return [{ label: 'X=', val: K.rdiv(mb, two_a) }];
  }
  if (D.v > 0) {
    const s = K.rsqrt(D);
    let x1 = K.rdiv(K.radd(mb, s), two_a), x2 = K.rdiv(K.rsub(mb, s), two_a);
    return [{ label: 'X<sub>1</sub>=', val: x1 }, { label: 'X<sub>2</sub>=', val: x2 }];
  }
  const re = K.rdiv(mb, two_a), im = K.rdiv(K.rsqrt(K.rneg(D)), two_a);
  return [{ label: 'X<sub>1</sub>=', val: K.C(re, K.rabs(im)) }, { label: 'X<sub>2</sub>=', val: K.C(re, K.rneg(K.rabs(im))) }];
}
function solveCubic(co) {
  const [a, b, c, d] = co;
  if (K.isZero(a)) throw K.err('Math');
  const lab = (i) => `X<sub>${i}</sub>=`;
  // exact rational root search
  const qs = co.map(K.ratOf);
  if (qs.every((q) => q)) {
    let L = 1n; for (const q of qs) L = L * q.d / K.bgcd(L, q.d);
    const I = qs.map((q) => q.n * (L / q.d));
    const divs = (n) => { n = K.babs(n); const out = []; if (n > 1000000n) return null; for (let i = 1n; i <= n; i++) if (n % i === 0n) out.push(i); return out; };
    let root = null;
    if (I[3] === 0n) root = K.Q0;
    else {
      const P = divs(I[3]), Qd = divs(I[0]);
      if (P && Qd) {
        outer: for (const p of P) for (const q of Qd) for (const sg of [1n, -1n]) {
          const r = K.Q(sg * p, q);
          // evaluate I0 r^3 + I1 r^2 + I2 r + I3 exactly
          const v = I[0] * r.n ** 3n + I[1] * r.n ** 2n * r.d + I[2] * r.n * r.d ** 2n + I[3] * r.d ** 3n;
          if (v === 0n) { root = r; break outer; }
        }
      }
    }
    if (root) {
      const rR = K.RX(K.Xr(root));
      // synthetic division: a x^2 + (b + a r) x + (c + (b + a r) r)
      const b2 = K.radd(b, K.rmul(a, rR));
      const c2 = K.radd(c, K.rmul(b2, rR));
      const rest = solveQuad(a, b2, c2);
      const all = [rR].concat(rest.map((x) => x.val));
      if (rest.length === 1) all.push(rest[0].val);
      // order: real roots ascending, complex last
      const reals = all.filter((v) => v.T === 'R').sort((p, q) => p.v - q.v);
      const uniq = [];
      for (const v of reals) if (!uniq.some((u) => Math.abs(u.v - v.v) < 1e-12)) uniq.push(v);
      const cx = all.filter((v) => v.T === 'C');
      const out = uniq.concat(cx);
      if (out.length === 1) return [{ label: 'X=', val: out[0] }];
      return out.map((v, i) => ({ label: lab(i + 1), val: v }));
    }
  }
  // numeric: Durand–Kerner on monic polynomial
  const A0 = a.v, p = [b.v / A0, c.v / A0, d.v / A0];
  const f = (z) => { // z^3 + p0 z^2 + p1 z + p2 (complex)
    let re = 1, im = 0;
    const mul = (ar, ai, br, bi) => [ar * br - ai * bi, ar * bi + ai * br];
    [re, im] = [z[0], z[1]];
    let r = [re + p[0], im];
    r = mul(r[0], r[1], z[0], z[1]); r = [r[0] + p[1], r[1]];
    r = mul(r[0], r[1], z[0], z[1]); r = [r[0] + p[2], r[1]];
    return r;
  };
  let z = [[0.4, 0.9], [-0.65, 0.72], [0.9, -0.3]];
  for (let it = 0; it < 500; it++) {
    let delta = 0;
    z = z.map((zi, i) => {
      let den = [1, 0];
      z.forEach((zj, j) => { if (i !== j) { const dr = zi[0] - zj[0], di = zi[1] - zj[1]; den = [den[0] * dr - den[1] * di, den[0] * di + den[1] * dr]; } });
      const num = f(zi); const m = den[0] ** 2 + den[1] ** 2;
      const q = [(num[0] * den[0] + num[1] * den[1]) / m, (num[1] * den[0] - num[0] * den[1]) / m];
      delta = Math.max(delta, Math.hypot(q[0], q[1]));
      return [zi[0] - q[0], zi[1] - q[1]];
    });
    if (delta < 1e-16) break;
  }
  const clean = (v) => K.RN(Math.abs(v) < 1e-13 ? 0 : Number(v.toPrecision(14)));
  const reals = z.filter((w) => Math.abs(w[1]) < 1e-9 * Math.max(1, Math.abs(w[0]))).map((w) => clean(w[0])).sort((x, y) => x.v - y.v);
  const cx = z.filter((w) => Math.abs(w[1]) >= 1e-9 * Math.max(1, Math.abs(w[0]))).sort((x, y) => y[1] - x[1]).map((w) => K.C(clean(w[0]), clean(w[1])));
  const out = reals.concat(cx);
  return out.map((v, i) => ({ label: lab(i + 1), val: v }));
}

// ---------- MATRIX / VECTOR
const MAT_DIMS = [[3, 3], [3, 2], [3, 1], [2, 3], [2, 2], [2, 1], [1, 3], [1, 2]];
function chooseLin(kind, action, initial) {
  const isM = kind === 'MAT';
  const names = ['A', 'B', 'C'];
  const title = isM ? 'Matrix?' : 'Vector?';
  return menuScreen([names.map((n) => ({
    label: (isM ? 'Mat' : 'Vct') + n,
    fn: () => {
      const store = isM ? st.mats : st.vcts;
      if (action === 'data' && store[n]) { replaceTop(linEditor(kind, n)); return; }
      replaceTop(isM
        ? menuScreen([MAT_DIMS.map(([r, c]) => ({ label: `${r}×${c}`, fn: () => { st.mats[n] = K.M(Array.from({ length: r }, () => Array.from({ length: c }, () => K.R0()))); replaceTop(linEditor(kind, n)); } }))], { title: `Mat${n}(m×n)&nbsp;&nbsp;m×n?` })
        : menuScreen([[3, 2].map((d) => ({ label: String(d), fn: () => { st.vcts[n] = K.V(Array.from({ length: d }, () => K.R0())); replaceTop(linEditor(kind, n)); } }))], { title: `Vct${n}(m)&nbsp;&nbsp;m?` }));
    },
  }))], { cols: 1, title, onCancel: () => pop() });
}
function linEditor(kind, n) {
  const isM = kind === 'MAT';
  const val = isM ? st.mats[n] : st.vcts[n];
  const rowsN = isM ? val.a.length : 1, colsN = isM ? val.a[0].length : val.a.length;
  return gridScreen({
    title: (isM ? 'Mat' : 'Vct') + n, cols: Array.from({ length: colsN }, (_, j) => String(j + 1)), move: 'right',
    rowCount: () => rowsN, get: (r, c) => (isM ? val.a[r][c] : val.a[c]),
    set: (r, c, v) => { if (isM) val.a[r][c] = v; else val.a[c] = v; },
    onAC: () => pop(),
  });
}
function matMenu() {
  const ins = (l, t) => ({ label: l, fn: () => { pop(); top().key('tok:' + t); } });
  return menuScreen([[
    { label: 'Dim', fn: () => replaceTop(chooseLin('MAT', 'dim')) },
    { label: 'Data', fn: () => replaceTop(chooseLin('MAT', 'data')) },
    ins('MatA', 'MatA'), ins('MatB', 'MatB'), ins('MatC', 'MatC'), ins('MatAns', 'MatAns'), ins('det', 'det('), ins('Trn', 'Trn('),
  ]]);
}
function vctMenu() {
  const ins = (l, t) => ({ label: l, fn: () => { pop(); top().key('tok:' + t); } });
  return menuScreen([[
    { label: 'Dim', fn: () => replaceTop(chooseLin('VCT', 'dim')) },
    { label: 'Data', fn: () => replaceTop(chooseLin('VCT', 'data')) },
    ins('VctA', 'VctA'), ins('VctB', 'VctB'), ins('VctC', 'VctC'), ins('VctAns', 'VctAns'), ins('Dot', 'dot'),
  ]]);
}

// ---------- TABLE
function startTable() {
  st.stack = [];
  const fScreen = new CalcScreen({
    prefix: 'f(X)=',
    onExe: (items, scr) => {
      if (!items.length) return;
      st.tableF = clone(items);
      if (st.setup.table === 2) {
        const g = new CalcScreen({ prefix: 'g(X)=', onExe: (it2) => { st.tableG = clone(it2); askRange(); } });
        if (st.tableG) g.ed.setRoot(clone(st.tableG));
        push(g);
      } else { st.tableG = null; askRange(); }
    },
    keyHook: (k) => k === 'calc' || k === 'solve',
  });
  if (st.tableF) fScreen.ed.setRoot(clone(st.tableF));
  push(fScreen);
}
function askRange() {
  const R = st.tableRange;
  push(paramScreen('', [{ label: 'Start?', value: R.start }, { label: 'End?', value: R.end }, { label: 'Step?', value: R.step }], (vals) => {
    st.tableRange = { start: vals[0], end: vals[1], step: vals[2] };
    buildTable();
  }, { onAC: () => pop() }));
}
function buildTable() {
  const { start, end, step } = st.tableRange;
  const maxRows = st.tableG ? 20 : 30;
  if (step.v === 0 || (end.v - start.v) / step.v < 0) { showError(K.err('Range'), () => {}); return; }
  const n = Math.floor((end.v - start.v) / step.v + 1e-9) + 1;
  if (n > maxRows) { showError(K.err('Range'), () => {}); return; }
  const rows = [];
  let x = start;
  const evalAt = (items, xv) => {
    try {
      const c = ctx(); c.vars = Object.assign({}, st.vars, { X: xv });
      return X.real(X.evaluate(items, c));
    } catch (e) { return 'ERROR'; }
  };
  for (let i = 0; i < n; i++) {
    rows.push([x, evalAt(st.tableF, x)].concat(st.tableG ? [evalAt(st.tableG, x)] : []));
    x = K.radd(x, step);
  }
  const cols = ['X', 'f(X)'].concat(st.tableG ? ['g(X)'] : []);
  push(gridScreen({
    cols, readOnly: true, rowCount: () => rows.length, get: (r, c) => rows[r][c],
    onAC: () => { st.stack = []; startTable(); },
    onExe: () => {},
  }));
}

// ---------- DIST
const DISTS = [
  { label: 'Normal PD', fields: [['x', 0], ['σ', 1], ['μ', 0]], res: 'p=', f: (v) => K.DIST.normPD(v[0], v[1], v[2]) },
  { label: 'Normal CD', fields: [['Lower', 0], ['Upper', 0], ['σ', 1], ['μ', 0]], res: 'P=', f: (v) => K.DIST.normCD(v[0], v[1], v[2], v[3]) },
  { label: 'Inverse Normal', fields: [['Area', 0], ['σ', 1], ['μ', 0]], res: 'xInv=', f: (v) => K.DIST.invNorm(v[0], v[1], v[2]), sub: 'Tail:Left' },
  { label: 'Binomial PD', fields: [['x', 0], ['N', 0], ['p', 0]], res: 'p=', f: (v) => K.DIST.binPD(v[0], v[1], v[2]), list: true },
  { label: 'Binomial CD', fields: [['x', 0], ['N', 0], ['p', 0]], res: 'P=', f: (v) => K.DIST.binCD(v[0], v[1], v[2]), list: true },
  { label: 'Poisson PD', fields: [['x', 0], ['μ', 0]], res: 'p=', f: (v) => K.DIST.poiPD(v[0], v[1]), list: true },
  { label: 'Poisson CD', fields: [['x', 0], ['μ', 0]], res: 'P=', f: (v) => K.DIST.poiCD(v[0], v[1]), list: true },
];
const distParams = {};
function distMenu() {
  const items = DISTS.map((d, i) => ({
    label: d.label,
    fn: () => {
      st.stack = [];
      if (d.list) push(menuScreen([[{ label: 'List', fn: () => { st.stack = []; distList(i); } }, { label: 'Var', fn: () => { st.stack = []; distVar(i); } }]], { title: d.label, onCancel: () => { st.stack = []; push(distMenu()); } }));
      else distVar(i);
    },
  }));
  return menuScreen([items.slice(0, 4), items.slice(4)], { cols: 1, onCancel: () => {} });
}
function distVar(i) {
  const d = DISTS[i];
  const vals = distParams[i] || (distParams[i] = d.fields.map(([, v]) => K.RQ(v)));
  const fields = d.fields.map(([l], j) => ({ label: l + '&nbsp;:', value: vals[j] }));
  push(paramScreen(d.label, fields, (out) => {
    out.forEach((v, j) => { vals[j] = v; });
    let r;
    try { r = d.f(out.map((v) => v.v)); } catch (e) { showError(e, () => {}); return; }
    const val = K.RN(r);
    setAns(val);
    push(resultList([{ label: d.res, html: () => X.valueHTML(val, dopts({ dec: true })) }], () => pop()));
  }, { onAC: () => {} }));
}
function distList(i) {
  const d = DISTS[i];
  const xs = [];
  push(gridScreen({
    cols: ['X'], grow: true, maxRows: 25, move: 'down', title: d.label,
    rowCount: () => xs.length, get: (r) => xs[r], set: (r, c, v) => { xs[r] = v; }, del: (r) => xs.splice(r, 1),
    onAC: () => {},
    onExe: () => {
      if (!xs.length) return;
      const vals = distParams[i] || (distParams[i] = d.fields.map(([, v]) => K.RQ(v)));
      const fields = d.fields.slice(1).map(([l], j) => ({ label: l + '&nbsp;:', value: vals[j + 1] }));
      push(paramScreen(d.label, fields, (out) => {
        out.forEach((v, j) => { vals[j + 1] = v; });
        const res = xs.map((x) => { try { return K.RN(d.f([x.v].concat(out.map((v) => v.v)))); } catch (e) { return 'ERROR'; } });
        pop();
        push(gridScreen({ cols: ['X', 'Ans'], readOnly: true, rowCount: () => xs.length, get: (r, c) => (c ? res[r] : xs[r]), onAC: () => pop(), onExe: () => pop() }));
      }, { onAC: () => pop() }));
    },
  }));
}

// ================================================================ key resolution
// physical key -> { main, shift, alpha } logical codes
const KEYMAP = {
  SHIFT: {}, ALPHA: {}, MODE: { main: 'mode', shift: 'setup' }, ON: { main: 'on' },
  UP: { main: 'up' }, DOWN: { main: 'down' }, LEFT: { main: 'left' }, RIGHT: { main: 'right' },
  CALC: { main: 'calc', shift: 'solve', alpha: 'eqsign' }, INT: { main: 'int', shift: 'diff', alpha: 'colon' },
  INV: { main: 'inv', shift: 'fact' }, LOGB: { main: 'logb', shift: 'sigma' },
  FRAC: { main: 'frac', shift: 'mixed', alpha: 'divR' }, SQRT: { main: 'sqrt', shift: 'cbrt' }, SQ: { main: 'sq', shift: 'cube', base: 'dec' },
  POW: { main: 'pow', shift: 'xroot', base: 'hex' }, LOG: { main: 'log', shift: 'tenpow', base: 'bin' }, LN: { main: 'ln', shift: 'epow', base: 'oct' },
  NEG: { main: 'neg', shift: 'angle', alpha: 'vA', hex: 'hA' }, DMS: { main: 'dms', shift: 'FACT', alpha: 'vB', hex: 'hB' },
  HYP: { main: 'hyp', shift: 'abs', alpha: 'vC', hex: 'hC' }, SIN: { main: 'sin', shift: 'asin', alpha: 'vD', hex: 'hD' },
  COS: { main: 'cos', shift: 'acos', alpha: 'vE', hex: 'hE' }, TAN: { main: 'tan', shift: 'atan', alpha: 'vF', hex: 'hF' },
  RCL: { main: 'rcl', shift: 'sto' }, ENG: { main: 'eng', shift: 'engL', alpha: 'i' }, LP: { main: '(', shift: 'pct' },
  RP: { main: ')', shift: ';', alpha: 'vX' }, SD: { main: 'sd', shift: 'mixconv', alpha: 'vY' }, MPLUS: { main: 'mplus', shift: 'mminus', alpha: 'vM' },
  K7: { main: '7', shift: 'constMenu' }, K8: { main: '8', shift: 'convMenu' }, K9: { main: '9', shift: 'clr' }, DEL: { main: 'del', shift: 'ins' }, AC: { main: 'ac', shift: 'off' },
  K4: { main: '4', shift: 'matMenu' }, K5: { main: '5', shift: 'vctMenu' }, K6: { main: '6' }, MUL: { main: '*', shift: 'npr', alpha: 'gcd' }, DIV: { main: '/', shift: 'ncr', alpha: 'lcm' },
  K1: { main: '1', shift: 'statMenu' }, K2: { main: '2', shift: 'cmplxMenu' }, K3: { main: '3', shift: 'baseMenu' }, ADD: { main: '+', shift: 'pol' }, SUB: { main: '-', shift: 'rec' },
  K0: { main: '0', shift: 'rnd' }, DOT: { main: '.', shift: 'ran', alpha: 'ranint' }, EXP: { main: 'exp10', shift: 'pi', alpha: 'e' }, ANS: { main: 'ans', shift: 'drgMenu', alpha: 'preans' }, EXE: { main: 'exe' },
};
const VAR_OF = { NEG: 'A', DMS: 'B', HYP: 'C', SIN: 'D', COS: 'E', TAN: 'F', RP: 'X', SD: 'Y', MPLUS: 'M' };

// returns {code, layer} for the physical key press
function resolve(id) {
  const m = KEYMAP[id];
  if (!m) return null;
  if (st.sto || st.rcl) {
    if (VAR_OF[id]) return { code: (st.sto ? 'stoVar:' : 'rclVar:') + VAR_OF[id], layer: 'main' };
    if (id === 'AC') return { code: 'ac', layer: 'main' };
  }
  if (st.mode === 'BASEN' && !st.shift && !st.alpha) {
    if (m.base) return { code: m.base, layer: 'base' };
    if (m.hex) return { code: m.hex, layer: 'main' };
  }
  if (st.mode === 'CMPLX' && id === 'ENG' && !st.shift) return { code: 'i', layer: st.alpha ? 'alpha' : 'main' };
  if (st.shift && m.shift) return { code: m.shift, layer: 'shift' };
  if (st.alpha && m.alpha) return { code: m.alpha, layer: 'alpha' };
  if (st.shift || st.alpha) {
    // keys without that layer do nothing except clear the modifier (Casio ignores them)
    if (id.startsWith('K') || ['UP', 'DOWN', 'LEFT', 'RIGHT', 'AC', 'DEL', 'EXE', 'ON'].includes(id)) return { code: m.main, layer: 'main' };
    return { code: null, layer: 'none' };
  }
  return { code: m.main, layer: 'main' };
}

function press(id) {
  if (!st.on) { if (id === 'ON') { st.on = true; enterMode(st.mode); } return { layer: 'main' }; }
  if (id === 'SHIFT') { st.shift = !st.shift; st.alpha = false; return { layer: 'main' }; }
  if (id === 'ALPHA') { st.alpha = !st.alpha; st.shift = false; return { layer: 'main' }; }
  const r = resolve(id);
  st.shift = false; st.alpha = false;
  if (!r || !r.code) return r || {};
  const k = r.code;
  // handled globally
  if (k.startsWith('stoVar:') || k.startsWith('rclVar:')) { doStoRcl(k); return r; }
  st.sto = false; st.rcl = false;
  const t = top();
  switch (k) {
    case 'on': enterMode(st.mode); return r;
    case 'off': st.on = false; return r;
    case 'mode': if (t.kind === 'menu' && t.isModeMenu) return r; { const m = modeMenu(); m.isModeMenu = true; push(m); } return r;
    case 'setup': push(setupMenu()); return r;
    case 'clr': push(clrMenu()); return r;
    case 'sto': if (t.kind === 'calc') st.sto = true; return r;
    case 'rcl': if (t.kind === 'calc') st.rcl = true; return r;
  }
  if (t.kind === 'calc' || t.kind === 'grid' || t.kind === 'param') {
    switch (k) {
      case 'hyp': if (st.mode !== 'BASEN') push(hypMenu()); return r;
      case 'drgMenu': if (st.mode !== 'BASEN') push(drgMenu()); return r;
      case 'constMenu': if (st.mode !== 'BASEN') push(constPrompt()); return r;
      case 'convMenu': if (st.mode !== 'BASEN') push(convPrompt()); return r;
    }
  }
  if (t.kind === 'calc') {
    switch (k) {
      case 'statMenu': if (st.mode === 'STAT') push(statMenu()); else if (st.mode === 'DIST') { st.stack = []; push(distMenu()); } return r;
      case 'cmplxMenu': if (st.mode === 'CMPLX') push(insertMenu([[['arg', 'arg('], ['Conjg', 'Conjg('], ['▶r∠θ', 'toPolar'], ['▶a+b<i>i</i>', 'toRect']]])); return r;
      case 'baseMenu': if (st.mode === 'BASEN') push(insertMenu([[['and', 'and'], ['or', 'or'], ['xnor', 'xnor'], ['xor', 'xor'], ['Not', 'Not('], ['Neg', 'Neg(']], [['d', 'bd'], ['h', 'bh'], ['b', 'bb'], ['o', 'bo']]])); return r;
      case 'matMenu': if (st.mode === 'MATRIX') push(matMenu()); return r;
      case 'vctMenu': if (st.mode === 'VECTOR') push(vctMenu()); return r;
      case 'dec': case 'hex': case 'bin': case 'oct': st.base = { dec: 10, hex: 16, bin: 2, oct: 8 }[k]; return r;
    }
    if (st.mode === 'BASEN' && !baseAllowed(k)) return r;
    if (st.mode === 'COMP' || st.mode === 'STAT' || st.mode === 'TABLE' || st.mode === 'EQN') { if (k === 'angle' || k === 'i') return r; }
  } else if (k === 'statMenu' && st.mode === 'DIST') { st.stack = []; push(distMenu()); return r; }
  else if (k === 'statMenu' && st.mode === 'STAT' && t.kind === 'grid') { push(statMenu()); return r; }
  else if (k === 'matMenu' && st.mode === 'MATRIX' && t.kind === 'grid') { push(matMenu()); return r; }
  else if (k === 'vctMenu' && st.mode === 'VECTOR' && t.kind === 'grid') { push(vctMenu()); return r; }
  if (k.endsWith('Menu') || k === 'dec' || k === 'hex' || k === 'bin' || k === 'oct') return r;
  t.key(k);
  return r;
}
function baseAllowed(k) {
  return DIGITS.test(k) || /^h[A-F]$/.test(k) || ['+', '-', '*', '/', '(', ')', 'ans', 'preans', 'exe', 'ac', 'del', 'ins', 'left', 'right', 'up', 'down', 'mplus', 'mminus', 'calc', 'solve', 'eqsign', 'colon'].includes(k)
    || /^v[A-FXYM]$/.test(k) || k.startsWith('tok:');
}
function doStoRcl(k) {
  const v = k.slice(7);
  const t = top();
  if (k.startsWith('stoVar:')) {
    st.sto = false;
    if (t.kind !== 'calc') return;
    let val = null;
    if (t.shown) val = t.shown.val.T === 'pair' ? t.shown.val.a : t.shown.val.T === 'qr' ? t.shown.val.q : t.shown.val;
    else if (!t.ed.empty) { val = t.execute(); if (!val) return; if (val.T === 'pair') val = val.a; if (val.T === 'qr') val = val.q; }
    else val = st.ans;
    if (!val || (val.T !== 'R' && val.T !== 'C')) return;
    if (val.T === 'C' && st.mode !== 'CMPLX') return;
    st.vars[v] = val.T === 'C' && K.cIsReal(val) ? val.re : val;
    t.shown = { items: [tok('Ans')], val, o: {}, suffix: '→' + v };
  } else {
    st.rcl = false;
    if (t.kind !== 'calc') return;
    t.clear();
    t.ed.setRoot([tok('v' + v)]);
    t.execute();
  }
}

// ================================================================ LCD rendering
const IND = ['S', 'A', 'M', 'STO', 'RCL', 'STAT', 'CMPLX', 'MAT', 'VCT', 'D', 'R', 'G', 'FIX', 'SCI', 'Math', '▲', '▼'];
function indicators() {
  const t = top();
  const ar = t && t.arrows ? t.arrows() : {};
  const on = {
    S: st.shift, A: st.alpha, M: !K.isZero(st.vars.M), STO: st.sto, RCL: st.rcl,
    STAT: st.mode === 'STAT' || st.mode === 'DIST', CMPLX: st.mode === 'CMPLX', MAT: st.mode === 'MATRIX', VCT: st.mode === 'VECTOR',
    D: st.setup.ang === 'D', R: st.setup.ang === 'R', G: st.setup.ang === 'G',
    FIX: st.setup.disp.t === 'Fix', SCI: st.setup.disp.t === 'Sci', Math: st.setup.io === 'Math', '▲': !!ar.up, '▼': !!ar.down,
  };
  return IND.map((n) => `<span class="ind ind-${n.length > 1 && /^[A-Z]/.test(n) ? n.toLowerCase() : 'x'}${on[n] ? ' on' : ''}">${n}</span>`).join('');
}
function lcdHTML() {
  if (!st.on) return '<div class="lcd-off"></div>';
  const t = top();
  let body;
  try { body = t.render(); } catch (e) { console.error(e); body = '<div class="msg"><div class="msg-title">Math ERROR</div></div>'; }
  return `<div class="ind-row">${indicators()}</div><div class="lcd-body">${body}</div>`;
}
function statusText() {
  const S = st.setup;
  const ang = { D: 'Degrees', R: 'Radians', G: 'Gradians' }[S.ang];
  const disp = S.disp.t === 'Norm' ? `Norm ${S.disp.n}` : `${S.disp.t} ${S.disp.n}`;
  const io = S.io === 'Math' ? (S.out === 'MathO' ? 'MathI/MathO' : 'MathI/LineO') : 'LineI/LineO';
  const parts = [MODES[st.mode], ang, disp, io];
  if (st.mode === 'STAT') parts.push(STAT_TYPE_LABEL[st.statType]);
  if (st.mode === 'BASEN') parts.push({ 10: 'Decimal', 16: 'Hexadecimal', 2: 'Binary', 8: 'Octal' }[st.base]);
  return parts;
}

// ================================================================ persistence
const SKEY = 'fx991za-sim-v1';
const serR = (r) => {
  if (!r) return null;
  if (r === 'ERROR') return 'ERROR';
  const q = (x) => [x.n.toString(), x.d.toString()];
  if (r.T === 'R') return { T: 'R', v: r.v, x: r.x ? { a: q(r.x.a), c: q(r.x.c), k: r.x.k } : null };
  if (r.T === 'C') return { T: 'C', re: serR(r.re), im: serR(r.im) };
  if (r.T === 'M') return { T: 'M', a: r.a.map((row) => row.map(serR)) };
  if (r.T === 'V') return { T: 'V', a: r.a.map(serR) };
  return null;
};
const deR = (o) => {
  if (!o) return null;
  if (o === 'ERROR') return o;
  const q = (x) => ({ n: BigInt(x[0]), d: BigInt(x[1]) });
  if (o.T === 'R') return K.R(o.v, o.x ? { a: q(o.x.a), c: q(o.x.c), k: o.x.k } : null);
  if (o.T === 'C') return K.C(deR(o.re), deR(o.im));
  if (o.T === 'M') return K.M(o.a.map((row) => row.map(deR)));
  if (o.T === 'V') return K.V(o.a.map(deR));
  return null;
};
function save() {
  try {
    const data = {
      mode: st.mode, setup: st.setup, vars: Object.fromEntries(Object.entries(st.vars).map(([k, v]) => [k, serR(v)])),
      ans: serR(st.ans), preAns: serR(st.preAns),
      mats: Object.fromEntries(Object.entries(st.mats).map(([k, v]) => [k, serR(v)])),
      vcts: Object.fromEntries(Object.entries(st.vcts).map(([k, v]) => [k, serR(v)])),
      statType: st.statType, statRows: st.statRows.map((r) => ({ x: serR(r.x), y: serR(r.y), f: serR(r.f) })),
      tableF: st.tableF, tableG: st.tableG,
    };
    localStorage.setItem(SKEY, JSON.stringify(data));
  } catch (e) { /* storage unavailable */ }
}
function load() {
  try {
    const raw = localStorage.getItem(SKEY);
    if (!raw) return;
    const d = JSON.parse(raw);
    st.setup = Object.assign(clone(DEFAULT_SETUP), d.setup || {});
    for (const [k, v] of Object.entries(d.vars || {})) st.vars[k] = deR(v) || K.R0();
    st.ans = deR(d.ans) || K.R0(); st.preAns = deR(d.preAns) || K.R0();
    for (const [k, v] of Object.entries(d.mats || {})) st.mats[k] = deR(v);
    for (const [k, v] of Object.entries(d.vcts || {})) st.vcts[k] = deR(v);
    st.statType = d.statType || '1-VAR';
    st.statRows = (d.statRows || []).map((r) => ({ x: deR(r.x), y: deR(r.y), f: deR(r.f) }));
    st.tableF = d.tableF || null; st.tableG = d.tableG || null;
    if (d.mode && MODES[d.mode]) st.mode = d.mode;
  } catch (e) { /* ignore corrupt state */ }
}
function fullReset() {
  st.setup = clone(DEFAULT_SETUP); resetMemory(); st.statRows = []; st.statType = '1-VAR'; st.tableF = st.tableG = null; st.eqnCoef = {};
  st.on = true; enterMode('COMP');
}

window.CasioSim = { st, press, lcdHTML, statusText, enterMode, load, save, fullReset, top, K, X };
})();

