// Grades 10 to 12 Mathematics. Each maker takes the level, 0, 1 or 2, and gives
// { ask, eq?: [equations], ans: [equation or { text }] }.
import {
  rnd, pick, until, not0, shuffled, gcd, sum, fact, RAD, NAMES, TRIPLES, S, fixed, num, thousands, rand, plain, list, say, up, OR, AND, GAP, words,
  cents, frac, terms, poly, br, pair, pow, point, roots, order, mul, at, slope, surd, root, disc, square,
} from './questions-kit.js';

const FLIP = { '<': '>', '>': '<', '≤': '≥', '≥': '≤' };
const deg = a => `${a}°`;
const rate = (a, b) => rnd(a * 2, b * 2) / 2;
const signed = v => (v > 0 ? `+${v}` : v < 0 ? String(v) : '');
const lead = a => (a === 1 ? '' : a === -1 ? '-' : a);

// Exact values made of 1, √2, √3 and √6, as [n, d] fractions in that order.
const BASE = [1, 2, 3, 6];
const fAdd = ([a, b], [c, d]) => low([a * d + b * c, b * d]), fMul = ([a, b], [c, d]) => low([a * c, b * d]);
function low([a, b]) { const g = gcd(a, b) || 1; return [a / g, b / g]; }
const exact = o => BASE.map(b => o[b] ?? [0, 1]);
const xAdd = (p, q) => p.map((v, i) => fAdd(v, q[i]));
const xScale = (p, k) => p.map(v => fMul(v, k));
function xMul(p, q) {
  let out = exact({});
  p.forEach((a, i) => q.forEach((b, j) => {
    if (!a[0] || !b[0]) return;
    const [k, r] = surd(BASE[i] * BASE[j]);
    out = xAdd(out, exact({ [r]: fMul(fMul(a, b), [k, 1]) }));
  }));
  return out;
}
function xWrite(p) {
  const used = p.map((v, i) => [v, BASE[i]]).filter(([v]) => v[0]);
  if (!used.length) return '0';
  const d = used.reduce((m, [v]) => m * v[1] / gcd(m, v[1]), 1);
  const top = terms(used.map(([v, b]) => [v[0] * d / v[1], b === 1 ? '' : `\\sqrt{${b}}`]));
  if (d === 1) return top;
  return used.length === 1 && top[0] === '-' ? `-\\frac{${top.slice(1)}}{${d}}` : `\\frac{${top}}{${d}}`;
}
const SIN = { 0: exact({}), 30: exact({ 1: [1, 2] }), 45: exact({ 2: [1, 2] }), 60: exact({ 3: [1, 2] }), 90: exact({ 1: [1, 1] }) };
const TAN = { 0: exact({}), 30: exact({ 3: [1, 3] }), 45: exact({ 1: [1, 1] }), 60: exact({ 3: [1, 1] }) };
const trig = (f, a) => (f === 'sin' ? SIN[a] : f === 'cos' ? SIN[90 - a] : TAN[a]);

// ---------- Grade 10 ----------

function products(l) {
  const ask = 'Expand and simplify:';
  if (l === 0) { const a = not0(-9, 9), b = not0(-9, 9); return { ask, eq: [pair(br(1, a), br(1, b))], ans: [poly([1, a + b, a * b])] }; }
  if (l === 1) {
    const a = rnd(2, 5), b = not0(-6, 6), c = rnd(1, 5), d = not0(-6, 6), t = terms([[a, 'x'], [b, 'y']]);
    if (rnd(0, 1)) return { ask, eq: [`(${t})^2`], ans: [terms([[a * a, 'x^2'], [2 * a * b, 'xy'], [b * b, 'y^2']])] };
    return { ask, eq: [pair(`(${t})`, `(${terms([[c, 'x'], [d, 'y']])})`)], ans: [terms([[a * c, 'x^2'], [a * d + b * c, 'xy'], [b * d, 'y^2']])] };
  }
  const a = [rnd(1, 3), not0(-5, 5)], b = [rnd(1, 3), not0(-5, 5), not0(-6, 6)];
  return { ask, eq: [`(${poly(a)})(${poly(b)})`], ans: [poly(mul(a, b))] };
}

function factorise(l) {
  const ask = 'Factorise fully:', kind = rnd(0, 2);
  const two = (hi, m) => until(() => [rnd(2, hi), not0(-m, m), rnd(1, 3), not0(-m, m)], ([p, q, r, s]) => gcd(p, q) === 1 && gcd(r, s) === 1 && p * s + q * r !== 0);
  if (l === 0) {
    if (kind === 0) { const k = rnd(2, 9), [a, b] = until(() => [rnd(1, 7), not0(-9, 9)], v => gcd(...v) === 1); return { ask, eq: [poly([k * a, k * b, 0])], ans: [`${k}x(${poly([a, b])})`] }; }
    if (kind === 1) { const a = rnd(2, 12), k = pick([1, 2, 3].filter(v => gcd(v, a) === 1)); return { ask, eq: [poly([k * k, 0, -a * a])], ans: [`(${poly([k, -a])})(${poly([k, a])})`] }; }
    const [a, b] = until(() => [not0(-9, 9), not0(-9, 9)], ([p, q]) => p + q);
    return { ask, eq: [poly([1, a + b, a * b])], ans: [pair(br(1, a), br(1, b))] };
  }
  if (l === 1) {
    if (kind === 0) { const [a, b, c, d] = two(5, 7); return { ask, eq: [poly(mul([a, b], [c, d]))], ans: [pair(br(a, b), br(c, d))] }; }
    if (kind === 1) { const k = rnd(2, 5), [a, b] = until(() => [not0(-8, 8), not0(-8, 8)], ([p, q]) => p + q); return { ask, eq: [poly([k, k * (a + b), k * a * b])], ans: [k + pair(br(1, a), br(1, b))] }; }
    const [a, b] = until(() => [rnd(2, 7), not0(-7, 7)], ([p, q]) => gcd(p, q) === 1), c = not0(-6, 6); // grouping
    return { ask, eq: [terms([[a, 'xy'], [b, 'y'], [a * c, 'x'], [b * c, '']])], ans: [`(${poly([a, b])})(${poly([1, c], 'y')})`] };
  }
  if (kind === 0) { // sum or difference of cubes
    const [a, b] = until(() => [rnd(1, 4), rnd(1, 5)], ([p, q]) => gcd(p, q) === 1), s = pick([1, -1]), y = pick(['', 'y']);
    return { ask, eq: [terms([[a ** 3, 'x^3'], [s * b ** 3, y && 'y^3']])], ans: [`(${terms([[a, 'x'], [s * b, y]])})(${terms([[a * a, 'x^2'], [-s * a * b, `x${y}`], [b * b, y && 'y^2']])})`] };
  }
  if (kind === 1) {
    const k = rnd(2, 3), [a, b, c, d] = two(4, 5), f = mul([a, b], [c, d]);
    return { ask, eq: [terms([[k * f[0], 'x^2'], [k * f[1], 'xy'], [k * f[2], 'y^2']])], ans: [k + pair(`(${terms([[a, 'x'], [b, 'y']])})`, `(${terms([[c, 'x'], [d, 'y']])})`)] };
  }
  const a = rnd(1, 3), k = rnd(1, 3);
  return { ask, eq: [poly([k, 0, 0, 0, -k * a ** 4])], ans: [`${lead(k)}(x-${a})(x+${a})(x^2+${a * a})`] };
}

