// Random numbers and tidy maths writing, shared by the question files. No page or screen code.
// Equations use the writing of js/equation.js. Decimal commas and semicolons as in South African schools.

export const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
export const pick = a => a[rnd(0, a.length - 1)];
/** Tries until the numbers suit the question. */
export function until(make, good) {
  for (let i = 0; i < 20000; i++) { const v = make(); if (good(v)) return v; }
  throw new Error('No numbers suit this question');
}
export const not0 = (a, b) => until(() => rnd(a, b), v => v !== 0);
export const shuffled = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rnd(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
export const sum = a => a.reduce((s, v) => s + v, 0);
export const fact = n => (n < 2 ? 1 : n * fact(n - 1));
export const choose = (n, r) => Math.round(fact(n) / fact(r) / fact(n - r));
export const RAD = Math.PI / 180;
export const NAMES = ['Thandi', 'Sipho', 'Lerato', 'Johan', 'Aisha', 'Zanele', 'Pieter', 'Naledi', 'Kabelo', 'Priya'];
export const TRIPLES = [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25], [20, 21, 29]];

// ---------- numbers ----------

export const S = '\u00a0'; // a space that does not break the line
export const fixed = (v, n = 2) => { const r = Math.round((v + Math.sign(v) * 1e-9) * 10 ** n) / 10 ** n; return (r === 0 ? 0 : r).toFixed(n).replace('.', ','); };
export const num = v => String(+v.toFixed(8)).replace('.', ',');
export const thousands = s => String(s).replace(/\B(?=(\d{3})+(?!\d))/g, S);
export const rand = v => { const [a, b] = (Number.isInteger(v) ? String(v) : v.toFixed(2)).split('.'); return `R${thousands(a)}${b ? ',' + b : ''}`; };
/** A number inside a sentence, with a proper minus sign. */
export const plain = v => num(v).replace('-', '−');
export const list = a => a.map(v => (typeof v === 'number' ? plain(v) : v)).join('; ');
export const say = (x, y) => `(${x};${S}${y})`.replace(/-/g, '−'); // a point inside a sentence

// ---------- equations ----------

export const up = s => `\\operatorname{${s}}`; // upright words
export const OR = up(`${S}or${S}`), AND = up(`${S}and${S}`), GAP = up(S);
export const words = text => ({ text });
export const cents = v => up(rand(+v.toFixed(2)));
export const frac = (n, d = 1) => { const g = gcd(n, d) || 1; n /= g; d /= g; if (d < 0) { n = -n; d = -d; } return d === 1 ? String(n) : `${n < 0 ? '-' : ''}\\frac{${Math.abs(n)}}{${d}}`; };
/** Joins [coefficient, letters] pairs: [[2,'x^2'],[-1,'x'],[3,'']] gives 2x^2-x+3. A coefficient may be [n, d]. */
export function terms(pairs) {
  let out = '';
  for (const [k, v] of pairs) {
    const [n, d] = Array.isArray(k) ? k : [k, 1];
    if (!n) continue;
    const a = frac(Math.abs(n), Math.abs(d));
    out += (n * d < 0 ? '-' : out ? '+' : '') + (a === '1' && v ? '' : a) + v;
  }
  return out || '0';
}
export const poly = (cs, x = 'x') => terms(cs.map((c, i) => { const p = cs.length - 1 - i; return [c, p > 1 ? `${x}^{${p}}` : p ? x : '']; }));
export const br = (a, b, x = 'x') => (b ? `(${poly([a, b], x)})` : poly([a, 0], x));
/** Two brackets, with equal ones written as a square. */
export const pair = (p, q) => (p === q ? `${p}^2` : p + q);
export const pow = (b, n) => (n === 0 ? '' : n === 1 ? b : `${b}^{${n}}`);
export const point = (x, y) => `(${x};${GAP}{${y}})`;
export const roots = (x, rs) => [...new Set(rs)].map(r => `${x}=${r}`).join(OR);
/** Fractions [n, d] from small to large, written out. */
export const order = (...rs) => rs.sort((a, b) => a[0] / a[1] - b[0] / b[1]).map(r => frac(...r));
export const mul = (a, b) => { const out = Array(a.length + b.length - 1).fill(0); a.forEach((p, i) => b.forEach((q, j) => { out[i + j] += p * q; })); return out; };
export const at = (f, x) => f.reduce((s, c) => s * x + c, 0);
export const slope = f => f.slice(0, -1).map((c, i) => c * (f.length - 1 - i));
/** Largest square inside n: 48 gives [4, 3]. */
export const surd = n => { let k = 1; for (let i = 2; i * i <= n; i++) while (n % (i * i) === 0) { n /= i * i; k *= i; } return [k, n]; };
export const root = (n, k = 1) => { const [a, b] = surd(n), c = a * k; return b === 1 ? String(c) : `${c === 1 ? '' : c === -1 ? '-' : c}\\sqrt{${b}}`; };
export const disc = (a, b, c) => b * b - 4 * a * c;
export const square = n => n >= 0 && Number.isInteger(Math.sqrt(n));
export const nCr = (n, r) => `{}^{${n}}C_{${r}}`;

/** Area under the normal curve from 0 to z, to four decimal places as in the exam table. */
export function H(z) { let s = 0; const n = 2000, h = z / n; for (let i = 0; i <= n; i++) s += (i === 0 || i === n ? 1 : i % 2 ? 4 : 2) * Math.exp(-((i * h) ** 2) / 2); return Math.round(s * h / 3 / Math.sqrt(2 * Math.PI) * 1e4) / 1e4; }
