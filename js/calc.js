// The pop-up calculator: Dom's fx-991ZA PLUS II simulator in a small window that floats over the lesson.
// maths.js, editor.js and screens.js are the simulator's own scripts, unchanged. This file draws the keys and the
// small screen, and moves and resizes the window. Everything loads the first time the calculator is opened.
const HERE = new URL('calculator/', import.meta.url).href;
const FONTS = [['Lexend', 400, 'lexend-latin-400'], ['Lexend', 700, 'lexend-latin-700'],
  ...[500, 600, 700].map(w => ['Barlow Semi Condensed', w, `barlow-semi-condensed-latin-${w}`])];
const PLACE = 'extra-calc'; // where it was left, and how big
const WIDTH = 400, SMALLEST = 0.55, BIGGEST = 1.5;

const sq = '<span class="bx">■</span>', hq = '<span class="bx o">□</span>';
const kf = (a, b, cls) => `<span class="kf${cls ? ' ' + cls : ''}"><span>${a}</span><span>${b}</span></span>`;
const KEYS = {
  SHIFT: { face: '', top: '<span class="g">SHIFT</span>', cls: 'round' },
  ALPHA: { face: '', top: '<span class="p">ALPHA</span>', cls: 'round' },
  MODE: { face: '', top: '<span class="d">MODE</span> <span class="g">SETUP</span>', cls: 'round' },
  ON: { face: '', top: '<span class="d">ON</span>', cls: 'round' },
  CALC: { face: 'CALC', sh: 'SOLVE', al: '=' },
  INT: { face: `∫${kf(sq, hq, 's')}${'<span class="bar"></span>'}`, sh: `${kf('d', 'dx', 's')}${sq}`, al: ':' },
  INV: { face: '<i>x</i><sup>−1</sup>', sh: '<i>x</i>!' },
  LOGB: { face: `log<sub>${sq}</sub>${hq}`, sh: `Σ${sq}` },
  FRAC: { face: kf(sq, hq), sh: `${sq}${kf(hq, hq, 's')}`, al: '÷R' },
  SQRT: { face: `√${sq}`, sh: `<sup>3</sup>√${sq}` },
  SQ: { face: '<i>x</i><sup>2</sup>', sh: '<i>x</i><sup>3</sup>', bl: 'DEC' },
  POW: { face: `<i>x</i><sup>${sq}</sup>`, sh: `<sup>${sq}</sup>√${hq}`, bl: 'HEX' },
  LOG: { face: 'log', sh: `10<sup>${sq}</sup>`, bl: 'BIN' },
  LN: { face: 'ln', sh: `<i>e</i><sup>${sq}</sup>`, bl: 'OCT' },
  NEG: { face: '(−)', sh: '∠', al: 'A', hex: true },
  DMS: { face: '°′″', sh: 'FACT', al: 'B', hex: true },
  HYP: { face: 'hyp', sh: 'Abs', al: 'C', hex: true },
  SIN: { face: 'sin', sh: 'sin<sup>−1</sup>', al: 'D', hex: true },
  COS: { face: 'cos', sh: 'cos<sup>−1</sup>', al: 'E', hex: true },
  TAN: { face: 'tan', sh: 'tan<sup>−1</sup>', al: 'F', hex: true },
  RCL: { face: 'RCL', sh: 'STO' },
  ENG: { face: 'ENG', sh: '←', al: '<i>i</i>' },
  LP: { face: '(', sh: '%' },
  RP: { face: ')', sh: ';', al: 'X' },
  SD: { face: 'S⇔D', sh: `a${kf('b', 'c', 's')}⇔${kf('d', 'c', 's')}`, al: 'Y' },
  MPLUS: { face: 'M+', sh: 'M−', al: 'M' },
  K7: { face: '7', sh: 'CONST', cls: 'num' }, K8: { face: '8', sh: 'CONV', cls: 'num' }, K9: { face: '9', sh: 'CLR', cls: 'num' },
  DEL: { face: 'DEL', sh: 'INS', cls: 'grn' }, AC: { face: 'AC', sh: 'OFF', cls: 'grn' },
  K4: { face: '4', brk: 'MATRIX', cls: 'num' }, K5: { face: '5', brk: 'VECTOR', cls: 'num' }, K6: { face: '6', cls: 'num' },
  MUL: { face: '×', sh: 'nPr', al: 'GCD', cls: 'num' }, DIV: { face: '÷', sh: 'nCr', al: 'LCM', cls: 'num' },
  K1: { face: '1', brk: 'STAT/DIST', cls: 'num' }, K2: { face: '2', brk: 'CMPLX', cls: 'num' }, K3: { face: '3', brk: 'BASE', cls: 'num' },
  ADD: { face: '+', sh: 'Pol', cls: 'num' }, SUB: { face: '−', sh: 'Rec', cls: 'num' },
  K0: { face: '0', sh: 'Rnd', cls: 'num' }, DOT: { face: ',', sh: 'Ran#', al: 'RanInt', cls: 'num' },
  EXP: { face: '×10<sup><i>x</i></sup>', sh: 'π', al: '<i>e</i>', cls: 'num' }, ANS: { face: 'Ans', sh: 'DRG▶', al: 'PreAns', cls: 'num' },
  EXE: { face: '=', cls: 'num' },
};
const NAMES = {
  SHIFT: 'SHIFT', ALPHA: 'ALPHA', MODE: 'MODE', ON: 'ON', UP: 'up', DOWN: 'down', LEFT: 'left', RIGHT: 'right', CALC: 'CALC', INT: 'integral',
  INV: 'x⁻¹', LOGB: 'log base', FRAC: 'fraction', SQRT: 'square root', SQ: 'x²', POW: 'power', LOG: 'log', LN: 'ln', NEG: '(−)', DMS: '°′″',
  HYP: 'hyp', SIN: 'sin', COS: 'cos', TAN: 'tan', RCL: 'RCL', ENG: 'ENG', LP: '(', RP: ')', SD: 'S⇔D', MPLUS: 'M+', DEL: 'DEL', AC: 'AC',
  MUL: '×', DIV: '÷', ADD: '+', SUB: '−', DOT: 'decimal comma', EXP: '×10ˣ', ANS: 'Ans', EXE: '=',
};