function exponents(l) {
  const ask = 'Simplify and write with positive exponents:', ask2 = 'Simplify without a calculator:';
  if (l === 0) { const [a, b, c] = until(() => [rnd(2, 8), rnd(2, 8), rnd(2, 9)], v => v[0] + v[1] !== v[2]), n = a + b - c; return { ask, eq: [`\\frac{x^{${a}}×x^{${b}}}{x^{${c}}}`], ans: [n > 0 ? pow('x', n) : `\\frac{1}{${pow('x', -n)}}`] }; }
  if (l === 1) {
    const k = rnd(2, 3), n = rnd(2, 3), a = rnd(1, 4), b = rnd(1, 4), c = rnd(1, 6), d = rnd(1, 9), x = a * n - c, y = b * n - d;
    const top = k ** n + pow('x', Math.max(x, 0)) + pow('y', Math.max(y, 0)), below = pow('x', Math.max(-x, 0)) + pow('y', Math.max(-y, 0));
    return { ask, eq: [`\\frac{(${k}${pow('x', a)}${pow('y', b)})^{${n}}}{${pow('x', c)}${pow('y', d)}}`], ans: [below ? `\\frac{${top}}{${below}}` : top] };
  }
  const b = pick([2, 3, 5]);
  if (rnd(0, 1)) { const p = rnd(2, b === 2 ? 5 : 3), q = rnd(0, p - 1); return { ask: ask2, eq: [`\\frac{${b}^{${poly([1, p], 'n')}}-${b}^{${poly([1, q], 'n')}}}{${b}^{n}}`], ans: [String(b ** p - b ** q)] }; }
  const [p, q] = until(() => [rnd(1, 3), not0(-2, 3)], v => 2 * v[1] !== v[0]), r = p - 2 * q;
  return { ask: ask2, eq: [`\\frac{${b}^{n+${p}}×${b * b}^{n}}{${b}^{n}×${b * b}^{${poly([1, q], 'n')}}}`], ans: [r > 0 ? String(b ** r) : `\\frac{1}{${b ** -r}}`] };
}
function expEquations(l) {
  const ask = 'Solve for x without a calculator:', b = pick([2, 3, 5]);
  if (l === 0) { const n = until(() => rnd(-3, b === 2 ? 6 : 3), v => v !== 0 && v !== 1); return { ask, eq: [`${b}^{x}=${n > 0 ? b ** n : `\\frac{1}{${b ** -n}}`}`], ans: [`x=${n}`] }; }
  if (l === 1) { const [p, n, k] = until(() => [rnd(1, 2), not0(-5, 5), rnd(1, b === 2 ? 5 : 3)], ([u, v, w]) => (w - v) % u === 0 && w !== v); return { ask, eq: [`${b}^{${poly([p, n])}}=${b ** k}`], ans: [`x=${frac(k - n, p)}`] }; }
  if (rnd(0, 1)) { const k = rnd(1, 2), n = rnd(0, 3); return { ask, eq: [`${b}^{x+${k}}+${b}^{x}=${(b ** k + 1) * b ** n}`], ans: [`x=${n}`] }; }
  const c = rnd(2, 7), k = not0(-3, 3), n = rnd(1, 3);
  return { ask, eq: [`${c}×${b}^{${poly([1, k])}}=${c * b ** n}`], ans: [`x=${n - k}`] };
}

