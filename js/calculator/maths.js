/* fx-991ZA PLUS II simulator — maths engine (no DOM) */
(function (G) {
'use strict';

// ---------------------------------------------------------------- errors
class CalcError extends Error {
  constructor(kind) { super(kind); this.kind = kind; }
}
const err = (k) => new CalcError(k);
const ERR_TEXT = {
  Math: 'Math ERROR', Syntax: 'Syntax ERROR', Stack: 'Stack ERROR',
  Argument: 'Argument ERROR', Dimension: 'Dimension ERROR',
  CantSolve: "Can't Solve", TimeOut: 'Time Out', Range: 'Range ERROR',
};

// ---------------------------------------------------------------- rationals (BigInt)
const babs = (a) => (a < 0n ? -a : a);
function bgcd(a, b) { a = babs(a); b = babs(b); while (b) { const t = a % b; a = b; b = t; } return a; }
function Q(n, d) {
  n = BigInt(n); d = d === undefined ? 1n : BigInt(d);
  if (d === 0n) throw err('Math');
  if (d < 0n) { n = -n; d = -d; }
  const g = bgcd(n, d);
  if (g > 1n) { n /= g; d /= g; }
  return { n, d };
}
const Q0 = { n: 0n, d: 1n }, Q1 = { n: 1n, d: 1n };
const QLIM = 10n ** 24n;
const qfit = (q) => (q && babs(q.n) < QLIM && q.d < QLIM ? q : null);
const qadd = (a, b) => (a && b ? qfit(Q(a.n * b.d + b.n * a.d, a.d * b.d)) : null);
const qsub = (a, b) => (a && b ? qfit(Q(a.n * b.d - b.n * a.d, a.d * b.d)) : null);
const qmul = (a, b) => (a && b ? qfit(Q(a.n * b.n, a.d * b.d)) : null);
const qdiv = (a, b) => { if (!a || !b) return null; if (b.n === 0n) throw err('Math'); return qfit(Q(a.n * b.d, a.d * b.n)); };
const qneg = (a) => ({ n: -a.n, d: a.d });
const qz = (a) => a.n === 0n;
const qint = (a) => a.d === 1n;
const qnum = (a) => Number(a.n) / Number(a.d);
const qsign = (a) => (a.n < 0n ? -1 : a.n > 0n ? 1 : 0);
const qeq = (a, b) => a.n === b.n && a.d === b.d;
function qpow(a, m) {
  if (m === 0) { if (qz(a)) throw err('Math'); return Q1; }
  if (m < 0) { if (qz(a)) throw err('Math'); a = Q(a.d, a.n); m = -m; }
  const bits = (babs(a.n).toString().length + a.d.toString().length) * m;
  if (bits > 60) return null;
  return qfit(Q(a.n ** BigInt(m), a.d ** BigInt(m)));
}
const digits = (b) => babs(b).toString().length;

// s^2 * m = N, m squarefree (N BigInt > 0)
function sqrtSplit(N) {
  if (N > 10n ** 13n) return null;
  let n = Number(N), s = 1, m = 1;
  for (let p = 2; p * p <= n; p++) {
    if (n % p === 0) {
      let e = 0; while (n % p === 0) { n /= p; e++; }
      s *= p ** Math.floor(e / 2); if (e % 2) m *= p;
    }
  }
  m *= n;
  return [s, m];
}
// integer k-th root if perfect
function iroot(N, k) {
  if (N < 0n) return null;
  if (N < 2n) return N;
  let x = BigInt(Math.round(Math.pow(Number(N), 1 / k)));
  for (const c of [x - 1n, x, x + 1n]) if (c >= 0n && c ** BigInt(k) === N) return c;
  return null;
}

// ---------------------------------------------------------------- exact forms
// X = { a: Q, c: Q, k }  value = a + c * (k==-1 ? pi : sqrt(k)), k==0 -> rational a (c=0)
function Xn(x) {
  if (!x || !x.a || !x.c) return null;
  if (x.k === 0 || qz(x.c)) return { a: x.a, c: Q0, k: 0 };
  if (x.k === 1) return Xn({ a: qadd(x.a, x.c), c: Q0, k: 0 });
  if (x.k === -1 && !qz(x.a)) return null;
  return x;
}
const Xr = (q) => (q ? { a: q, c: Q0, k: 0 } : null);
function xval(x) {
  const a = qnum(x.a);
  if (x.k === 0) return a;
  return a + qnum(x.c) * (x.k === -1 ? Math.PI : Math.sqrt(x.k));
}
const xIsRat = (x) => x && x.k === 0;
function xadd(p, q) {
  if (!p || !q) return null;
  if (p.k === 0 && q.k === 0) return Xr(qadd(p.a, q.a));
  if (p.k === q.k || p.k === 0 || q.k === 0) {
    const k = p.k || q.k;
    return Xn({ a: qadd(p.a, q.a), c: qadd(p.c, q.c), k });
  }
  return null;
}
function xneg(p) { return p ? { a: qneg(p.a), c: qneg(p.c), k: p.k } : null; }
function xmul(p, q) {
  if (!p || !q) return null;
  if (p.k === 0) return Xn({ a: qmul(p.a, q.a), c: qmul(p.a, q.c), k: q.k });
  if (q.k === 0) return Xn({ a: qmul(q.a, p.a), c: qmul(q.a, p.c), k: p.k });
  if (p.k === q.k && p.k > 1) {
    const kq = Q(p.k);
    return Xn({ a: qadd(qmul(p.a, q.a), qmul(qmul(p.c, q.c), kq)), c: qadd(qmul(p.a, q.c), qmul(p.c, q.a)), k: p.k });
  }
  if (p.k > 1 && q.k > 1 && qz(p.a) && qz(q.a)) {
    const sp = sqrtSplit(BigInt(p.k) * BigInt(q.k)); if (!sp) return null;
    return fixK(qmul(qmul(p.c, q.c), Q(sp[0])), sp[1]);
  }
  return null;
}
function fixK(c, m) { if (!c) return null; return m === 1 ? Xr(c) : Xn({ a: Q0, c, k: m }); }
function xinv(q) {
  if (!q) return null;
  if (q.k === 0) return Xr(qdiv(Q1, q.a));
  if (q.k === -1) return null;
  // 1/(a + c√k) = (a - c√k)/(a² - c²k)
  const den = qsub(qmul(q.a, q.a), qmul(qmul(q.c, q.c), Q(q.k)));
  if (!den) return null;
  if (qz(den)) throw err('Math');
  return Xn({ a: qdiv(q.a, den), c: qdiv(qneg(q.c), den), k: q.k });
}
function xdiv(p, q) {
  if (!p || !q) return null;
  if (q.k === 0) { if (qz(q.a)) throw err('Math'); return Xn({ a: qdiv(p.a, q.a), c: qdiv(p.c, q.a), k: p.k }); }
  if (q.k === -1) { if (p.k === -1) return Xr(qdiv(p.c, q.c)); return null; }
  return xmul(p, xinv(q));
}
function xpowInt(p, m) {
  if (!p) return null;
  if (p.k === 0) return Xr(qpow(p.a, m));
  if (m === 0) return Xr(Q1);
  if (p.k === -1) return m === 1 ? p : null;
  if (Math.abs(m) > 24) return null;
  if (p.k > 1 && qz(p.a)) {
    const am = Math.abs(m);
    const cpow = qpow(p.c, am); if (!cpow) return null;
    const kp = qpow(Q(p.k), Math.floor(am / 2)); if (!kp) return null;
    let r = am % 2 ? Xn({ a: Q0, c: qmul(cpow, kp), k: p.k }) : Xr(qmul(cpow, kp));
    return m < 0 ? xinv(r) : r;
  }
  let r = Xr(Q1);
  for (let i = 0; i < Math.abs(m); i++) { r = xmul(r, p); if (!r) return null; }
  return m < 0 ? xinv(r) : r;
}
function xsqrt(p) {
  if (!p || p.k !== 0 || qsign(p.a) < 0) return null;
  const sp = sqrtSplit(p.a.n * p.a.d); if (!sp) return null;
  return fixK(qdiv(Q(sp[0]), Q(p.a.d)), sp[1]);
}

// ---------------------------------------------------------------- real numbers
// R = { T:'R', v: number, x: exact|null }
const MAXV = 1e100;
function R(v, x) { return { T: 'R', v, x: x || null }; }
function RX(x) { x = Xn(x); if (!x) return null; return chk(R(xval(x), x)); }
function RN(v) { return chk(R(v, null)); }
function chk(r) {
  if (!isFinite(r.v) || Math.abs(r.v) >= MAXV) throw err('Math');
  if (Math.abs(r.v) < 1e-99 && !r.x) r.v = 0;
  return r;
}
function RQ(n, d) { return RX(Xr(Q(n, d))); }
const R0 = () => RQ(0), R1 = () => RQ(1);
function mk(x, v) { const r = x ? RX(x) : null; return r || RN(v); }
const isR = (a) => a && a.T === 'R';
const isZero = (a) => (a.x ? a.x.k === 0 && qz(a.x.a) : a.v === 0);
const isInt = (a) => (a.x ? a.x.k === 0 && qint(a.x.a) : Number.isInteger(a.v));
const ratOf = (a) => (a.x && a.x.k === 0 ? a.x.a : null);

const radd = (a, b) => mk(a.x && b.x ? xadd(a.x, b.x) : null, a.v + b.v);
const rneg = (a) => mk(a.x ? xneg(a.x) : null, -a.v);
const rsub = (a, b) => radd(a, rneg(b));
const rmul = (a, b) => mk(a.x && b.x ? xmul(a.x, b.x) : null, a.v * b.v);
function rdiv(a, b) {
  if (isZero(b) || b.v === 0) throw err('Math');
  return mk(a.x && b.x ? xdiv(a.x, b.x) : null, a.v / b.v);
}
const rabs = (a) => (a.v < 0 ? rneg(a) : a);
function rsqrt(a) {
  if (a.v < 0 && !isZero(a)) throw err('Math');
  return mk(a.x ? xsqrt(a.x) : null, Math.sqrt(Math.max(0, a.v)));
}
function rfromLiteral(intDigits, fracDigits, exp) {
  const s = (intDigits || '0') + (fracDigits || '');
  let n = BigInt(s), d = 10n ** BigInt((fracDigits || '').length);
  if (exp) { if (Math.abs(exp) > 120) return RN(Number(s) / Number(d) * Math.pow(10, exp)); if (exp > 0) n *= 10n ** BigInt(exp); else d *= 10n ** BigInt(-exp); }
  const q = qfit(Q(n, d));
  return q ? RX(Xr(q)) : RN(Number(n) / Number(d));
}
function rFromNumber(v) {
  // used for values that are "probably" exact decimals typed by the user
  return RN(v);
}
// integer power
function rpowInt(a, m) {
  if (isZero(a) && m <= 0) throw err('Math');
  const x = a.x ? xpowInt(a.x, m) : null;
  return mk(x, Math.pow(a.v, m));
}

// ---------------------------------------------------------------- angles & trig
const ANG_FULL = { D: 360, R: 2 * Math.PI, G: 400 };
function toRad(v, ang) { return ang === 'R' ? v : ang === 'D' ? v * Math.PI / 180 : v * Math.PI / 200; }
function fromRad(v, ang) { return ang === 'R' ? v : ang === 'D' ? v * 180 / Math.PI : v * 200 / Math.PI; }
// exact angle in degrees as Q, or null
function exactDeg(a, ang) {
  if (!a.x) return null;
  if (ang === 'D' && a.x.k === 0) return a.x.a;
  if (ang === 'G' && a.x.k === 0) return qmul(a.x.a, Q(9, 10));
  if (ang === 'R') {
    if (a.x.k === -1) return qmul(a.x.c, Q(180));
    if (a.x.k === 0 && qz(a.x.a)) return Q0;
  }
  return null;
}
const HALF = Q(1, 2);
const S2 = () => ({ a: Q0, c: HALF, k: 2 }), S3 = () => ({ a: Q0, c: HALF, k: 3 });
// sin of exact degrees multiple of 30 or 45, returns X or null
function sinDegExact(dq) {
  if (!qint(dq)) return null;
  let d = Number(((dq.n % 360n) + 360n) % 360n);
  let sign = 1; if (d >= 180) { d -= 180; sign = -1; }
  if (d > 90) d = 180 - d;
  let x;
  switch (d) {
    case 0: x = Xr(Q0); break; case 30: x = Xr(HALF); break; case 45: x = S2(); break;
    case 60: x = S3(); break; case 90: x = Xr(Q1); break; default: return null;
  }
  return sign < 0 ? xneg(x) : x;
}
function angleOutOfRange(a, ang) {
  const deg = Math.abs(fromRad(toRad(a.v, ang), 'D'));
  return deg >= 9e9;
}
function rtrig(fn, a, ang) {
  if (angleOutOfRange(a, ang)) throw err('Math');
  const dq = exactDeg(a, ang);
  if (dq) {
    const s = sinDegExact(dq), c = sinDegExact(qsub(Q(90), dq));
    if (s && c) {
      if (fn === 'sin') return RX(s);
      if (fn === 'cos') return RX(c);
      if (xIsRat(c) && qz(c.a)) throw err('Math');
      return RX(xdiv(s, c));
    }
  }
  const r = toRad(a.v, ang);
  let v = fn === 'sin' ? Math.sin(r) : fn === 'cos' ? Math.cos(r) : Math.tan(r);
  if (fn === 'tan' && Math.abs(Math.cos(r)) < 1e-15) throw err('Math');
  if (Math.abs(v) < 1e-15) v = 0;
  return RN(v);
}
// table of exact inverse values: X -> degrees
function invTrigExact(fn, x) {
  if (!x) return null;
  const cand = fn === 'atan'
    ? [[Xr(Q0), 0], [{ a: Q0, c: Q(1, 3), k: 3 }, 30], [Xr(Q1), 45], [{ a: Q0, c: Q1, k: 3 }, 60]]
    : [[Xr(Q0), 0], [Xr(HALF), 30], [S2(), 45], [S3(), 60], [Xr(Q1), 90]];
  for (const [cx, deg] of cand) {
    for (const sg of [1, -1]) {
      const t = sg > 0 ? cx : xneg(cx);
      if (t.k === x.k && qeq(t.a, x.a) && qeq(t.c, x.c)) {
        let d = sg * deg;
        if (fn === 'acos') d = 90 - d;
        return d;
      }
    }
  }
  return null;
}
function degToAngle(deg, ang) {
  // deg: Q
  if (ang === 'D') return RX(Xr(deg));
  if (ang === 'G') return RX(Xr(qmul(deg, Q(10, 9))));
  if (qz(deg)) return R0();
  return RX({ a: Q0, c: qdiv(deg, Q(180)), k: -1 });
}
function rinvtrig(fn, a, ang) {
  if ((fn === 'asin' || fn === 'acos') && Math.abs(a.v) > 1 + 1e-14) throw err('Math');
  const d = invTrigExact(fn, a.x);
  if (d !== null) return degToAngle(Q(d), ang);
  const v = Math.max(-1, Math.min(1, a.v));
  const r = fn === 'asin' ? Math.asin(v) : fn === 'acos' ? Math.acos(v) : Math.atan(a.v);
  return RN(fromRad(r, ang));
}
// atan2 style angle of (x,y) in current unit
function rangle(x, y, ang) {
  if (isZero(x) && isZero(y)) return R0();
  if (x.x && y.x) {
    if (isZero(x)) return degToAngle(Q(y.v > 0 ? 90 : -90), ang);
    try {
      const t = xdiv(y.x, x.x);
      const d = invTrigExact('atan', t);
      if (d !== null) {
        let deg = d;
        if (x.v < 0) deg += y.v >= 0 ? 180 : -180;
        return degToAngle(Q(deg), ang);
      }
    } catch (e) { /* fall through */ }
  }
  return RN(fromRad(Math.atan2(y.v, x.v), ang));
}

// ---------------------------------------------------------------- other real functions
function rlog10(a) {
  if (a.v <= 0) throw err('Math');
  const q = ratOf(a);
  if (q) {
    for (const [num, den, sg] of [[q.n, q.d, 1], [q.d, q.n, -1]]) {
      if (den === 1n) { const s = num.toString(); if (/^10*$/.test(s)) return RQ(sg * (s.length - 1)); }
    }
  }
  return RN(Math.log10(a.v));
}
function rln(a) {
  if (a.v <= 0) throw err('Math');
  const q = ratOf(a); if (q && qeq(q, Q1)) return R0();
  return RN(Math.log(a.v));
}
// log_b(a) with exact detection of rational exponents
function rlogb(b, a) {
  if (a.v <= 0 || b.v <= 0 || b.v === 1) throw err('Math');
  const r = Math.log(a.v) / Math.log(b.v);
  const qa = ratOf(a), qb = ratOf(b);
  if (qa && qb) {
    for (let den = 1; den <= 6; den++) {
      const num = Math.round(r * den);
      if (Math.abs(r * den - num) < 1e-9) {
        // check b^num == a^den
        const lhs = qpow(qb, num), rhs = qpow(qa, den);
        if (lhs && rhs && qeq(lhs, rhs)) return RQ(num, den);
        break;
      }
    }
  }
  return RN(r);
}
function rpow(a, b) {
  // general power a^b (real)
  const qb = ratOf(b);
  if (qb && qint(qb) && babs(qb.n) <= 10000n) return rpowInt(a, Number(qb.n));
  if (isZero(a)) { if (b.v > 0) return R0(); throw err('Math'); }
  if (qb && qb.d <= 9n) {
    // rational exponent p/q
    const p = Number(qb.n), qd = Number(qb.d);
    if (a.v < 0 && qd % 2 === 0) throw err('Math');
    const root = rnroot(a, qd);
    return rpowInt(root, p);
  }
  if (a.v < 0) {
    if (Number.isInteger(b.v)) return RN(Math.pow(a.v, b.v));
    throw err('Math');
  }
  return RN(Math.pow(a.v, b.v));
}
function rnroot(a, n) {
  // n-th root, n integer
  if (n === 0) throw err('Math');
  if (n < 0) return rdiv(R1(), rnroot(a, -n));
  if (n === 1) return a;
  if (a.v < 0 && n % 2 === 0) throw err('Math');
  if (n === 2) return rsqrt(a);
  const q = ratOf(a);
  if (q) {
    const neg = q.n < 0n;
    const rn = iroot(babs(q.n), n), rd = iroot(q.d, n);
    if (rn !== null && rd !== null) return RQ(neg ? -rn : rn, rd);
  }
  const v = Math.pow(Math.abs(a.v), 1 / n) * (a.v < 0 ? -1 : 1);
  return RN(v);
}
function rroot(idx, a) {
  // x-th root with real index
  const qi = ratOf(idx);
  if (qi && qint(qi) && babs(qi.n) < 1000n) return rnroot(a, Number(qi.n));
  if (isZero(idx)) throw err('Math');
  return rpow(a, rdiv(R1(), idx));
}
function rexp(a) { if (isZero(a)) return R1(); return RN(Math.exp(a.v)); }
function rten(a) {
  const q = ratOf(a);
  if (q && qint(q) && babs(q.n) <= 99n) return RX(Xr(qpow(Q(10), Number(q.n))));
  return RN(Math.pow(10, a.v));
}
function rfact(a) {
  if (!isInt(a) || a.v < 0) throw err('Math');
  const n = a.v; if (n > 69) throw err('Math');
  let p = 1n; for (let i = 2n; i <= BigInt(n); i++) p *= i;
  return mk(Xr(qfit(Q(p))), Number(p));
}
function needNonNegInt(a) { if (!isInt(a) || a.v < 0 || a.v >= 1e10) throw err('Math'); return BigInt(a.v); }
function rperm(nA, rA) {
  const n = needNonNegInt(nA), r = needNonNegInt(rA);
  if (r > n) throw err('Math');
  let p = 1n; for (let i = n - r + 1n; i <= n; i++) { p *= i; if (p > 10n ** 101n) throw err('Math'); }
  return mk(Xr(qfit(Q(p))), Number(p));
}
function rcomb(nA, rA) {
  const n = needNonNegInt(nA); let r = needNonNegInt(rA);
  if (r > n) throw err('Math');
  if (r > n - r) r = n - r;
  if (r > 100000n) throw err('Math');
  let p = 1n; for (let i = 1n; i <= r; i++) { p = p * (n - r + i) / i; if (p > 10n ** 101n) throw err('Math'); }
  return mk(Xr(qfit(Q(p))), Number(p));
}
function needInt(a) { if (!isInt(a) || Math.abs(a.v) >= 1e10) throw err('Math'); return BigInt(a.v); }
function rgcd(a, b) { const x = needInt(a), y = needInt(b); return RQ(bgcd(x, y)); }
function rlcm(a, b) { const x = needInt(a), y = needInt(b); if (x === 0n || y === 0n) return R0(); return RQ(babs(x * y) / bgcd(x, y)); }
function rdivRem(a, b) {
  const x = needNonNegInt(a), y = needNonNegInt(b);
  if (y === 0n) throw err('Math');
  return { q: RQ(x / y), r: RQ(x % y) };
}
function rround(a, disp) {
  // Rnd: round to current display digits
  const s = fmtDecimal(a.v, disp);
  const v = parseFloat(s.m + (s.e !== null ? 'e' + s.e : ''));
  return rFromString(v);
}
function rFromString(v) {
  // convert a JS number to exact decimal rational when it has few digits
  const s = v.toPrecision(15);
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(Number(s).toString().replace(/e\+/, 'e+'));
  if (!m) return RN(v);
  const r = rfromLiteral(m[2], m[3] || '', m[4] ? parseInt(m[4], 10) : 0);
  return m[1] ? rneg(r) : r;
}
function rtrunc(a) { return mk(a.x && a.x.k === 0 ? Xr(Q(a.x.a.n / a.x.a.d)) : null, Math.trunc(a.v)); }

// hyperbolic
function rhyp(fn, a) {
  const v = a.v; let r;
  switch (fn) {
    case 'sinh': r = Math.sinh(v); break; case 'cosh': r = Math.cosh(v); break; case 'tanh': r = Math.tanh(v); break;
    case 'asinh': r = Math.asinh(v); break;
    case 'acosh': if (v < 1) throw err('Math'); r = Math.acosh(v); break;
    case 'atanh': if (Math.abs(v) >= 1) throw err('Math'); r = Math.atanh(v); break;
  }
  if (isZero(a) && fn !== 'cosh') return R0();
  if (isZero(a) && fn === 'cosh') return R1();
  return RN(r);
}

// ---------------------------------------------------------------- complex
function C(re, im) { return { T: 'C', re, im }; }
const toC = (a) => (a.T === 'C' ? a : C(a, R0()));
const cadd = (a, b) => C(radd(a.re, b.re), radd(a.im, b.im));
const csub = (a, b) => C(rsub(a.re, b.re), rsub(a.im, b.im));
const cneg = (a) => C(rneg(a.re), rneg(a.im));
const cmul = (a, b) => C(rsub(rmul(a.re, b.re), rmul(a.im, b.im)), radd(rmul(a.re, b.im), rmul(a.im, b.re)));
function cdiv(a, b) {
  const den = radd(rmul(b.re, b.re), rmul(b.im, b.im));
  if (isZero(den)) throw err('Math');
  const re = radd(rmul(a.re, b.re), rmul(a.im, b.im));
  const im = rsub(rmul(a.im, b.re), rmul(a.re, b.im));
  return C(rdiv(re, den), rdiv(im, den));
}
const cconj = (a) => C(a.re, rneg(a.im));
const cabs = (a) => rsqrt(radd(rmul(a.re, a.re), rmul(a.im, a.im)));
const carg = (a, ang) => rangle(a.re, a.im, ang);
const cIsReal = (a) => isZero(a.im);
function cpowInt(a, m) {
  if (Math.abs(m) > 64) throw err('Math');
  let r = C(R1(), R0()), base = a, e = Math.abs(m);
  while (e) { if (e & 1) r = cmul(r, base); base = cmul(base, base); e >>= 1; }
  return m < 0 ? cdiv(C(R1(), R0()), r) : r;
}
function cpolar(r, th, ang) { return C(rmul(r, rtrig('cos', th, ang)), rmul(r, rtrig('sin', th, ang))); }
function csqrt(a) {
  if (cIsReal(a)) {
    if (a.re.v >= 0) return C(rsqrt(a.re), R0());
    return C(R0(), rsqrt(rneg(a.re)));
  }
  const r = Math.hypot(a.re.v, a.im.v), th = Math.atan2(a.im.v, a.re.v) / 2;
  return C(RN(Math.sqrt(r) * Math.cos(th)), RN(Math.sqrt(r) * Math.sin(th)));
}

// ---------------------------------------------------------------- matrices & vectors
function M(rows) { return { T: 'M', a: rows }; }
function V(arr) { return { T: 'V', a: arr }; }
const mdims = (m) => [m.a.length, m.a[0].length];
function madd(A, B, sub) {
  const [r, c] = mdims(A), [r2, c2] = mdims(B);
  if (r !== r2 || c !== c2) throw err('Dimension');
  return M(A.a.map((row, i) => row.map((v, j) => (sub ? rsub : radd)(v, B.a[i][j]))));
}
function mmul(A, B) {
  const [r, n] = mdims(A), [n2, c] = mdims(B);
  if (n !== n2) throw err('Dimension');
  const out = [];
  for (let i = 0; i < r; i++) {
    out.push([]);
    for (let j = 0; j < c; j++) { let s = R0(); for (let k = 0; k < n; k++) s = radd(s, rmul(A.a[i][k], B.a[k][j])); out[i].push(s); }
  }
  return M(out);
}
const mscale = (A, s) => M(A.a.map((row) => row.map((v) => rmul(v, s))));
const mtrn = (A) => M(A.a[0].map((_, j) => A.a.map((row) => row[j])));
function mdet(A) {
  const [r, c] = mdims(A); if (r !== c) throw err('Dimension');
  const a = A.a.map((row) => row.slice());
  let det = R1();
  for (let i = 0; i < r; i++) {
    let p = i; while (p < r && isZero(a[p][i])) p++;
    if (p === r) return R0();
    if (p !== i) { [a[p], a[i]] = [a[i], a[p]]; det = rneg(det); }
    det = rmul(det, a[i][i]);
    for (let k = i + 1; k < r; k++) {
      const f = rdiv(a[k][i], a[i][i]);
      for (let j = i; j < r; j++) a[k][j] = rsub(a[k][j], rmul(f, a[i][j]));
    }
  }
  return det;
}
function minv(A) {
  const [r, c] = mdims(A); if (r !== c) throw err('Dimension');
  const a = A.a.map((row, i) => row.concat(row.map((_, j) => (i === j ? R1() : R0()))));
  for (let i = 0; i < r; i++) {
    let p = i; while (p < r && isZero(a[p][i])) p++;
    if (p === r) throw err('Math');
    [a[p], a[i]] = [a[i], a[p]];
    const piv = a[i][i];
    a[i] = a[i].map((v) => rdiv(v, piv));
    for (let k = 0; k < r; k++) if (k !== i) {
      const f = a[k][i];
      if (!isZero(f)) a[k] = a[k].map((v, j) => rsub(v, rmul(f, a[i][j])));
    }
  }
  return M(a.map((row) => row.slice(r)));
}
function vadd(A, B, sub) { if (A.a.length !== B.a.length) throw err('Dimension'); return V(A.a.map((v, i) => (sub ? rsub : radd)(v, B.a[i]))); }
function vdot(A, B) { if (A.a.length !== B.a.length) throw err('Dimension'); return A.a.reduce((s, v, i) => radd(s, rmul(v, B.a[i])), R0()); }
function vcross(A, B) {
  if (A.a.length !== B.a.length) throw err('Dimension');
  let a = A.a, b = B.a;
  if (a.length === 2) { a = a.concat([R0()]); b = b.concat([R0()]); }
  return V([rsub(rmul(a[1], b[2]), rmul(a[2], b[1])), rsub(rmul(a[2], b[0]), rmul(a[0], b[2])), rsub(rmul(a[0], b[1]), rmul(a[1], b[0]))]);
}
const vabs = (A) => rsqrt(A.a.reduce((s, v) => radd(s, rmul(v, v)), R0()));

// ---------------------------------------------------------------- decimal formatting
// disp: {t:'Norm'|'Fix'|'Sci', n}
function sciParts(v, sig) {
  const s = v.toExponential(sig - 1); // d.ddddde+x
  const m = /^(-?)(\d)(?:\.(\d+))?e([+-]\d+)$/.exec(s);
  return { neg: m[1] === '-', d: m[2] + (m[3] || ''), e: parseInt(m[4], 10) };
}
function stripZeros(s) { return s.indexOf('.') >= 0 ? s.replace(/0+$/, '').replace(/\.$/, '') : s; }
function plainFrom(neg, d, e) {
  // digits d (no dot), value = d[0].d[1..] * 10^e
  let s;
  if (e >= 0) {
    if (d.length <= e + 1) s = d + '0'.repeat(e + 1 - d.length);
    else s = d.slice(0, e + 1) + '.' + d.slice(e + 1);
  } else s = '0.' + '0'.repeat(-e - 1) + d;
  return (neg ? '-' : '') + s;
}
function fmtDecimal(v, disp) {
  if (v === 0 || Object.is(v, -0)) {
    if (disp.t === 'Fix') return { m: disp.n ? '0.' + '0'.repeat(disp.n) : '0', e: null };
    if (disp.t === 'Sci') { const n = disp.n || 10; return { m: n > 1 ? '0.' + '0'.repeat(n - 1) : '0', e: 0 }; }
    return { m: '0', e: null };
  }
  if (disp.t === 'Sci') {
    const n = disp.n || 10;
    const p = sciParts(v, n);
    const m = (p.neg ? '-' : '') + p.d[0] + (p.d.length > 1 ? '.' + p.d.slice(1) : '');
    return { m, e: p.e };
  }
  const p = sciParts(v, 10);
  const av = Math.abs(v);
  if (disp.t === 'Fix') {
    if (p.e >= 10) return { m: stripZeros((p.neg ? '-' : '') + p.d[0] + '.' + p.d.slice(1)), e: p.e };
    const decimals = Math.min(disp.n, Math.max(0, 9 - Math.max(p.e, 0)));
    let s = av.toFixed(decimals);
    if (v < 0 && /[1-9]/.test(s)) s = '-' + s;
    return { m: s, e: null };
  }
  const lo = disp.n === 2 ? 1e-9 : 0.01;
  const rounded = Number((p.neg ? '-' : '') + p.d[0] + '.' + p.d.slice(1) + 'e' + p.e);
  if (Math.abs(rounded) >= 1e10 || Math.abs(rounded) < lo) {
    return { m: stripZeros((p.neg ? '-' : '') + p.d[0] + '.' + p.d.slice(1)), e: p.e };
  }
  return { m: stripZeros(plainFrom(p.neg, p.d, p.e)), e: null };
}
function fmtEng(v, shift) {
  if (v === 0) return { m: '0', e: 0 };
  const p = sciParts(v, 10);
  let e3 = Math.floor(p.e / 3) * 3 - 3 * shift;
  const mant = v / Math.pow(10, e3);
  const q = sciParts(mant, 10);
  if (q.e > 10 || q.e < -9) throw err('Math');
  return { m: stripZeros(plainFrom(q.neg, q.d, q.e)), e: e3 };
}

// exact rendering eligibility
function fracFits(q, mixed) {
  if (qint(q)) return babs(q.n) < 10n ** 10n;
  if (mixed) {
    const w = babs(q.n) / q.d, r = babs(q.n) % q.d;
    return (w ? digits(w) : 0) + digits(r) + digits(q.d) <= 10;
  }
  return digits(q.n) + digits(q.d) <= 10;
}
function exactFits(x) {
  if (!x) return false;
  if (x.k === 0) return fracFits(x.a, false);
  if (x.k === -1) return digits(x.c.n) + digits(x.c.d) <= 7;
  if (x.k > 9999) return false;
  const L = x.a.d * x.c.d / bgcd(x.a.d, x.c.d);
  const A = x.a.n * (L / x.a.d), Cc = x.c.n * (L / x.c.d);
  const tot = (qz(x.a) ? 0 : digits(A)) + digits(Cc) + String(x.k).length + (L === 1n ? 0 : digits(L));
  return tot <= 11;
}

// prime factorisation for FACT
function factorize(a) {
  if (!isInt(a) || a.v <= 0 || a.v >= 1e10) throw err('Math');
  let n = a.v; const out = [];
  for (let p = 2; p * p <= n && p <= 1019; p++) {
    let e = 0; while (n % p === 0) { n /= p; e++; }
    if (e) out.push([p, e]);
  }
  let rest = null;
  if (n > 1) { if (n <= 1019 * 1019 || isPrime(n)) out.push([n, 1]); else rest = n; }
  return { f: out, rest };
}
function isPrime(n) { if (n < 2) return false; for (let p = 2; p * p <= n; p++) if (n % p === 0) return false; return true; }

// DMS
function toDMS(v) {
  const neg = v < 0; let a = Math.abs(v);
  let d = Math.floor(a), mf = (a - d) * 60, m = Math.floor(mf + 1e-9), s = (mf - m) * 60;
  s = Math.round(s * 100) / 100; // Casio shows seconds to 2 dp
  if (s >= 60) { s -= 60; m++; }
  if (m >= 60) { m -= 60; d++; }
  return { neg, d, m, s };
}

// ---------------------------------------------------------------- statistics
function statCalc(rows, type, freqOn) {
  // rows: [{x:R, y:R, f:R}]
  const data = rows.map((r) => ({ x: r.x.v, y: r.y ? r.y.v : 0, f: freqOn && r.f ? r.f.v : 1 }));
  for (const d of data) if (d.f < 0 || !Number.isInteger(d.f * 1)) { if (d.f < 0) throw err('Math'); }
  const S = { n: 0, sx: 0, sx2: 0, sy: 0, sy2: 0, sxy: 0, sx3: 0, sx2y: 0, sx4: 0 };
  for (const d of data) {
    S.n += d.f; S.sx += d.f * d.x; S.sx2 += d.f * d.x * d.x; S.sy += d.f * d.y; S.sy2 += d.f * d.y * d.y;
    S.sxy += d.f * d.x * d.y; S.sx3 += d.f * d.x ** 3; S.sx2y += d.f * d.x * d.x * d.y; S.sx4 += d.f * d.x ** 4;
  }
  S.data = data;
  return S;
}
function quartiles(data) {
  // Casio method: expand by frequency (integers), median of halves
  const arr = [];
  for (const d of data) { if (!Number.isInteger(d.f)) throw err('Math'); for (let i = 0; i < d.f; i++) arr.push(d.x); if (arr.length > 40000) throw err('Math'); }
  arr.sort((a, b) => a - b);
  const med = (a) => { const n = a.length; if (!n) throw err('Math'); return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2; };
  const n = arr.length; if (!n) throw err('Math');
  const lower = arr.slice(0, Math.floor(n / 2)), upper = arr.slice(Math.ceil(n / 2));
  return { Q1: n > 1 ? med(lower) : arr[0], med: med(arr), Q3: n > 1 ? med(upper) : arr[0], min: arr[0], max: arr[n - 1] };
}
function solveLinearSystem(A, b) {
  const n = b.length; const a = A.map((r, i) => r.concat([b[i]]));
  for (let i = 0; i < n; i++) {
    let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(a[k][i]) > Math.abs(a[p][i])) p = k;
    if (Math.abs(a[p][i]) < 1e-300) throw err('Math');
    [a[p], a[i]] = [a[i], a[p]];
    for (let k = 0; k < n; k++) if (k !== i) { const f = a[k][i] / a[i][i]; for (let j = i; j <= n; j++) a[k][j] -= f * a[i][j]; }
  }
  return a.map((r, i) => r[n] / r[i]);
}
function regression(S, type) {
  const T = { x: (x) => x, y: (y) => y };
  const tf = {
    'A+BX': [(x) => x, (y) => y],
    'lnX': [(x) => { if (x <= 0) throw err('Math'); return Math.log(x); }, (y) => y],
    'e^X': [(x) => x, (y) => { if (y <= 0) throw err('Math'); return Math.log(y); }],
    'A•B^X': [(x) => x, (y) => { if (y <= 0) throw err('Math'); return Math.log(y); }],
    'A•X^B': [(x) => { if (x <= 0) throw err('Math'); return Math.log(x); }, (y) => { if (y <= 0) throw err('Math'); return Math.log(y); }],
    '1/X': [(x) => { if (x === 0) throw err('Math'); return 1 / x; }, (y) => y],
  };
  const d = S.data;
  if (type === '_+CX²') {
    let n = 0, sx = 0, sx2 = 0, sx3 = 0, sx4 = 0, sy = 0, sxy = 0, sx2y = 0;
    for (const p of d) { n += p.f; sx += p.f * p.x; sx2 += p.f * p.x ** 2; sx3 += p.f * p.x ** 3; sx4 += p.f * p.x ** 4; sy += p.f * p.y; sxy += p.f * p.x * p.y; sx2y += p.f * p.x * p.x * p.y; }
    const [A, B, Cc] = solveLinearSystem([[n, sx, sx2], [sx, sx2, sx3], [sx2, sx3, sx4]], [sy, sxy, sx2y]);
    return { A, B, C: Cc };
  }
  const [fx, fy] = tf[type];
  let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
  for (const p of d) { const X = fx(p.x), Y = fy(p.y); n += p.f; sx += p.f * X; sy += p.f * Y; sxx += p.f * X * X; syy += p.f * Y * Y; sxy += p.f * X * Y; }
  const Sxx = sxx - sx * sx / n, Syy = syy - sy * sy / n, Sxy = sxy - sx * sy / n;
  if (n === 0 || Sxx === 0) throw err('Math');
  const B = Sxy / Sxx, A0 = (sy - B * sx) / n;
  const r = Syy === 0 ? 1 : Sxy / Math.sqrt(Sxx * Syy);
  let A = A0, Bout = B;
  if (type === 'e^X') A = Math.exp(A0);
  if (type === 'A•B^X') { A = Math.exp(A0); Bout = Math.exp(B); }
  if (type === 'A•X^B') A = Math.exp(A0);
  return { A, B: Bout, r };
}
function regEstimate(type, reg, kind, v) {
  const { A, B } = reg, Cc = reg.C;
  if (kind === 'y') {
    switch (type) {
      case 'A+BX': return A + B * v;
      case '_+CX²': return A + B * v + Cc * v * v;
      case 'lnX': if (v <= 0) throw err('Math'); return A + B * Math.log(v);
      case 'e^X': return A * Math.exp(B * v);
      case 'A•B^X': return A * Math.pow(B, v);
      case 'A•X^B': return A * Math.pow(v, B);
      case '1/X': if (v === 0) throw err('Math'); return A + B / v;
    }
  }
  const y = v;
  switch (type) {
    case 'A+BX': if (B === 0) throw err('Math'); return (y - A) / B;
    case '_+CX²': {
      if (Cc === 0) { if (B === 0) throw err('Math'); return (y - A) / B; }
      const D = B * B - 4 * Cc * (A - y); if (D < 0) throw err('Math');
      return kind === 'x1' ? (-B + Math.sqrt(D)) / (2 * Cc) : (-B - Math.sqrt(D)) / (2 * Cc);
    }
    case 'lnX': return Math.exp((y - A) / B);
    case 'e^X': if (y / A <= 0) throw err('Math'); return Math.log(y / A) / B;
    case 'A•B^X': if (y / A <= 0) throw err('Math'); return Math.log(y / A) / Math.log(B);
    case 'A•X^B': if (y / A <= 0) throw err('Math'); return Math.pow(y / A, 1 / B);
    case '1/X': if (y === A) throw err('Math'); return B / (y - A);
  }
  throw err('Math');
}

// ---------------------------------------------------------------- distributions
function erfc(x) {
  // high-precision complementary error function
  const z = Math.abs(x);
  let r;
  if (z < 2.5) {
    // series for erf
    let sum = z, term = z, n = 0;
    do { n++; term *= -z * z / n; sum += term / (2 * n + 1); } while (Math.abs(term / (2 * n + 1)) > 1e-17 * Math.abs(sum) && n < 200);
    r = 1 - 2 / Math.sqrt(Math.PI) * sum;
  } else {
    // continued fraction (Lentz)
    let f = z, Cc = z, D = 0, tiny = 1e-300;
    for (let n = 1; n < 300; n++) {
      const an = n / 2;
      D = z + an * D; D = D === 0 ? tiny : D; D = 1 / D;
      Cc = z + an / Cc; Cc = Cc === 0 ? tiny : Cc;
      const del = Cc * D; f *= del;
      if (Math.abs(del - 1) < 1e-16) break;
    }
    r = Math.exp(-z * z) / Math.sqrt(Math.PI) / f;
  }
  return x >= 0 ? r : 2 - r;
}
const Phi = (z) => 0.5 * erfc(-z / Math.SQRT2);
function normInv(p) {
  if (p <= 0 || p >= 1) throw err('Math');
  // Acklam
  const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
  const b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01];
  const c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
  const d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
  let x;
  if (p < 0.02425) { const q = Math.sqrt(-2 * Math.log(p)); x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  else if (p > 1 - 0.02425) { const q = Math.sqrt(-2 * Math.log(1 - p)); x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  else { const q = p - 0.5, r = q * q; x = (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1); }
  for (let i = 0; i < 3; i++) { const e = Phi(x) - p; const u = e * Math.sqrt(2 * Math.PI) * Math.exp(x * x / 2); x = x - u / (1 + x * u / 2); }
  return x;
}
function lgamma(x) {
  const g = 7, cf = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
  x -= 1; let a = cf[0]; const t = x + g + 0.5;
  for (let i = 1; i < 9; i++) a += cf[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}
function lchoose(n, k) {
  if (n < 1000) { let s = 0; for (let i = 1; i <= k; i++) s += Math.log((n - k + i) / i); return s; }
  return lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1);
}
const DIST = {
  normPD(x, s, m) { if (s <= 0) throw err('Math'); return Math.exp(-((x - m) ** 2) / (2 * s * s)) / (s * Math.sqrt(2 * Math.PI)); },
  normCD(lo, hi, s, m) { if (s <= 0) throw err('Math'); return Phi((hi - m) / s) - Phi((lo - m) / s); },
  invNorm(area, s, m) { if (s <= 0 || area < 0 || area > 1) throw err('Math'); return m + s * normInv(area); },
  binPD(x, N, p) {
    if (!Number.isInteger(N) || N < 0 || N > 100000 || p < 0 || p > 1) throw err('Math');
    if (!Number.isInteger(x) || x < 0 || x > N) return x < 0 || x > N ? 0 : (() => { throw err('Math'); })();
    if (p === 0) return x === 0 ? 1 : 0; if (p === 1) return x === N ? 1 : 0;
    return Math.exp(lchoose(N, x) + x * Math.log(p) + (N - x) * Math.log(1 - p));
  },
  binCD(x, N, p) { if (!Number.isInteger(x)) throw err('Math'); let s = 0; for (let k = 0; k <= Math.min(x, N); k++) s += DIST.binPD(k, N, p); return Math.min(1, s); },
  poiPD(x, mu) {
    if (mu <= 0 || mu > 100000000) throw err('Math');
    if (!Number.isInteger(x) || x < 0) throw err('Math');
    return Math.exp(-mu + x * Math.log(mu) - lgamma(x + 1));
  },
  poiCD(x, mu) { if (!Number.isInteger(x) || x < 0) throw err('Math'); let s = 0; for (let k = 0; k <= x; k++) s += DIST.poiPD(k, mu); return Math.min(1, s); },
};

// ---------------------------------------------------------------- constants & conversions
const CONSTS = [
  ['mₚ', 'proton mass', '1.672621777e-27'], ['mₙ', 'neutron mass', '1.674927351e-27'], ['mₑ', 'electron mass', '9.10938291e-31'],
  ['m_μ', 'muon mass', '1.883531475e-28'], ['a₀', 'Bohr radius', '5.2917721092e-11'], ['h', 'Planck constant', '6.62606957e-34'],
  ['μ_N', 'nuclear magneton', '5.05078353e-27'], ['μ_B', 'Bohr magneton', '9.27400968e-24'], ['ħ', 'reduced Planck constant', '1.054571726e-34'],
  ['α', 'fine-structure constant', '7.2973525698e-3'], ['rₑ', 'classical electron radius', '2.8179403267e-15'], ['λ_c', 'Compton wavelength', '2.4263102389e-12'],
  ['γₚ', 'proton gyromagnetic ratio', '2.675222005e8'], ['λ_cp', 'proton Compton wavelength', '1.32140985623e-15'], ['λ_cn', 'neutron Compton wavelength', '1.3195909068e-15'],
  ['R∞', 'Rydberg constant', '10973731.568539'], ['u', 'atomic mass unit', '1.660538921e-27'], ['μₚ', 'proton magnetic moment', '1.410606743e-26'],
  ['μₑ', 'electron magnetic moment', '-9.28476430e-24'], ['μₙ', 'neutron magnetic moment', '-9.6623647e-27'], ['μ_μ', 'muon magnetic moment', '-4.49044807e-26'],
  ['F', 'Faraday constant', '96485.3365'], ['e', 'elementary charge', '1.602176565e-19'], ['N_A', 'Avogadro constant', '6.02214129e23'],
  ['k', 'Boltzmann constant', '1.3806488e-23'], ['V_m', 'molar volume of ideal gas', '22.710953e-3'], ['R', 'molar gas constant', '8.3144621'],
  ['c₀', 'speed of light in vacuum', '299792458'], ['C₁', 'first radiation constant', '3.74177153e-16'], ['C₂', 'second radiation constant', '1.4387770e-2'],
  ['σ', 'Stefan–Boltzmann constant', '5.670373e-8'], ['ε₀', 'electric constant', '8.854187817e-12'], ['μ₀', 'magnetic constant', '1.2566370614e-6'],
  ['φ₀', 'magnetic flux quantum', '2.067833758e-15'], ['g', 'standard acceleration of gravity', '9.80665'], ['G₀', 'conductance quantum', '7.7480917346e-5'],
  ['Z₀', 'characteristic impedance of vacuum', '376.730313461'], ['t', 'Celsius temperature', '273.15'], ['G', 'Newtonian constant of gravitation', '6.67384e-11'],
  ['atm', 'standard atmosphere', '101325'],
];
const CONVS = [
  ['in▶cm', '2.54'], ['cm▶in', '/2.54'], ['ft▶m', '0.3048'], ['m▶ft', '/0.3048'], ['yd▶m', '0.9144'], ['m▶yd', '/0.9144'],
  ['mile▶km', '1.609344'], ['km▶mile', '/1.609344'], ['n mile▶m', '1852'], ['m▶n mile', '/1852'], ['acre▶m²', '4046.856422'], ['m²▶acre', '/4046.856422'],
  ['gal(US)▶ℓ', '3.785411784'], ['ℓ▶gal(US)', '/3.785411784'], ['gal(UK)▶ℓ', '4.54609'], ['ℓ▶gal(UK)', '/4.54609'],
  ['pc▶km', '3.085677581e13'], ['km▶pc', '/3.085677581e13'], ['km/h▶m/s', '/3.6'], ['m/s▶km/h', '3.6'], ['oz▶g', '28.34952313'], ['g▶oz', '/28.34952313'],
  ['lb▶kg', '0.45359237'], ['kg▶lb', '/0.45359237'], ['atm▶Pa', '101325'], ['Pa▶atm', '/101325'], ['mmHg▶Pa', '133.3223684'], ['Pa▶mmHg', '/133.3223684'],
  ['hp▶kW', '0.745699872'], ['kW▶hp', '/0.745699872'], ['kgf/cm²▶Pa', '98066.5'], ['Pa▶kgf/cm²', '/98066.5'], ['kgf•m▶J', '9.80665'], ['J▶kgf•m', '/9.80665'],
  ['lbf/in²▶kPa', '6.894757293'], ['kPa▶lbf/in²', '/6.894757293'], ['°F▶°C', 'F2C'], ['°C▶°F', 'C2F'], ['J▶cal', '/4.184'], ['cal▶J', '4.184'],
];
function litFromString(s) {
  const m = /^(-?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/.exec(s);
  const r = rfromLiteral(m[2], m[3] || '', m[4] ? parseInt(m[4], 10) : 0);
  return m[1] ? rneg(r) : r;
}
function applyConv(id, a) {
  const f = CONVS[id - 1][1];
  if (f === 'F2C') return rdiv(rsub(a, RQ(32)), RQ(9, 5));
  if (f === 'C2F') return radd(rmul(a, RQ(9, 5)), RQ(32));
  if (f[0] === '/') return rdiv(a, litFromString(f.slice(1)));
  return rmul(a, litFromString(f));
}

G.CasioMath = {
  CalcError, err, ERR_TEXT, Q, Q0, Q1, qadd, qsub, qmul, qdiv, qneg, qz, qint, qnum, qsign, qeq, qpow, bgcd, babs, digits,
  R, RX, RN, RQ, R0, R1, mk, isR, isZero, isInt, ratOf, radd, rneg, rsub, rmul, rdiv, rabs, rsqrt, rpow, rpowInt, rnroot, rroot,
  rfromLiteral, rFromString, litFromString, rtrig, rinvtrig, rangle, rlog10, rln, rlogb, rexp, rten, rfact, rperm, rcomb, rgcd, rlcm,
  rdivRem, rround, rtrunc, rhyp, toRad, fromRad, exactDeg, degToAngle, xval, xIsRat, Xr, Xn, xmul, xadd, xdiv,
  C, toC, cadd, csub, cneg, cmul, cdiv, cconj, cabs, carg, cIsReal, cpowInt, cpolar, csqrt,
  M, V, mdims, madd, mmul, mscale, mtrn, mdet, minv, vadd, vdot, vcross, vabs,
  fmtDecimal, fmtEng, fracFits, exactFits, factorize, toDMS, statCalc, quartiles, regression, regEstimate, DIST, CONSTS, CONVS, applyConv,
  solveLinearSystem,
};
})(typeof window !== 'undefined' ? window : globalThis);