function keyHTML(id) {
  const k = KEYS[id];
  const name = NAMES[id] || k.face;
  let labels = '';
  if (k.top) labels = `<span class="lbl top">${k.top}</span>`;
  else {
    const parts = [];
    if (k.brk) parts.push(`<span class="brk g sh">${k.brk}</span>`);
    if (k.sh) parts.push(`<span class="g sh">${k.sh}</span>`);
    if (k.al) parts.push(`<span class="p al${k.hex ? ' hexal' : ''}">${k.al}</span>`);
    if (k.bl) parts.push(`<span class="b bl">${k.bl}</span>`);
    labels = `<span class="lbl">${parts.join('')}</span>`;
  }
  return `<div class="kcell ${k.cls || 'fn'}">${labels}<button type="button" class="key ${k.cls || 'fn'}" data-k="${id}" aria-label="${name.replace(/"/g, '')}"><span class="face">${k.face}</span></button></div>`;
}

const row = (ids, cls) => `<div class="krow ${cls}">${ids.map(keyHTML).join('')}</div>`;
const inPlace = id => keyHTML(id).replace('kcell', `kcell c-${id.toLowerCase()}`);
const arrow = id => `<button type="button" class="key dp ${id.toLowerCase()}" data-k="${id}" aria-label="${NAMES[id]}"></button>`;
const BODY = `
  <div class="case">
    <div class="handle"></div>
    <button type="button" class="shut" aria-label="Close the calculator">×</button>
    <div class="bezel"><div class="lcd" aria-live="polite"></div></div>
    <div class="ctrl">
      ${inPlace('SHIFT')}${inPlace('ALPHA')}
      <div class="dpad" role="group" aria-label="Cursor keys"><div class="dpad-base"></div>${['UP', 'DOWN', 'LEFT', 'RIGHT'].map(arrow).join('')}</div>
      ${['MODE', 'ON', 'CALC', 'INT', 'INV', 'LOGB'].map(inPlace).join('')}
    </div>
    ${row(['FRAC', 'SQRT', 'SQ', 'POW', 'LOG', 'LN'], 'fnrow')}
    ${row(['NEG', 'DMS', 'HYP', 'SIN', 'COS', 'TAN'], 'fnrow')}
    ${row(['RCL', 'ENG', 'LP', 'RP', 'SD', 'MPLUS'], 'fnrow')}
    ${row(['K7', 'K8', 'K9', 'DEL', 'AC'], 'numrow')}
    ${row(['K4', 'K5', 'K6', 'MUL', 'DIV'], 'numrow')}
    ${row(['K1', 'K2', 'K3', 'ADD', 'SUB'], 'numrow')}
    ${row(['K0', 'DOT', 'EXP', 'ANS', 'EXE'], 'numrow')}
    <div class="size" aria-hidden="true"></div>
  </div>`;