export function linear(l) {
  const ask = 'Solve for x:', x = not0(-9, 9);
  if (l === 0) { const a = pick([-5, -4, -3, -2, 2, 3, 4, 5, 6, 7]), b = not0(-15, 15); return { ask, eq: [`${poly([a, b])}=${a * x + b}`], ans: [`x=${x}`] }; }
  if (l === 1) { const a = pick([-4, -3, -2, 2, 3, 4, 5]), b = not0(-6, 6), c = until(() => not0(-6, 6), v => v !== a); return { ask, eq: [`${a}(${poly([1, b])})=${poly([c, a * (x + b) - c * x])}`], ans: [`x=${x}`] }; }
  const [m, n] = pick([[2, 3], [3, 4], [2, 5], [3, 5], [4, 5]]), a = until(() => not0(-9, 9), v => (x + v) % m === 0), b = until(() => not0(-9, 9), v => (x + v) % n === 0);
  return { ask, eq: [`\\frac{${poly([1, a])}}{${m}}-\\frac{${poly([1, b])}}{${n}}=${(x + a) / m - (x + b) / n}`], ans: [`x=${x}`] };
}
function inequalities(l) {
  const ask = 'Solve for x:', x = not0(-8, 8), s = pick(Object.keys(FLIP));
  if (l === 0) { const a = rnd(2, 6), b = not0(-12, 12); return { ask, eq: [`${poly([a, b])}${s}${a * x + b}`], ans: [`x${s}${x}`] }; }
  if (l === 1) { const a = -rnd(2, 6), c = rnd(0, 4), b = not0(-9, 9); return { ask, eq: [`${poly([a, b])}${s}${poly([c, (a - c) * x + b])}`], ans: [`x${FLIP[s]}${x}`] }; }
  const a = pick([-3, -2, 2, 3]), b = not0(-6, 6), y = x + rnd(2, 6), e = pick(['<', '≤']), f = pick(['<', '≤']);
  const lo = Math.min(a * x + b, a * y + b), hi = Math.max(a * x + b, a * y + b);
  return { ask, eq: [`${lo}${e}${poly([a, b])}${f}${hi}`], ans: [a > 0 ? `${x}${e}x${f}${y}` : `${x}${f}x${e}${y}`] };
}
function quadratics(l) {
  const ask = 'Solve for x:';
  if (l === 0) { const [a, b] = until(() => [rnd(-9, 9), not0(-9, 9)], ([p, q]) => p + q); return { ask, eq: [`${poly([1, -a - b, a * b])}=0`], ans: [roots('x', order([a, 1], [b, 1]))] }; }
  const [a, b, c, d] = until(() => [rnd(2, 5), not0(-7, 7), rnd(1, 2), not0(-7, 7)], ([p, q, r, s]) => gcd(p, q) === 1 && gcd(r, s) === 1 && p * s + q * r !== 0), f = mul([a, b], [c, d]), rs = order([-b, a], [-d, c]);
  if (l === 1) return { ask, eq: [`${poly(f)}=0`], ans: [roots('x', rs)] };
  if (rnd(0, 1)) return { ask, eq: [`x(${poly([f[0], f[1]])})=${-f[2]}`], ans: [roots('x', rs)] };
  const [p, q] = until(() => [not0(-8, 8), not0(-8, 8)], ([u, v]) => u + v && u !== v); // x + pq/x = p + q
  return { ask, eq: [`x${p * q > 0 ? '+' : '-'}\\frac{${Math.abs(p * q)}}{x}=${p + q}`], ans: [roots('x', order([p, 1], [q, 1]))] };
}
function simultaneous(l) {
  const x = not0(-6, 6), y = not0(-6, 6), ask = 'Solve for x and y:', ans = [`x=${x}${AND}y=${y}`];
  const row = (a, b) => `${terms([[a, 'x'], [b, 'y']])}=${a * x + b * y}`;
  if (l === 0) return { ask, eq: [row(1, 1), row(1, -1)], ans };
  const m = l === 1 ? 4 : 7;
  const [a, b, c, d] = until(() => [l === 1 ? 1 : rnd(2, m), not0(-m, m), rnd(2, m), not0(-m, m)], ([p, q, r, s]) => p * s !== q * r && (l === 1 || (Math.abs(q) > 1 && Math.abs(s) > 1)) && gcd(p, q) === 1 && gcd(r, s) === 1);
  return { ask, eq: [row(a, b), row(c, d)], ans };
}
export function patterns(l) {
  const d = until(() => rnd(-9, 9), v => Math.abs(v) > 1), a = rnd(-12, 20), t = n => a + (n - 1) * d, Tn = `T_n=${poly([d, a - d], 'n')}`, seq = list([1, 2, 3, 4].map(t));
  if (l === 0) return { ask: `Find the general term of the pattern ${seq}; …`, ans: [Tn] };
  if (l === 1) { const n = rnd(20, 80); return { ask: `Which term of the pattern ${seq}; … is equal to ${plain(t(n))}?`, ans: [`n=${n}`] }; }
  const p = rnd(3, 6), q = p + rnd(3, 9);
  return { ask: `In a linear pattern, term ${p} is ${plain(t(p))} and term ${q} is ${plain(t(q))}. Find the general term.`, ans: [Tn] };
}
function points(l) {
  const [a, b, c, d] = until(() => [1, 1, 1, 1].map(() => rnd(-8, 8)), ([p, q, r, s]) => p !== r && q !== s), AB = `A${say(a, b)} and B${say(c, d)}`;
  if (l === 0) return rnd(0, 1) ? { ask: `Find the midpoint M of AB if ${AB}.`, ans: [`M${point(frac(a + c, 2), frac(b + d, 2))}`] } : { ask: `Find the gradient of AB if ${AB}.`, ans: [`m=${frac(d - b, c - a)}`] };
  if (l === 1) return { ask: `Find the length of AB if ${AB}. Leave your answer in surd form if necessary.`, ans: [`AB=${root((a - c) ** 2 + (b - d) ** 2)}`] };
  if (rnd(0, 1)) return { ask: `M${say(a, b)} is the midpoint of PQ and P is the point ${say(c, d)}. Find the coordinates of Q.`, ans: [`Q${point(2 * a - c, 2 * b - d)}`] };
  const [p, q, h] = pick(TRIPLES.slice(0, 3)), s = pick([1, -1]);
  return { ask: `The distance between A${say(a, b)} and B${say(a + s * p, 'k')} is ${h} units. Find the possible values of k.`, ans: [roots('k', order([b - q, 1], [b + q, 1]))] };
}
function specialAngles(l) {
  const ask = 'Find the exact value without a calculator:', f = () => pick(['sin', 'cos', 'tan']), a = () => pick([30, 45, 60]), w = (g, x, n) => `${g}${n ? `^${n}` : ''} ${deg(x)}`;
  if (l === 0) { const g = f(), x = pick([0, 30, 45, 60, 90].filter(v => g !== 'tan' || v < 90)); return { ask, eq: [w(g, x)], ans: [xWrite(trig(g, x))] }; }
  const [g, x, h, y] = until(() => [f(), a(), f(), a()], v => v[0] !== v[2] || v[1] !== v[3]), GH = xMul(trig(g, x), trig(h, y));
  if (l === 1) { const k = rnd(1, 4); return { ask, eq: [`${lead(k)}${w(g, x)}\\cdot ${w(h, y)}`], ans: [xWrite(xScale(GH, [k, 1]))] }; }
  const k = rnd(2, 4), z = a(), j = f(), s = pick([1, -1]);
  return { ask, eq: [`${k}${w(g, x)}\\cdot ${w(h, y)}${s > 0 ? '+' : '-'}${w(j, z, 2)}`], ans: [xWrite(xAdd(xScale(GH, [k, 1]), xScale(xMul(trig(j, z), trig(j, z)), [s, 1])))] };
}
function rightTriangles(l) {
  const A = rnd(22, 68), h = rnd(6, 25), T = 'In ΔABC, B = 90°';
  if (l === 0) {
    const [want, v, s] = pick([['BC', h * Math.sin(A * RAD), 'AC'], ['AB', h * Math.cos(A * RAD), 'AC'], ['BC', h * Math.tan(A * RAD), 'AB']]);
    return { ask: `${T}, A = ${deg(A)} and ${s} = ${h}${S}cm. Find the length of ${want}, correct to two decimal places.`, ans: [`${want}=${fixed(v)}${up(`${S}cm`)}`] };
  }
  if (l === 1) {
    const [p, q] = until(() => [rnd(3, 14), rnd(4, 18)], v => v[0] !== v[1]), [s, v] = q > p ? [`BC = ${p}${S}cm and AC = ${q}${S}cm`, Math.asin(p / q)] : [`BC = ${p}${S}cm and AB = ${q}${S}cm`, Math.atan(p / q)];
    return { ask: `${T}, ${s}. Find the size of A, correct to two decimal places.`, ans: [`A=${fixed(v / RAD)}°`] };
  }
  if (rnd(0, 1)) { const d = rnd(15, 80), e = rnd(12, 68), k = pick([1.5, 1.6, 1.7, 1.8]); return { ask: `${pick(NAMES)} stands ${d}${S}m from the foot of a building on level ground. The angle of elevation of the top, from eye level ${num(k)}${S}m above the ground, is ${deg(e)}. How tall is the building, correct to two decimal places?`, ans: [`${fixed(d * Math.tan(e * RAD) + k)}${up(`${S}m`)}`] }; }
  const H = rnd(25, 90), a = rnd(20, 40), b = a + rnd(10, 30);
  return { ask: `From the top of a cliff ${H}${S}m high, the angles of depression of two boats in line with the foot of the cliff are ${deg(a)} and ${deg(b)}. How far apart are the boats, correct to two decimal places?`, ans: [`${fixed(H / Math.tan(a * RAD) - H / Math.tan(b * RAD))}${up(`${S}m`)}`] };
}
export function interest(l) {
  const P = rnd(4, 60) * 500, n = rnd(2, 8), r = rate(5, 12), who = pick(NAMES);
  if (l === 0) return { ask: `${who} invests ${rand(P)} at ${num(r)}% p.a. simple interest. How much is the investment worth after ${n} years?`, ans: [`A=${cents(P * (1 + n * r / 100))}`] };
  if (l === 1) return { ask: `${who} invests ${rand(P)} at ${num(r)}% p.a. interest, compounded annually. How much is the investment worth after ${n} years?`, ans: [`A=${cents(P * (1 + r / 100) ** n)}`] };
  if (rnd(0, 1)) { const D = P + 3000, d = pick([10, 15, 20]), y = rnd(2, 4); return { ask: `${who} buys furniture for ${rand(D)} on hire purchase. A deposit of ${d}% is paid and the rest is paid off over ${12 * y} months at ${num(r)}% p.a. simple interest. Find the monthly payment.`, ans: [cents(D * (1 - d / 100) * (1 + y * r / 100) / (12 * y))] }; }
  const A = Math.round(P * (1 + r / 100) ** n);
  return { ask: `An investment of ${rand(P)} grows to ${rand(A)} in ${n} years. Interest is compounded annually. Find the interest rate, correct to one decimal place.`, ans: [`r=${fixed(((A / P) ** (1 / n) - 1) * 100, 1)}%`] };
}
function data(l) {
  if (l === 0) { const v = until(() => Array.from({ length: pick([7, 9]) }, () => rnd(3, 25)), a => new Set(a).size === a.length - 1), s = [...v].sort((a, b) => a - b), mode = s.find((q, i) => q === s[i + 1]); return { ask: `Find the mean, median and mode of: ${list(v)}. Round to two decimal places if necessary.`, ans: [`\\overline{x}=${fixed(sum(v) / v.length).replace(/,00$/, '')}`, words(`Median = ${s[(s.length - 1) / 2]}, mode = ${mode}`)] }; }
  if (l === 1) { const n = pick([7, 11]), v = Array.from({ length: n }, () => rnd(8, 60)), s = [...v].sort((a, b) => a - b), k = (n + 1) / 4; return { ask: `Find the five-number summary and the interquartile range of: ${list(v)}`, ans: [words(`Minimum ${s[0]}, Q₁ = ${s[k - 1]}, median ${s[2 * k - 1]}, Q₃ = ${s[3 * k - 1]}, maximum ${s[n - 1]}`), words(`Interquartile range = ${s[3 * k - 1] - s[k - 1]}`)] }; }
  const n = rnd(5, 7), v = Array.from({ length: n - 1 }, () => rnd(5, 30)), [x, m] = until(() => { const u = rnd(8, 28); return [u * n - sum(v), u]; }, w => w[0] > 0 && w[0] < 60);
  return { ask: `The mean of ${list([...v, 'x'])} is ${m}. Find x.`, ans: [`x=${x}`] };
}
function venn(l) {
  const both = rnd(2, 9), a = rnd(4, 14), b = rnd(4, 14), none = rnd(1, 9), n = a + b + both + none, [like, p, q] = pick([['play', 'soccer', 'netball'], ['take', 'Art', 'Music'], ['like', 'tea', 'coffee'], ['like', 'hip-hop', 'amapiano'], ['play', 'tennis', 'cricket']]);
  const start = `In a group of ${n} learners, ${a + both} ${like} ${p}, ${b + both} ${like} ${q} and `;
  if (l === 0) return { ask: `${start}${both} ${like} both. A learner is chosen at random. Find the probability that the learner does not ${like} either.`, ans: [`P=${frac(none, n)}`] };
  if (l === 1) return { ask: `${start}${none} do not ${like} either. How many ${like} both, and what is the probability that a learner chosen at random ${like}s exactly one of the two?`, ans: [words(`${both} learners ${like} both`), `P=${frac(a + b, n)}`] };
  const [x, y, z] = until(() => [rnd(30, 60), rnd(20, 60), rnd(5, 25)], ([u, v, w]) => w < Math.min(u, v) && u + v - w < 100), d = v => num(v / 100);
  return rnd(0, 1) ? { ask: `P(A) = ${d(x)}, P(B) = ${d(y)} and P(A and B) = ${d(z)}. Find P(A or B).`, ans: [`P(A${OR}B)=${d(x + y - z)}`] } : { ask: `P(A) = ${d(x)}, P(B) = ${d(y)} and P(A or B) = ${d(x + y - z)}. Are A and B mutually exclusive? Give a reason.`, ans: [words(`No, because P(A and B) = ${d(z)}, which is not 0`)] };
}
function solids(l) {
  const r = rnd(2, 12), h = rnd(4, 20), cm = n => up(`${S}cm`) + `^${n}`, end = ', correct to two decimal places.', pi = Math.PI, rh = `radius ${r}${S}cm and height ${h}${S}cm`;
  if (l === 0) return rnd(0, 1) ? { ask: `Find the volume of a cylinder with ${rh}${end}`, ans: [`V=${fixed(pi * r * r * h)}${cm(3)}`] } : { ask: `Find the total surface area of a closed cylinder with ${rh}${end}`, ans: [`A=${fixed(2 * pi * r * (r + h))}${cm(2)}`] };
  if (l === 1) {
    const k = rnd(0, 2), b = 2 * rnd(2, 8);
    if (k === 0) return { ask: `Find the volume of a cone with radius ${r}${S}cm and perpendicular height ${h}${S}cm${end}`, ans: [`V=${fixed(pi * r * r * h / 3)}${cm(3)}`] };
    if (k === 1) return { ask: `Find the volume of a sphere with radius ${r}${S}cm${end}`, ans: [`V=${fixed(4 / 3 * pi * r ** 3)}${cm(3)}`] };
    return { ask: `A pyramid has a square base with sides of ${b}${S}cm and a perpendicular height of ${h}${S}cm. Find its volume${end}`, ans: [`V=${fixed(b * b * h / 3)}${cm(3)}`] };
  }
  if (rnd(0, 1)) return { ask: `A solid is made of a hemisphere on top of a cylinder. Both have radius ${r}${S}cm and the cylinder is ${h}${S}cm high. Find the volume of the solid${end}`, ans: [`V=${fixed(pi * r * r * h + 2 / 3 * pi * r ** 3)}${cm(3)}`] };
  return { ask: `Find the total surface area of a solid cone with radius ${r}${S}cm and perpendicular height ${h}${S}cm${end}`, ans: [`A=${fixed(pi * r * r + pi * r * Math.hypot(r, h))}${cm(2)}`] };
}
function graphs10(l) {
  const a = not0(-3, 3), q = not0(-9, 9);
  if (l === 0) return { ask: 'Write down the turning point and the range of:', eq: [`f(x)=${poly([a, 0, q])}`], ans: [`${point(0, q)}${AND}y${a > 0 ? '≥' : '≤'}${q}`] };
  if (l === 1) { const p = rnd(1, 6); return { ask: 'Find the x-intercepts and the y-intercept of:', eq: [`f(x)=${poly([a, 0, -a * p * p])}`], ans: [`${point(-p, 0)},${GAP}${point(p, 0)}${AND}${point(0, -a * p * p)}`] }; }
  const b = pick([2, 3]), n = rnd(1, 2), x = pick([1, 2, 3]);
  if (rnd(0, 1)) return { ask: `The graph of g(x) = a·${b}ˣ + q has the asymptote y = ${plain(q)} and passes through ${say(n, a * b ** n + q)}. Find a and q.`, ans: [`a=${a}${AND}q=${q}`] };
  return { ask: `The graph of h(x) = a/x + q has the asymptote y = ${plain(q)} and passes through ${say(x, a + q)}. Find a and q.`, ans: [`a=${a * x}${AND}q=${q}`] };
}

// ---------- Grade 11 ----------

function surds(l) {
  if (l === 0) return (n => ({ ask: 'Simplify, leaving your answer in surd form:', eq: [`\\sqrt{${n}}`], ans: [root(n)] }))(rnd(2, 7) ** 2 * pick([2, 3, 5, 6, 7]));
  if (l === 1) { const [p, q, r] = until(() => [rnd(2, 6), rnd(2, 6), rnd(1, 5)], ([u, v, w]) => u !== v && u + v !== w), s = pick([2, 3, 5]); return { ask: 'Simplify without a calculator:', eq: [`\\sqrt{${p * p * s}}+\\sqrt{${q * q * s}}-${lead(r)}\\sqrt{${s}}`], ans: [root(s, p + q - r)] }; }
  const ask = 'Write with a rational denominator:', n = pick([2, 3, 5, 6, 7]);
  if (rnd(0, 1)) { const k = rnd(1, 9), g = gcd(k, n); return { ask, eq: [`\\frac{${k}}{\\sqrt{${n}}}`], ans: [n === g ? root(n, k / g) : `\\frac{${root(n, k / g)}}{${n / g}}`] }; }
  const p = until(() => rnd(2, 5), v => v * v > n), m = rnd(1, 3), s = pick([1, -1]);
  return { ask, eq: [`\\frac{${(p * p - n) * m}}{${p}${s > 0 ? '+' : '-'}\\sqrt{${n}}}`], ans: [terms([[m * p, ''], [-s * m, `\\sqrt{${n}}`]])] };
}
function rational(l) {
  const ask = 'Simplify without a calculator:', [b, n] = pick([[2, 2], [3, 2], [5, 2], [2, 3], [3, 3], [2, 4], [2, 5]]), m = until(() => rnd(1, 4), v => gcd(v, n) === 1 && b ** v <= 81);
  if (l === 0) return { ask, eq: [`${b ** n}^{\\frac{${m}}{${n}}}`], ans: [String(b ** m)] };
  if (l === 1) { const c = until(() => pick([2, 3, 5, 7]), v => v !== b && v ** n < 700); return { ask, eq: [`(\\frac{${b ** n}}{${c ** n}})^{-\\frac{${m}}{${n}}}`], ans: [frac(c ** m, b ** m)] }; }
  const r = rnd(2, 4), k = pick([2, 3]), a = rnd(1, 3), c = rnd(1, 3);
  return { ask: 'Simplify. Assume that x and y are positive:', eq: [`(${k ** r}x^{${a * r}}y^{${c * r}})^{\\frac{1}{${r}}}×x^{${r}}`], ans: [`${k}${pow('x', a + r)}${pow('y', c)}`] };
}
function formula(l) {
  const [a, b, c] = until(() => [l === 0 ? 1 : rnd(2, 5), not0(-9, 9), not0(-9, 9)], v => { const d = disc(...v); return d > 0 && !square(d); }), d = Math.sqrt(disc(a, b, c)), rs = [(-b - d) / 2 / a, (-b + d) / 2 / a].map(v => fixed(v)), k = not0(-4, 4);
  return { ask: 'Solve for x, correct to two decimal places:', eq: [l < 2 ? `${poly([a, b, c])}=0` : `${poly([a, b + k, 0])}=${poly([k, -c])}`], ans: [roots('x', rs)] };
}
function completing(l) {
  const p = not0(-6, 6), n = until(() => rnd(2, 20), v => !square(v)), k = l === 0 ? 1 : rnd(2, 3);
  if (l === 2) { const q = rnd(-9, 9), a = pick([-3, -2, 2, 3]); return { ask: 'Write in the form a(x − p)² + q:', eq: [`f(x)=${poly([a, -2 * a * p, a * p * p + q])}`], ans: [`f(x)=${a}(${poly([1, -p])})^2${signed(q)}`] }; }
  return { ask: 'Solve for x by completing the square. Leave your answer in surd form:', eq: [`${poly([k, -2 * k * p, k * (p * p - n)])}=0`], ans: [`x=${p}±${root(n)}`] };
}
function quadIneq(l) {
  const [r, s] = until(() => [rnd(-7, 6), rnd(-6, 7)], ([p, q]) => p < q && p + q), a = l === 0 ? 1 : l === 1 ? pick([1, 2]) : pick([-2, -1]), g = pick(Object.keys(FLIP));
  const f = [a, -a * (r + s), a * r * s], out = '>≥'.includes(g) === a > 0, strict = '<>'.includes(g), lt = strict ? '<' : '≤', gt = strict ? '>' : '≥';
  return { ask: 'Solve for x:', eq: [l === 0 ? `${br(1, -r)}${br(1, -s)}${g}0` : l === 1 && f[2] ? `${poly([a, f[1], 0])}${g}${-f[2]}` : `${poly(f)}${g}0`], ans: [out ? `x${lt}${r}${OR}x${gt}${s}` : `${r}${lt}x${lt}${s}`] };
}
function surdEquations(l) {
  const ask = 'Solve for x:';
  if (l === 0) { const a = rnd(1, 4), r = rnd(1, 7), x = not0(-6, 9); return { ask, eq: [`\\sqrt{${poly([a, r * r - a * x])}}=${r}`], ans: [`x=${x}`] }; }
  // √(x + b) = x - c. Squaring gives a second value of x, which may be false.
  const [x, c] = until(() => [rnd(-2, 9), rnd(-5, 6)], ([u, v]) => u - v > (l === 1 ? 0 : 1) && v !== 0), b = (x - c) ** 2 - x, other = 2 * c + 1 - x, both = other >= c && other !== x;
  return { ask, eq: [l === 1 ? `\\sqrt{${poly([1, b])}}=${poly([1, -c])}` : `x-\\sqrt{${poly([1, b])}}=${c}`], ans: [both ? roots('x', order([x, 1], [other, 1])) : `x=${x}`, ...(both || other === x ? [] : [words(`x = ${plain(other)} does not work in the original equation`)])] };
}
function lineCurve(l) {
  const ask = 'Solve for x and y:';
  if (l < 2) {
    const [p, q] = until(() => [rnd(-5, 5), rnd(-5, 5)], ([u, v]) => u < v), m = l === 0 ? 1 : not0(-3, 3), c = not0(-5, 5);
    return { ask, eq: [`${terms([[1, 'y'], [-m, 'x']])}=${c}`, `y=${poly([1, m - p - q, c + p * q])}`], ans: [p, q].map(x => `x=${x}${AND}y=${m * x + c}`) };
  }
  const [u, n] = until(() => [rnd(-5, 5), not0(-5, 5)], ([s, t]) => s !== -t - s), k = 2 * u * u + 2 * n * u; // y = x + 2n in x² + xy = k: the roots add to -n
  return { ask, eq: [`y-x=${2 * n}`, `x^2+xy=${k}`], ans: [u, -n - u].sort((s, t) => s - t).map(x => `x=${x}${AND}y=${x + 2 * n}`) };
}
function nature(l) {
  if (l < 2) {
    const want = rnd(0, 3), v = until(() => [l ? rnd(2, 6) : rnd(1, 2), not0(-9, 9), not0(-9, 9)], u => { const d = disc(...u); return want === 0 ? d < 0 : want === 1 ? d === 0 : want === 2 ? d > 0 && square(d) : d > 0 && !square(d); });
    return { ask: 'Without solving the equation, describe the nature of the roots:', eq: [`${poly(v)}=0`], ans: [`Δ=${disc(...v)}`, words(['Non-real', 'Real, rational and equal', 'Real, rational and unequal', 'Real, irrational and unequal'][want])] };
  }
  if (rnd(0, 1)) { const [a, c] = until(() => [rnd(1, 5), rnd(1, 40)], ([u, v]) => square(u * v)); return { ask: 'For which values of k are the roots equal?', eq: [`${terms([[a, 'x^2'], [1, 'kx'], [c, '']])}=0`], ans: [`k=±${2 * Math.sqrt(a * c)}`] }; }
  const b = 2 * not0(-6, 6), a = rnd(1, 3); return { ask: 'For which values of k are the roots real?', eq: [`${terms([[a, 'x^2'], [b, 'x'], [1, 'k']])}=0`], ans: [`k≤${frac(b * b, 4 * a)}`] };
}
function quadPatterns(l) {
  const f = l === 0 ? [rnd(1, 3), rnd(-4, 5), rnd(-6, 8)] : l === 1 ? [not0(-3, 4), rnd(-7, 9), rnd(-9, 9)] : [rnd(1, 3), rnd(-3, 9), rnd(-9, 9)], seq = list([1, 2, 3, 4].map(n => at(f, n))), n = rnd(12, 40);
  if (l < 2) return { ask: `Find the general term of the quadratic pattern ${seq}; …`, ans: [`T_n=${poly(f, 'n')}`] };
  return { ask: `Which term of the quadratic pattern ${seq}; … is equal to ${thousands(at(f, n))}?`, ans: [`n=${n}`] };
}
function parabola(l) {
  const a = not0(-3, 3), p = not0(-5, 5), q = not0(-9, 9), f = [a, -2 * a * p, a * p * p + q];
  if (l === 0) return { ask: 'Write down the turning point and the axis of symmetry of:', eq: [`f(x)=${lead(a)}(${poly([1, -p])})^2${signed(q)}`], ans: [`${point(p, q)}${AND}x=${p}`] };
  if (l === 1) return { ask: 'Find the turning point of:', eq: [`f(x)=${poly(f)}`], ans: [point(p, q)] };
  const x = p + not0(-3, 3); return { ask: `A parabola has its turning point at ${say(p, q)} and passes through ${say(x, at(f, x))}. Find its equation in the form y = ax² + bx + c.`, ans: [`y=${poly(f)}`] };
}
function hyperbola(l) {
  const [p, q, k] = until(() => [not0(-5, 5), not0(-5, 5), not0(-12, 12)], v => l !== 1 || (v[2] % v[0] === 0 && v[2] % v[1] === 0)), eq = `f(x)=${k < 0 ? '-' : ''}\\frac{${Math.abs(k)}}{${poly([1, -p])}}${signed(q)}`;
  if (l === 0) return { ask: 'Write down the equations of the asymptotes of:', eq: [eq], ans: [`x=${p}${AND}y=${q}`] };
  if (l === 1) return { ask: 'Find the x-intercept and the y-intercept of:', eq: [eq], ans: [`${point(p - k / q, 0)}${AND}${point(0, q - k / p)}`] };
  return { ask: 'Find the equations of the two axes of symmetry of:', eq: [eq], ans: [`y=${poly([1, q - p])}${AND}y=${poly([-1, q + p])}`] };
}
const PER = [['monthly', 12], ['quarterly', 4], ['half-yearly', 2]];
function decay(l) {
  const P = rnd(12, 80) * 5000, n = rnd(3, 7), r = rnd(8, 18), [w, m] = pick(PER), i = rate(6, 14), grow = y => (1 + i / 100 / m) ** (m * y);
  if (l === 0) return { ask: `A ${pick(['car', 'machine', 'tractor', 'delivery van'])} bought for ${rand(P)} loses value at ${r}% p.a. on the reducing balance. What is it worth after ${n} years?`, ans: [`A=${cents(P * (1 - r / 100) ** n)}`] };
  if (l === 1) return { ask: `Convert a nominal rate of ${num(i)}% p.a., compounded ${w}, to an effective annual rate, correct to two decimal places.`, ans: [`i_{${up('eff')}}=${fixed((grow(1) - 1) * 100)}%`] };
  const D = P / 5, a = rnd(2, 4), b = rnd(2, 4), X = rnd(4, 20) * 500;
  return { ask: `${pick(NAMES)} invests ${rand(D)} at ${num(i)}% p.a., compounded ${w}. After ${a} years another ${rand(X)} is added. How much is in the account ${b} years after that?`, ans: [`A=${cents((D * grow(a) + X) * grow(b))}`] };
}
function lines(l) {
  const [a, b, c, d] = until(() => [1, 1, 1, 1].map(() => rnd(-7, 7)), ([p, q, r, s]) => p !== r && q !== s && (l || (s - q) % (r - p) === 0));
  const eqn = (n, D, x, y) => `y=${terms([[[n, D], 'x'], [[y * D - n * x, D], '']])}`;
  if (l === 0) return { ask: `Find the equation of the line through ${say(a, b)} and ${say(c, d)}.`, ans: [eqn((d - b) / (c - a), 1, a, b)] };
  if (l === 1) { const v = Math.atan((d - b) / (c - a)) / RAD; return { ask: `Find the angle of inclination of the line through ${say(a, b)} and ${say(c, d)}, correct to two decimal places.`, ans: [`θ=${fixed(v < 0 ? v + 180 : v)}°`] }; }
  const n = not0(-4, 4), D = rnd(1, 4), par = rnd(0, 1);
  return { ask: `Find the equation of the line through ${say(a, b)} that is ${par ? 'parallel' : 'perpendicular'} to:`, eq: [`y=${terms([[[n, D], 'x'], [rnd(-6, 6), '']])}`], ans: [par ? eqn(n, D, a, b) : eqn(-D * Math.sign(n), Math.abs(n), a, b)] };
}
// [how it is written, which ratio of x it becomes, sign]
const REDUCE = [
  ['sin(180°-x)', 's', 1], ['sin(180°+x)', 's', -1], ['sin(360°-x)', 's', -1], ['sin(-x)', 's', -1], ['cos(90°-x)', 's', 1], ['cos(90°+x)', 's', -1],
  ['cos(180°-x)', 'c', -1], ['cos(180°+x)', 'c', -1], ['cos(360°-x)', 'c', 1], ['cos(-x)', 'c', 1], ['sin(90°-x)', 'c', 1], ['sin(90°+x)', 'c', 1],
  ['tan(180°-x)', 't', -1], ['tan(180°+x)', 't', 1], ['tan(360°-x)', 't', -1],
];
/** sinˢx · cosᶜx as simply as possible. */
function ratio(s, c, sign) {
  let t = 0; if (s > 0 && c < 0) { t = Math.min(s, -c); s -= t; c += t; }
  const w = (f, n) => (n > 0 ? `${f}${n > 1 ? `^${n}` : ''} x` : ''), top = w('sin', s) + w('cos', c) + w('tan', t), below = w('sin', -s) + w('cos', -c);
  return `${sign < 0 ? '-' : ''}${below ? `\\frac{${top || 1}}{${below}}` : top || 1}`;
}
function reduction(l) {
  const n = [1, 3, 4][l], cut = [1, 2, 2][l];
  const count = v => { let s = 0, c = 0, k = 1; v.forEach(([, r, g], i) => { const e = i >= cut ? -1 : 1; k *= g; if (r !== 'c') s += e; if (r === 'c') c += e; if (r === 't') c -= e; }); return { s, c, k }; };
  const fs = until(() => shuffled(REDUCE).slice(0, n), v => { if (!l) return true; const { s, c } = count(v); return s >= 0 && c >= -1 && s + Math.abs(c) <= 2; }), { s, c, k } = count(fs), w = v => v.map(f => f[0]).join('\\cdot ');
  return { ask: l ? 'Simplify fully:' : 'Write as a ratio of x:', eq: [l ? `\\frac{${w(fs.slice(0, cut))}}{${w(fs.slice(cut))}}` : w(fs)], ans: [ratio(s, c, k)] };
}
const HALF = '\\frac{1}{2}', R2 = '\\frac{\\sqrt{2}}{2}', R3 = '\\frac{\\sqrt{3}}{2}';
const BACK = { sin: [[HALF, 30], [R2, 45], [R3, 60]], cos: [[HALF, 60], [R2, 45], [R3, 30]], tan: [['1', 45], ['\\sqrt{3}', 60], ['\\frac{\\sqrt{3}}{3}', 30]] };
const IN = `,${GAP}k∈${up('ℤ')}`;
/** Every solution of f(mx) = ±(value of angle a), one equation for each family. */
function general(f, a, neg, m = 1, show = num) {
  const from = f === 'sin' ? (neg ? [180 + a, 360 - a] : [a, 180 - a]) : f === 'cos' ? (neg ? [180 - a, 180 + a] : [a, 360 - a]) : [neg ? 180 - a : a], per = (f === 'tan' ? 180 : 360) / m;
  return from.map((v, i) => `x=${show(v / m)}°+k\\cdot ${num(per)}°${i === from.length - 1 ? IN : OR}`);
}
function generalSolution(l) {
  const f = pick(['sin', 'cos', 'tan']), ask = 'Find the general solution:', neg = rnd(0, 1);
  if (l < 2) { const [v, a] = pick(BACK[f]), m = l === 0 ? 1 : pick([2, 3]); return { ask, eq: [`${f} ${lead(m)}x=${neg ? '-' : ''}${v}`], ans: general(f, a, neg, m) }; }
  if (rnd(0, 1)) { const k = rnd(2, 9), r = rnd(1, f === 'tan' ? 9 : k - 1), g = f === 'tan' ? Math.atan(r / k) : f === 'sin' ? Math.asin(r / k) : Math.acos(r / k); return { ask: 'Find the general solution, correct to two decimal places:', eq: [`${k}${f} x${neg ? '+' : '-'}${r}=0`], ans: general(f, g / RAD, neg, 1, v => fixed(v)) }; }
  const g = pick(['sin', 'cos']), s = pick([1, -1]), half = general(g, g === 'sin' ? 30 : 60, s < 0), one = g === 'sin' ? (s > 0 ? 270 : 90) : (s > 0 ? 180 : 0); // (2f ∓ 1)(f ± 1)
  return { ask, eq: [`2${g}^2 x${s > 0 ? '+' : '-'}${g} x-1=0`], ans: [half[0], half[1].replace(IN, OR), `x=${one ? `${one}°+` : ''}k\\cdot 360°${IN}`] };
}
function triangles(l) {
  const end = ', correct to two decimal places.', cm = `${S}cm`, p = rnd(5, 16), q = rnd(5, 16);
  if (l === 0) { const A = rnd(35, 80), B = rnd(35, 80); return { ask: `In ΔABC, A = ${deg(A)}, B = ${deg(B)} and BC = ${p}${cm}. Find the length of AC${end}`, ans: [`AC=${fixed(p * Math.sin(B * RAD) / Math.sin(A * RAD))}${up(cm)}`] }; }
  if (l === 1) { const A = rnd(35, 140), T = `In ΔABC, AB = ${p}${cm}, AC = ${q}${cm} and A = ${deg(A)}.`; return rnd(0, 1) ? { ask: `${T} Find the length of BC${end}`, ans: [`BC=${fixed(Math.sqrt(p * p + q * q - 2 * p * q * Math.cos(A * RAD)))}${up(cm)}`] } : { ask: `${T} Find the area of ΔABC${end}`, ans: [`${up('Area')}=${fixed(p * q * Math.sin(A * RAD) / 2)}${up(cm)}^2`] }; }
  const [a, b, c] = until(() => [rnd(5, 16), rnd(5, 16), rnd(5, 16)], ([u, v, w]) => u + v > w + 1 && u + w > v + 1 && v + w > u + 1 && new Set([u, v, w]).size === 3), A = Math.acos((b * b + c * c - a * a) / (2 * b * c));
  return { ask: `In ΔABC, AB = ${c}${cm}, AC = ${b}${cm} and BC = ${a}${cm}. Find the size of A and the area of ΔABC${end}`, ans: [`A=${fixed(A / RAD)}°`, `${up('Area')}=${fixed(b * c * Math.sin(A) / 2)}${up(cm)}^2`] };
}
function spread(l) {
  const v = Array.from({ length: [5, 8, 10][l] }, () => rnd(10, 60)), m = sum(v) / v.length, s = Math.sqrt(sum(v.map(x => (x - m) ** 2)) / v.length), stats = `\\overline{x}=${fixed(m)}${AND}σ=${fixed(s)}`;
  if (l < 2) return { ask: `Find the mean and the standard deviation of: ${list(v)}. Round to two decimal places.`, ans: [stats] };
  return { ask: `For the data ${list(v)}, how many values lie within one standard deviation of the mean?`, ans: [stats, words(`${v.filter(x => x > m - s && x < m + s).length} of the ${v.length} values lie between ${fixed(m - s)} and ${fixed(m + s)}`)] };
}
function chance(l) {
  const [a, b] = until(() => [rnd(2, 8), rnd(2, 8)], ([p, q]) => p !== q), u = num((10 * a + 10 * b - a * b) / 100), ind = 'A and B are independent events';
  if (l === 0) return { ask: `${ind} with P(A) = ${num(a / 10)} and P(B) = ${num(b / 10)}. Find P(A and B) and P(A or B).`, ans: [`P(A${AND}B)=${num(a * b / 100)}`, `P(A${OR}B)=${u}`] };
  if (l === 2) return { ask: `${ind}. P(A) = ${num(a / 10)} and P(A or B) = ${u}. Find P(B).`, ans: [`P(B)=${num(b / 10)}`] };
  const r = rnd(3, 8), g = rnd(3, 8), n = r + g, bag = `A bag holds ${r} red and ${g} green sweets. Two sweets are taken, one after the other, without putting the first one back.`;
  return rnd(0, 1) ? { ask: `${bag} Find the probability that both are red.`, ans: [`P=${frac(r * (r - 1), n * (n - 1))}`] } : { ask: `${bag} Find the probability that they have different colours.`, ans: [`P=${frac(2 * r * g, n * (n - 1))}`] };
}