function fit(el) {
  const inn = el.querySelector('.calc-scr .in');
  if (inn) {
    const cur = inn.querySelector('.cur');
    inn.scrollLeft = 0;
    if (cur) {
      const ir = inn.getBoundingClientRect(), cr = cur.getBoundingClientRect();
      const over = cr.right - ir.right + ir.width * 0.08;
      if (over > 0) inn.scrollLeft = over;
    } else if (inn.scrollWidth > inn.clientWidth) {
      inn.classList.add('shrink');
    }
  }
  for (const out of el.querySelectorAll('.out .res, .gval, .row2 .r')) {
    let fs = 1;
    out.style.fontSize = '';
    const box = out.parentElement;
    while (out.scrollWidth > box.clientWidth + 1 && fs > 0.55) { fs -= 0.05; out.style.fontSize = fs + 'em'; }
  }
}


// keyboard: maps a key to a sequence of calculator keys
const KB = {
  '0': ['K0'], '1': ['K1'], '2': ['K2'], '3': ['K3'], '4': ['K4'], '5': ['K5'], '6': ['K6'], '7': ['K7'], '8': ['K8'], '9': ['K9'],
  '.': ['DOT'], ',': ['DOT'], '+': ['ADD'], '-': ['SUB'], '*': ['MUL'], 'x': ['MUL'], '/': ['DIV'], '(': ['LP'], ')': ['RP'], '^': ['POW'],
  Enter: ['EXE'], '=': ['EXE'], Backspace: ['DEL'], Delete: ['DEL'], Escape: ['AC'],
  ArrowUp: ['UP'], ArrowDown: ['DOWN'], ArrowLeft: ['LEFT'], ArrowRight: ['RIGHT'],
  s: ['SIN'], c: ['COS'], t: ['TAN'], l: ['LOG'], n: ['LN'], r: ['SQRT'], q: ['SQ'], f: ['FRAC'], a: ['ANS'], e: ['EXP'],
  p: ['SHIFT', 'EXP'], m: ['MODE'], d: ['SD'], h: ['HYP'], i: ['INV'], '%': ['SHIFT', 'LP'], '!': ['SHIFT', 'INV'],
};

const script = name => new Promise((ok, no) => {
  const s = Object.assign(document.createElement('script'), { src: `${HERE}${name}.js`, onload: ok, onerror: () => { s.remove(); no(new Error(name)); } });
  document.head.append(s);
});