// ---------- Grade 12 ----------

const series = v => v.map((t, i) => (i && t >= 0 ? `+${t}` : t)).join('');
function arithmetic(l) {
  const a = rnd(-10, 20), d = until(() => rnd(-6, 8), v => Math.abs(v) > 1), n = rnd(15, 50), t = k => a + (k - 1) * d, first = series([1, 2, 3].map(t)), S_n = `S_{${n}}=${n / 2 * (2 * a + (n - 1) * d)}`;
  if (l === 0) return { ask: `Find the sum of the first ${n} terms of the arithmetic series:`, eq: [`${first}+…`], ans: [S_n] };
  if (l === 1) return { ask: 'Find the sum of the arithmetic series:', eq: [`${first}+…${t(n) < 0 ? '' : '+'}${t(n)}`], ans: [`n=${n}`, S_n] };
  const D = rnd(2, 6), A = rnd(1, 12), N = rnd(10, 30);
  return { ask: `The first term of an arithmetic series is ${A} and the common difference is ${D}. How many terms add up to ${thousands(N / 2 * (2 * A + (N - 1) * D))}?`, ans: [`n=${N}`] };
}
function geometric(l) {
  const a = rnd(1, 6), r = pick([2, 3, -2]), n = rnd(6, r === 3 ? 8 : 10), v = [a, a * r, a * r * r];
  if (l === 0) return { ask: `Find term ${n} of the geometric sequence ${list(v)}; …`, ans: [`T_{${n}}=${a * r ** (n - 1)}`] };
  if (l === 1) return { ask: `Find the sum of the first ${n} terms of the geometric series:`, eq: [`${series(v)}+…`], ans: [`S_{${n}}=${a * (r ** n - 1) / (r - 1)}`] };
  const [p, q] = pick([[1, 2], [1, 3], [2, 3], [3, 4], [-1, 2], [1, 4], [-1, 3], [2, 5]]), A = q * q * rnd(1, 4), k = rnd(1, 5), b = br(1, -k);
  if (rnd(0, 1)) return { ask: 'Find the sum to infinity of the geometric series:', eq: [`${series([A, A * p / q, A * p * p / q / q])}+…`], ans: [`S_{∞}=${frac(A * q, q - p)}`] };
  return { ask: 'For which values of x does the geometric series converge?', eq: [`${b}+${b}^2+${b}^3+…`], ans: [`${k - 1}<x<${k + 1}${AND}x≠${k}`] };
}
function sigma(l) {
  const ask = 'Calculate:', a = l ? rnd(2, 6) : not0(-4, 6), b = l ? not0(-9, 9) : rnd(-6, 9), m = l ? rnd(2, 5) : 1, n = l ? rnd(20, 40) : rnd(4, 6);
  if (l < 2) { let s = 0; for (let k = m; k <= n; k++) s += a * k + b; return { ask, eq: [`\\sum_{k=${m}}^{${n}}${br(a, b, 'k')}`], ans: [String(s)] }; }
  const r = pick([2, 3]), N = rnd(6, r === 2 ? 10 : 8); return { ask, eq: [`\\sum_{k=1}^{${N}}${a}(${r})^{k-1}`], ans: [String(a * (r ** N - 1) / (r - 1))] };
}
function inverses(l) {
  const ask = 'Find the inverse in the form f⁻¹(x) = …';
  if (l === 0) { const a = pick([-4, -3, -2, 2, 3, 4, 5]), b = not0(-9, 9); return { ask, eq: [`f(x)=${poly([a, b])}`], ans: [`f^{-1}(x)=${terms([[[1, a], 'x'], [[-b, a], '']])}`] }; }
  if (l === 1) { const b = pick(['2', '3', '4', '5', HALF, '\\frac{1}{3}']); return { ask, eq: [`f(x)=${b.length > 1 ? `(${b})` : b}^{x}`], ans: [`f^{-1}(x)=log_{${b}} x`] }; }
  const a = rnd(1, 4), left = rnd(0, 1); return { ask: `${ask}, if the domain of f is x ${left ? '≤' : '≥'} 0:`, eq: [`f(x)=${poly([a, 0, 0])}`], ans: [`f^{-1}(x)=${left ? '-' : ''}\\sqrt{${a === 1 ? 'x' : `\\frac{x}{${a}}`}}`] };
}
function logs(l) {
  const b = pick([2, 3, 5]);
  if (l === 0) { const n = until(() => not0(-3, 5), v => b ** Math.abs(v) < 700); return { ask: 'Calculate without a calculator:', eq: [`log_{${b}} ${n > 0 ? b ** n : `\\frac{1}{${b ** -n}}`}`], ans: [String(n)] }; }
  if (l === 1) { const n = rnd(1, 4), a = rnd(1, 3), c = until(() => not0(-9, 9), v => (b ** n - v) % a === 0); return { ask: 'Solve for x:', eq: [`log_{${b}}(${poly([a, c])})=${n}`], ans: [`x=${(b ** n - c) / a}`] }; }
  const c = rnd(2, 9), P = rnd(20, 400); return { ask: 'Solve for x, correct to two decimal places:', eq: [`${c}^{x}=${P}`], ans: [`x=${fixed(Math.log(P) / Math.log(c))}`] };
}
function annuities(l) {
  const who = pick(NAMES), r = rate(6, 13), i = r / 1200, y = rnd(3, 10), x = rnd(6, 50) * 100, wait = 'at the end of each month', int = `${num(r)}% p.a., compounded monthly`;
  if (l === 0) return { ask: `${who} pays ${rand(x)} into a savings account ${wait}. Interest is ${int}. How much is saved after ${y} years?`, ans: [`F=${cents(x * ((1 + i) ** (12 * y) - 1) / i)}`] };
  const L = rnd(16, 200) * 10000, Y = pick([5, 10, 15, 20]), pay = v => L * i / (1 - (1 + i) ** (-12 * v));
  if (l === 1) return { ask: `${who} takes out a loan of ${rand(L)} at ${int}. It is paid back over ${Y} years in equal payments ${wait}. Find the monthly payment.`, ans: [`x=${cents(pay(Y))}`] };
  const count = v => -Math.log(1 - L * i / v) / Math.log(1 + i), p = until(() => Math.ceil(pay(rnd(4, 15)) / 100) * 100, v => count(v) % 1 > 0.02 && count(v) % 1 < 0.98), N = count(p);
  return { ask: `${who} pays back a loan of ${rand(L)} with ${rand(p)} ${wait}. Interest is ${int}. How many payments are needed to settle the loan?`, ans: [`n=${fixed(N)}`, words(`${Math.ceil(N)} payments, the last one smaller`)] };
}
function remainder(l) {
  const p = not0(-3, 3), factor = `x ${p > 0 ? '−' : '+'} ${Math.abs(p)}`;
  if (l === 0) { const f = [rnd(1, 3), rnd(-5, 5), rnd(-7, 7), not0(-9, 9)]; return { ask: `Find the remainder when f(x) is divided by ${factor}:`, eq: [`f(x)=${poly(f)}`], ans: [`${up('Remainder')}=${at(f, p)}`] }; }
  if (l === 1) { const q = [rnd(1, 2), not0(-5, 5), not0(-6, 6)]; return { ask: `${factor} is a factor of f(x). Write f(x) as a product of a linear and a quadratic factor:`, eq: [`f(x)=${poly(mul(q, [1, -p]))}`], ans: [`f(x)=(${poly([1, -p])})(${poly(q)})`] }; }
  const k = not0(-6, 6), a = rnd(1, 3), c = not0(-7, 7), R = a * p ** 3 + k * p * p + c * p; // f = ax³ + kx² + cx - R
  return { ask: `${factor} is a factor of f(x). Find the value of k:`, eq: [`f(x)=${terms([[a, 'x^3'], [1, 'kx^2'], [c, 'x'], [-R, '']])}`], ans: [`k=${k}`] };
}
function cubics(l) {
  const p = not0(-3, 3);
  if (l === 2) { const [b, c] = until(() => [not0(-6, 6), not0(-7, 7)], ([u, v]) => { const d = disc(1, u, v); return d > 0 && !square(d); }), d = Math.sqrt(disc(1, b, c)), rs = [p, (-b - d) / 2, (-b + d) / 2].sort((u, v) => u - v).map(v => (v === p ? String(p) : fixed(v))); return { ask: 'Solve for x, correct to two decimal places where necessary:', eq: [`${poly(mul([1, -p], [1, b, c]))}=0`], ans: [roots('x', rs)] }; }
  const a = l === 0 ? 1 : 2, [q, r] = until(() => [not0(-6, 6), not0(-7, 7)], v => new Set([p, ...v]).size === 3 && (l === 0 || v[1] % 2));
  return { ask: 'Solve for x:', eq: [`${poly(mul(mul([1, -p], [1, -q]), [a, -r]))}=0`], ans: [roots('x', order([p, 1], [q, 1], [r, a]))] };
}
function firstPrinciples(l) {
  const a = not0(-5, 5), b = not0(-7, 7), c = not0(-9, 9), ask = "Find f'(x) from first principles:";
  if (l === 0) return { ask, eq: [`f(x)=${poly([a, 0, rnd(0, 1) ? c : 0])}`], ans: [`f'(x)=${poly([2 * a, 0])}`] };
  if (l === 1) return { ask, eq: [`f(x)=${poly([a, b, c])}`], ans: [`f'(x)=${poly([2 * a, b])}`] };
  return rnd(0, 1) ? { ask, eq: [`f(x)=${a < 0 ? '-' : ''}\\frac{${Math.abs(a)}}{x}`], ans: [`f'(x)=${a > 0 ? '-' : ''}\\frac{${Math.abs(a)}}{x^2}`] } : { ask, eq: [`f(x)=${poly([a, 0, 0, 0])}`], ans: [`f'(x)=${poly([3 * a, 0, 0])}`] };
}
const DY = '\\frac{dy}{dx}=';
function derivatives(l) {
  if (l === 0) { const f = [rnd(-4, 5), not0(-6, 6), rnd(-9, 9), rnd(-9, 9)]; return { ask: "Find f'(x):", eq: [`f(x)=${poly(f)}`], ans: [`f'(x)=${poly(slope(f))}`] }; }
  const ask = 'Find dy/dx:', a = not0(-6, 6), b = not0(-6, 6), n = rnd(1, 4);
  if (l === 1) return { ask, eq: [`y=${lead(a)}\\sqrt{x}${b > 0 ? '+' : '-'}\\frac{${Math.abs(b)}}{${pow('x', n)}}`], ans: [DY + terms([[[a, 2], 'x^{-\\frac{1}{2}}'], [-b * n, `x^{${-n - 1}}`]])] };
  if (rnd(0, 1)) { const p = rnd(2, 5); return { ask, eq: [`y=(${poly([p, b])})^2`], ans: [DY + poly([2 * p * p, 2 * p * b])] }; }
  const p = rnd(1, 5), c = not0(-9, 9);
  return { ask, eq: [`y=\\frac{${terms([[p, 'x^3'], [b, 'x^2'], [c, '']])}}{x}`], ans: [DY + terms([[2 * p, 'x'], [b, ''], [-c, 'x^{-2}']])] };
}
function tangents(l) {
  const x = not0(-3, 3), q = [not0(-3, 3), rnd(-6, 6), rnd(-9, 9)], f = l === 1 ? [pick([1, -1, 2]), ...q] : q, m = at(slope(f), x);
  if (l < 2) return { ask: `Find the equation of the tangent to the curve at x = ${plain(x)}:`, eq: [`f(x)=${poly(f)}`], ans: [`y=${poly([m, at(f, x) - m * x])}`] };
  return { ask: `At which point on the curve is the gradient of the tangent equal to ${plain(m)}?`, eq: [`f(x)=${poly(f)}`], ans: [point(x, at(f, x))] };
}
function turning(l) {
  if (l === 2) { // fence against a river, or an open box
    if (rnd(0, 1)) { const F = 4 * rnd(10, 60); return { ask: `A farmer has ${F}${S}m of fencing for a rectangular camp. One side is along a river and needs no fence. Find the largest area that can be enclosed.`, ans: [`A=${F * F / 8}${up(`${S}m`)}^2`] }; }
    const s = 6 * rnd(2, 10); return { ask: `Equal squares are cut from the corners of a square sheet of cardboard with sides of ${s}${S}cm, and the sides are folded up to make an open box. What size of square gives the largest volume, and what is that volume?`, ans: [`x=${s / 6}${up(`${S}cm`)}`, `V=${2 * s ** 3 / 27}${up(`${S}cm`)}^3`] };
  }
  const [p, q] = until(() => [rnd(-4, 4), rnd(-4, 4)], ([u, v]) => u < v && (u + v) % 2 === 0), a = l === 0 ? 1 : pick([-1, 1, 2, -2]), f = [a, -3 * a * (p + q) / 2, 3 * a * p * q, l === 0 ? 0 : rnd(-9, 9)], [one, two] = a > 0 ? ['maximum', 'minimum'] : ['minimum', 'maximum'];
  return { ask: 'Find the turning points and say which is a local maximum and which is a local minimum:', eq: [`f(x)=${poly(f)}`], ans: [words(`Local ${one} at ${say(p, at(f, p))}, local ${two} at ${say(q, at(f, q))}`)] };
}
function compound(l) {
  const ask = 'Find the exact value without a calculator:';
  if (l === 0) {
    const [t, b, g] = until(() => [pick([30, 45, 60]), rnd(11, 80), rnd(0, 3)], ([u, v, w]) => v % 15 && (w % 2 || u > v)), A = g % 2 ? t + b : t - b;
    const w = ['sin A cos B+cos A sin B', 'sin A cos B-cos A sin B', 'cos A cos B-sin A sin B', 'cos A cos B+sin A sin B'][g];
    return { ask, eq: [w.replace(/A/g, `${A}°`).replace(/B/g, `${b}°`)], ans: [xWrite(trig(g < 2 ? 'sin' : 'cos', t))] };
  }
  if (l === 1) { const [w, top] = pick([['sin 75°', '\\sqrt{6}+\\sqrt{2}'], ['sin 15°', '\\sqrt{6}-\\sqrt{2}'], ['cos 75°', '\\sqrt{6}-\\sqrt{2}'], ['cos 15°', '\\sqrt{6}+\\sqrt{2}'], ['sin 105°', '\\sqrt{6}+\\sqrt{2}'], ['cos 105°', '\\sqrt{2}-\\sqrt{6}']]); return { ask, eq: [w], ans: [`\\frac{${top}}{4}`] }; }
  const [p, q, h] = pick(TRIPLES), [o, a] = pick([[p, q], [q, p]]), blunt = rnd(0, 1), start = `If sin A = ${o}/${h} and A is ${blunt ? 'obtuse' : 'acute'}`;
  return rnd(0, 1) ? { ask: `${start}, find sin 2A without a calculator.`, ans: [`sin 2A=${frac(2 * o * (blunt ? -a : a), h * h)}`] } : { ask: `${start}, find cos 2A without a calculator.`, ans: [`cos 2A=${frac(h * h - 2 * o * o, h * h)}`] };
}
function circles(l) {
  const a = not0(-6, 6), b = not0(-6, 6), r = rnd(2, 9), lhs = `(${poly([1, -a])})^2+(${poly([1, -b], 'y')})^2`, ans = [`${point(a, b)}${AND}r=${r}`];
  if (l === 0) return { ask: 'Write down the centre and the radius of the circle:', eq: [`${lhs}=${r * r}`], ans };
  if (l === 1) return { ask: 'Find the centre and the radius of the circle:', eq: [`${terms([[1, 'x^2'], [1, 'y^2'], [-2 * a, 'x'], [-2 * b, 'y'], [a * a + b * b - r * r, '']])}=0`], ans };
  const [p, q, h] = pick(TRIPLES.slice(0, 3)), u = p * pick([1, -1]), v = q * pick([1, -1]), x = a + u, y = b + v;
  return { ask: `Find the equation of the tangent to the circle at the point ${say(x, y)}:`, eq: [`${lhs}=${h * h}`], ans: [`y=${terms([[[-u, v], 'x'], [[y * v + u * x, v], '']])}`] };
}
function counting(l) {
  const word = pick(['MATHS', 'GRAPH', 'NUMBER', 'SQUARE', 'FACTOR', 'TRIANGLE', 'DOUBLE', 'CUBES', 'ANGLE', 'PRISM']), n = word.length, vowels = [...word].filter(c => 'AEIOU'.includes(c)).length, k = rnd(3, 5);
  if (l === 0) return rnd(0, 1) ? { ask: `In how many ways can the letters of the word ${word} be arranged, if each letter is used once?`, ans: [`${n}!=${fact(n)}`] } : { ask: `How many ${k}-digit codes can be made from the digits 1 to 9 if digits may not repeat?`, ans: [String(fact(9) / fact(9 - k))] };
  if (l === 1) return { ask: `The letters of the word ${word} are arranged, each used once. How many arrangements start with a vowel?`, ans: [`${vowels}×${n - 1}!=${vowels * fact(n - 1)}`] };
  const m = rnd(5, 9), [p, q] = shuffled(NAMES); return { ask: `${m} learners, including ${p} and ${q}, sit in a row in random order. Find the probability that ${p} and ${q} sit next to each other.`, ans: [`P=\\frac{2×${m - 1}!}{${m}!}=${frac(2, m)}`] };
}
function regression(l) {
  const x = until(() => Array.from({ length: 6 }, () => rnd(1, 15)), v => new Set(v).size === 6).sort((p, q) => p - q), k = pick([-3, -2, 2, 3, 4]), c = k < 0 ? rnd(50, 70) : rnd(5, 30), y = x.map(v => k * v + c + rnd(-4, 4));
  const mx = sum(x) / 6, my = sum(y) / 6, sxy = sum(x.map((v, i) => (v - mx) * (y[i] - my))), sxx = sum(x.map(v => (v - mx) ** 2)), syy = sum(y.map(v => (v - my) ** 2)), b = sxy / sxx, a = my - b * mx, r = sxy / Math.sqrt(sxx * syy);
  const rows = `\nx: ${list(x)}\ny: ${list(y)}`, line = `\\hat{y}=${fixed(a)}${b < 0 ? '-' : '+'}${fixed(Math.abs(b))}x`;
  if (l === 0) return { ask: `Find the equation of the least squares regression line, correct to two decimal places.${rows}`, ans: [line] };
  if (l === 1) return { ask: `Find the correlation coefficient, correct to two decimal places, and describe the correlation.${rows}`, ans: [`r=${fixed(r)}`, words(`${Math.abs(r) > 0.9 ? 'Very strong' : Math.abs(r) > 0.7 ? 'Strong' : 'Moderate'} ${r > 0 ? 'positive' : 'negative'} correlation`)] };
  const v = until(() => rnd(2, 14), w => !x.includes(w)); return { ask: `Use the least squares regression line to predict y when x = ${v}, correct to two decimal places.${rows}`, ans: [line, `\\hat{y}=${fixed(a + b * v)}`] };
}