export class Calculator {
  /** busy(e): true if this touch is the writing hand resting on the glass */
  constructor({ busy = () => false } = {}) {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(PLACE)); } catch { /* start afresh */ }
    this.at = saved?.at ?? null; this.scale = saved?.scale ?? null; this.busy = busy;
  }

  get open() { return !!this.el && !this.el.hidden; }
  async toggle() { if (this.open) this.hide(); else await this.show(); }
  async show() {
    this.loading ??= this.load().catch(err => { this.loading = null; throw err; });
    await this.loading;
    this.el.hidden = false;
    this.lay(); this.draw(); this.el.focus({ preventScroll: true });
  }
  hide() { this.el.hidden = true; }
  save() { try { localStorage.setItem(PLACE, JSON.stringify({ at: this.at, scale: this.scale })); } catch { /* storage full */ } }

  async load() {
    if (!window.CasioSim) for (const name of ['maths', 'editor', 'screens']) await script(name);
    const el = document.createElement('div'), root = el.attachShadow({ mode: 'open' });
    Object.assign(el, { id: 'calc', tabIndex: -1, hidden: true });
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Calculator');
    const style = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `${HERE}calculator.css` });
    const styled = new Promise((ok, no) => { style.onload = ok; style.onerror = () => { el.remove(); no(new Error('style')); }; });
    root.innerHTML = BODY; root.prepend(style);
    document.body.append(el); await styled;
    this.sim = window.CasioSim; this.sim.load(); this.sim.enterMode(this.sim.st.mode);
    this.el = el; this.box = root.querySelector('.case'); this.lcd = root.querySelector('.lcd');
    this.listen();
    for (const [family, weight, file] of FONTS) {
      new FontFace(family, `url(${HERE}${file}-normal.woff2)`, { weight }).load().then(f => { document.fonts.add(f); this.redraw(); }, () => {});
    }
  }
  redraw() { clearTimeout(this.soon); this.soon = setTimeout(() => this.open && this.draw(), 50); }

  listen() {
    const { el, box } = this;
    // A hand resting on the calculator while writing must not press keys.
    el.addEventListener('pointerdown', e => {
      if (this.busy(e)) { e.stopPropagation(); e.preventDefault(); this.resting = performance.now(); return; }
      el.focus({ preventScroll: true });
    }, true);
    // Back on the page, a keyboard's keys belong to the lesson again.
    addEventListener('pointerdown', e => { if (this.open && e.target !== el && document.activeElement === el) el.blur(); }, true);
    el.addEventListener('focus', () => el.classList.add('on'));
    el.addEventListener('focusin', () => el.classList.add('on')); el.addEventListener('focusout', () => el.classList.remove('on'));
    box.addEventListener('pointerdown', e => {
      const b = e.target.closest('.key');
      if (!b || (e.pointerType === 'mouse' && e.button)) return;
      e.preventDefault(); this.hit = performance.now(); this.press(b.dataset.k);
    });
    box.addEventListener('click', e => { // keyboard and VoiceOver
      if (e.target.closest('.shut')) { if (!(performance.now() - this.resting < 700)) this.hide(); return; }
      const b = e.target.closest('.key');
      if (b && !e.detail && !(performance.now() - this.hit < 700)) this.press(b.dataset.k);
    });
    let alone = null; // Shift or Alt pressed and let go by itself is SHIFT or ALPHA
    el.addEventListener('keydown', e => {
      if (e.metaKey || e.ctrlKey) return;
      if (e.key === 'Shift' || e.key === 'Alt') { alone = e.key; return; }
      alone = null;
      if ((e.key === 'Enter' || e.key === ' ') && e.composedPath()[0].matches?.('button:focus-visible')) { e.stopPropagation(); return; }
      const keys = KB[e.key] ?? (e.key.length === 1 ? KB[e.key.toLowerCase()] : null);
      if (!keys) return;
      e.preventDefault(); e.stopPropagation();
      for (const k of keys) this.press(k);
    });
    el.addEventListener('keyup', e => { if (e.key === alone) this.press(alone === 'Shift' ? 'SHIFT' : 'ALPHA'); alone = null; });
    for (const n of ['.handle', '.bezel']) this.grab(box.querySelector(n), false);
    this.grab(box.querySelector('.size'), true);
    addEventListener('resize', () => this.lay());
  }

  press(id) {
    let r;
    try { r = this.sim.press(id); } catch (err) { console.warn('Calculator', err); }
    this.flash(id, r?.layer);
    this.draw(); this.sim.save();
  }
  draw() {
    this.lcd.innerHTML = this.sim.lcdHTML();
    this.lcd.style.setProperty('--ink-a', String(0.45 + this.sim.st.setup.contrast * 0.065));
    fit(this.lcd);
  }
  /** Lights up the key, and the gold, pink or blue label that was used. */
  flash(id, layer) {
    const key = this.box.querySelector(`.key[data-k="${id}"]`), label = { shift: '.sh', alpha: '.al', base: '.bl' }[layer];
    for (const x of [key, label && key.closest('.kcell')?.querySelector(label)]) {
      if (!x) continue;
      x.classList.add('flash'); clearTimeout(x.dim); x.dim = setTimeout(() => x.classList.remove('flash'), 350);
    }
  }

  // ---------- moving and resizing ----------

  grab(part, resize) {
    let from = null;
    part.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button) return;
      e.preventDefault();
      const r = this.el.getBoundingClientRect();
      from = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width, left: r.left, top: r.top };
      part.setPointerCapture?.(e.pointerId);
    });
    part.addEventListener('pointermove', e => {
      if (from?.id !== e.pointerId) return;
      if (resize) { this.at = [from.left, from.top]; this.scale = (from.w + e.clientX - from.left - from.dx) / WIDTH; }
      else this.at = [e.clientX - from.dx, e.clientY - from.dy];
      from.moved = true; this.lay();
    });
    for (const n of ['pointerup', 'pointercancel']) part.addEventListener(n, e => {
      if (from?.id !== e.pointerId) return;
      if (from.moved) { this.at = [this.el.offsetLeft, this.el.offsetTop]; if (resize) { this.scale = this.now; this.draw(); } this.save(); }
      from = null;
    });
  }
  /** Sizes the calculator and keeps all of it on the screen. */
  lay() {
    if (!this.open) return;
    const { el, box } = this, top = (document.getElementById('bar')?.offsetHeight ?? 0) + 8, high = box.offsetHeight;
    const room = Math.min((innerHeight - top - 8) / high, (innerWidth - 16) / WIDTH);
    const k = this.now = Math.max(0.4, Math.min(room, Math.max(SMALLEST, Math.min(BIGGEST, this.scale ?? 0.78))));
    const w = WIDTH * k, h = high * k, [x, y] = this.at ?? [innerWidth - w - 16, innerHeight - h - 16];
    box.style.transform = `scale(${k})`;
    Object.assign(el.style, { width: w + 'px', height: h + 'px', left: Math.max(8, Math.min(innerWidth - w - 8, x)) + 'px', top: Math.max(top, Math.min(innerHeight - h - 8, y)) + 'px' });
  }
}

let one;
/** From the + menu: opens the calculator, or closes it if it is open. */
export function open(app) {
  one ??= new Calculator({ busy: e => e.pointerType === 'touch' && app.surface.resting(e) });
  return one.toggle().catch(() => app.toast('The calculator could not be opened. Try again with internet.'));
}