export const FET = {
  10: [
    ['Algebra', [['products', 'Products', products], ['factorise', 'Factorising', factorise], ['exponents', 'Exponents', exponents], ['expEquations', 'Exponential equations', expEquations], ['linear', 'Linear equations', linear], ['inequalities', 'Linear inequalities', inequalities], ['quadratics', 'Quadratic equations', quadratics], ['simultaneous', 'Simultaneous equations', simultaneous]]],
    ['Patterns, functions and finance', [['patterns', 'Linear patterns', patterns], ['graphs10', 'Features of graphs', graphs10], ['interest', 'Simple and compound interest', interest]]],
    ['Trigonometry and geometry', [['specialAngles', 'Special angles', specialAngles], ['rightTriangles', 'Right-angled triangles', rightTriangles], ['points', 'Distance, gradient, midpoint', points], ['solids', 'Volume and surface area', solids]]],
    ['Data and probability', [['data', 'Averages and quartiles', data], ['venn', 'Venn diagrams', venn]]],
  ],
  11: [
    ['Algebra', [['rational', 'Rational exponents', rational], ['surds', 'Surds', surds], ['formula', 'Quadratic formula', formula], ['completing', 'Completing the square', completing], ['quadIneq', 'Quadratic inequalities', quadIneq], ['surdEquations', 'Equations with surds', surdEquations], ['lineCurve', 'Line and curve together', lineCurve], ['nature', 'Nature of roots', nature]]],
    ['Patterns, functions and finance', [['quadPatterns', 'Quadratic patterns', quadPatterns], ['parabola', 'Parabola', parabola], ['hyperbola', 'Hyperbola', hyperbola], ['decay', 'Decay and effective rates', decay]]],
    ['Trigonometry and geometry', [['reduction', 'Reduction formulas', reduction], ['generalSolution', 'General solution', generalSolution], ['triangles', 'Sine, cosine and area rules', triangles], ['lines', 'Straight lines and inclination', lines]]],
    ['Data and probability', [['spread', 'Standard deviation', spread], ['chance', 'Independent and dependent events', chance]]],
  ],
  12: [
    ['Sequences, functions and finance', [['arithmetic', 'Arithmetic series', arithmetic], ['geometric', 'Geometric series', geometric], ['sigma', 'Sigma notation', sigma], ['inverses', 'Inverse functions', inverses], ['logs', 'Logarithms', logs], ['annuities', 'Annuities and loans', annuities]]],
    ['Polynomials and calculus', [['remainder', 'Remainder and factor theorem', remainder], ['cubics', 'Cubic equations', cubics], ['firstPrinciples', 'First principles', firstPrinciples], ['derivatives', 'Rules for derivatives', derivatives], ['tangents', 'Tangents to curves', tangents], ['turning', 'Turning points and optimisation', turning]]],
    ['Trigonometry and geometry', [['compound', 'Compound and double angles', compound], ['circles', 'Circles and tangents', circles]]],
    ['Data and probability', [['counting', 'Counting principle', counting], ['regression', 'Regression', regression]]],
  ],
};
