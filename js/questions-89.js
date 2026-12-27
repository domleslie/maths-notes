// Grades 8 and 9. Each maker takes the level, 0, 1 or 2, and gives { ask, eq?, ans }.
import {
  rnd, pick, until, not0, gcd, sum, NAMES, TRIPLES, S, fixed, num, thousands, rand, list, say, up, AND, words, cents, frac, terms, poly, br, pair, pow,
  point, roots, order, root,
} from './questions-kit.js';
import { linear, interest } from './questions-fet.js';

const near = ', correct to two decimal places', cm = n => up(`${S}cm`) + (n ? `^${n}` : '');
const inBr = v => (v < 0 ? `(${v})` : String(v));
const mixed = (n, d) => { const w = Math.floor(n / d); return n > d && n % d ? `${w}${frac(n % d, d)}` : frac(n, d); };

// ---------- Grade 8 ----------

function integers(l) {
  const ask = 'Calculate without a calculator:', [a, b, c] = [not0(-12, 12), not0(-12, 12), not0(-9, 9)];
  if (l === 0) { const p = rnd(0, 2); return { ask, eq: [p === 0 ? `${a}+${inBr(b)}` : p === 1 ? `${a}-${inBr(b)}` : `${a}×${inBr(b)}`], ans: [String(p === 0 ? a + b : p === 1 ? a - b : a * b)] }; }
  if (l === 1) return { ask, eq: [`${a}-${inBr(b)}×${inBr(c)}`], ans: [String(a - b * c)] };
  const d = not0(-6, 6), q = not0(-6, 6), e = rnd(2, 5);
  return { ask, eq: [`(${-e})^2+${inBr(d * q)}÷${inBr(d)}-${e}(${b}-${inBr(c)})`], ans: [String(e * e + q - e * (b - c))] };
}
function factors(l) {
  const g = rnd(2, 12), [a, b] = until(() => [rnd(2, 9), rnd(2, 9)], v => v[0] < v[1] && gcd(...v) === 1), p = g * a, q = g * b;
  if (l === 0) return { ask: `Find the highest common factor (HCF) of ${p} and ${q}.`, ans: [`${up('HCF')}=${g}`] };
  if (l === 1) return { ask: `Find the lowest common multiple (LCM) of ${p} and ${q}.`, ans: [`${up('LCM')}=${g * a * b}`] };
  const [u, v] = until(() => [rnd(4, 15), rnd(4, 18)], w => w[0] < w[1] && w[1] % w[0]); return { ask: `One bell rings every ${u} minutes and another rings every ${v} minutes. They ring together at 08:00. How many minutes later do they next ring together?`, ans: [`${u * v / gcd(u, v)}${up(`${S}minutes`)}`] };
}
function fractions(l) {
  const ask = 'Calculate without a calculator:', f = () => until(() => [rnd(1, 9), rnd(2, 10)], v => v[0] < v[1] && gcd(...v) === 1), [a, b] = f(), [c, d] = until(f, v => v[1] !== b || l === 1);
  if (l === 0) { const s = a * d > c * b ? pick([1, -1]) : 1; return { ask, eq: [`${frac(a, b)}${s > 0 ? '+' : '-'}${frac(c, d)}`], ans: [mixed(a * d + s * c * b, b * d)] }; }
  if (l === 1) return rnd(0, 1) ? { ask, eq: [`${frac(a, b)}×${frac(c, d)}`], ans: [frac(a * c, b * d)] } : { ask, eq: [`${frac(a, b)}÷${frac(c, d)}`], ans: [mixed(a * d, b * c)] };
  const m = rnd(1, 4), n = rnd(1, 3), A = m * b + a, C = n * d + c;
  return rnd(0, 1) ? { ask, eq: [`${m}${frac(a, b)}+${n}${frac(c, d)}`], ans: [mixed(A * d + C * b, b * d)] } : { ask, eq: [`${m}${frac(a, b)}×${n}${frac(c, d)}`], ans: [mixed(A * C, b * d)] };
}
function percentages(l) {
  const P = rnd(4, 90) * 20, p = pick([5, 10, 15, 20, 25, 30, 35, 40]);
  if (l === 0) return { ask: `Calculate ${p}% of ${rand(P)}.`, ans: [cents(P * p / 100)] };
  if (l === 1) return rnd(0, 1) ? { ask: `A jacket costs ${rand(P)}. It is sold at a discount of ${p}%. Find the sale price.`, ans: [cents(P * (100 - p) / 100)] } : { ask: `A phone costs ${rand(P)} before 15% VAT is added. Find the price with VAT.`, ans: [cents(P * 1.15)] };
  if (rnd(0, 1)) return { ask: `A bicycle costs ${rand(P * 115 / 100)}, which includes 15% VAT. Find the price without VAT.`, ans: [cents(P)] };
  const up1 = rnd(0, 1); return { ask: `The price of a ticket ${up1 ? 'increases' : 'decreases'} from ${rand(P)} to ${rand(P * (100 + (up1 ? p : -p)) / 100)}. Find the percentage ${up1 ? 'increase' : 'decrease'}.`, ans: [`${p}%`] };
}
function ratios(l) {
  const [a, b] = until(() => [rnd(1, 7), rnd(2, 9)], v => v[0] !== v[1] && gcd(...v) === 1), k = rnd(3, 12), [p, q] = until(() => [pick(NAMES), pick(NAMES)], v => v[0] !== v[1]);
  if (l === 0) return { ask: `Write the ratio ${a * k} : ${b * k} in its simplest form.`, ans: [words(`${a} : ${b}`)] };
  if (l === 1) { const T = (a + b) * k * 10; return { ask: `${p} and ${q} share ${rand(T)} in the ratio ${a} : ${b}. How much does each one get?`, ans: [words(`${p} gets ${rand(a * k * 10)} and ${q} gets ${rand(b * k * 10)}`)] }; }
  if (rnd(0, 1)) { const v = rnd(12, 24) * 5, h = rnd(2, 6), t = until(() => rnd(2, 9), w => w !== h); return { ask: `A car travels ${v * h}${S}km in ${h} hours. How far does it travel in ${t} hours at the same speed?`, ans: [`${v * t}${up(`${S}km`)}`] }; }
  const [w, d, x] = until(() => [rnd(3, 12), rnd(4, 15), rnd(2, 15)], ([u, v, y]) => y !== u && u * v % y === 0); return { ask: `${w} workers take ${d} days to paint a school. How long would ${x} workers take at the same rate?`, ans: [`${w * d / x}${up(`${S}${w * d === x ? 'day' : 'days'}`)}`] };
}
function powers(l) {
  const a = rnd(2, 7), b = rnd(2, 7), c = rnd(2, 4), ask = 'Simplify:';
  if (l === 0) return rnd(0, 1) ? { ask, eq: [`x^{${a}}×x^{${b}}`], ans: [pow('x', a + b)] } : { ask, eq: [`x^{${a + b}}÷x^{${a}}`], ans: [pow('x', b)] };
  if (l === 1) { const k = rnd(2, 3); return { ask, eq: [`(${k}x^{${a}}y)^{${c}}`], ans: [`${k ** c}x^{${a * c}}y^{${c}}`] }; }
  const k = rnd(2, 5), m = rnd(2, 5); return { ask, eq: [`\\frac{${k}x^{${a}}y^{${b}}×${m}x^{${c}}y^{2}}{${k}x^{${c}}y^{${b}}}+(xy)^0`], ans: [`${m}x^{${a}}y^{2}+1`] };
}
function scientific(l) {
  const m = rnd(11, 99) / 10, n = rnd(3, 8), E = (v, p) => `${num(v)}×10^{${p}}`;
  if (l === 0) { const big = Math.round(m * 10 ** n); return rnd(0, 1) ? { ask: `Write ${thousands(big)} in scientific notation.`, ans: [E(m, n)] } : { ask: 'Write as an ordinary number:', eq: [E(m, n)], ans: [up(thousands(big))] }; }
  if (l === 1) { const k = rnd(2, 5); return { ask: `Write ${(m / 10 ** k).toFixed(k + 1).replace(/0+$/, '').replace('.', ',')} in scientific notation.`, ans: [E(m, -k)] }; }
  const [a, b] = until(() => [rnd(2, 9), rnd(2, 9)], v => v[0] * v[1] >= 10), q = rnd(-6, 6); return { ask: 'Calculate and give the answer in scientific notation:', eq: [`(${E(a, n)})×(${E(b, q)})`], ans: [E(a * b / 10, n + q + 1)] };
}
function likeTerms(l) {
  const ask = 'Simplify:', [a, b, c, d] = [not0(-9, 9), not0(-9, 9), not0(-9, 9), not0(-9, 9)];
  if (l === 0) return { ask, eq: [terms([[Math.abs(a), 'x'], [b, 'y'], [c, 'x'], [d, 'y']])], ans: [terms([[Math.abs(a) + c, 'x'], [b + d, 'y']])] };
  if (l === 1) { const k = rnd(2, 6), m = rnd(2, 6); return { ask: 'Expand and simplify:', eq: [`${k}(${poly([Math.abs(a), b])})-${m}(${poly([1, c])})`], ans: [poly([k * Math.abs(a) - m, k * b - m * c])] }; }
  const p = rnd(2, 5); return { ask: 'Expand and simplify:', eq: [`${p}x(${poly([1, b])})-(${poly([1, c, d])})`], ans: [poly([p - 1, p * b - c, -d])] };
}
function equations8(l) {
  if (l < 2) return linear(l);
  const x = rnd(3, 20), k = rnd(2, 5), m = rnd(2, 12);
  if (rnd(0, 1)) return { ask: `${k} times a number, increased by ${m}, is ${k * x + m}. Find the number.`, ans: [`x=${x}`] };
  return { ask: `A rectangle is ${m}${S}cm longer than it is wide. Its perimeter is ${2 * (2 * x + m)}${S}cm. Find its width.`, ans: [`${x}${cm()}`] };
}
function patterns8(l) {
  const d = rnd(2, 9), a = rnd(1, 12), t = n => a + (n - 1) * d, seq = list([1, 2, 3, 4].map(t)), n = rnd(15, 60);
  if (l === 0) return { ask: `Write down the next two terms and the rule: ${seq}; …`, ans: [words(`${t(5)}; ${t(6)}, add ${d} each time`)] };
  if (l === 1) return { ask: `Find a formula for term n of the pattern ${seq}; …`, ans: [`T_n=${poly([d, a - d], 'n')}`] };
  return { ask: `Matchsticks are used to build a pattern. Figure 1 needs ${t(1)}, figure 2 needs ${t(2)} and figure 3 needs ${t(3)}. How many does figure ${n} need, and which figure needs ${t(n + 7)}?`, ans: [words(`Figure ${n} needs ${t(n)}, and figure ${n + 7} needs ${t(n + 7)}`)] };
}
function angles(l) {
  if (l === 0) { const a = rnd(25, 85), b = rnd(25, 80); return rnd(0, 1) ? { ask: `Two angles of a triangle are ${a}° and ${b}°. Find the third angle.`, ans: [`${180 - a - b}°`] } : { ask: `Two angles on a straight line are x and ${a + b}°. Find x.`, ans: [`x=${180 - a - b}°`] }; }
  const x = rnd(12, 35);
  if (l === 1) { if (rnd(0, 1)) { const [p, q] = until(() => [rnd(2, 4), rnd(1, 3)], v => (v[0] + v[1]) * x < 170), r = 180 - (p + q) * x; return { ask: `The angles of a triangle are ${p}x, ${q === 1 ? '' : q}x and ${r}°. Find x.`, ans: [`x=${x}°`] }; } const e = rnd(95, 150), b = rnd(25, 80); return { ask: `An exterior angle of a triangle is ${e}°. One of the interior opposite angles is ${b}°. Find the other one.`, ans: [`${e - b}°`] }; }
  const [p, q] = until(() => [rnd(2, 5), rnd(2, 6)], v => v[0] !== v[1] && v[0] * x < 170), alt = rnd(0, 1), c = alt ? (p - q) * x : 180 - (p + q) * x;
  return { ask: `Two parallel lines are cut by a transversal. Two ${alt ? pick(['alternate', 'corresponding']) : 'co-interior'} angles are ${p}x and ${q}x ${c < 0 ? '−' : '+'} ${Math.abs(c)}°. Find x.`, ans: [`x=${x}°`] };
}
function pythagoras(l) {
  const k = rnd(1, 3), [a, b, h] = pick(TRIPLES).map(v => v * k), T = 'A right-angled triangle has';
  if (l === 0) return { ask: `${T} shorter sides of ${a}${S}cm and ${b}${S}cm. Find the length of the hypotenuse.`, ans: [`${h}${cm()}`] };
  if (l === 1) { if (rnd(0, 1)) return { ask: `${T} a hypotenuse of ${h}${S}cm and one side of ${a}${S}cm. Find the length of the other side.`, ans: [`${b}${cm()}`] }; const [p, q] = [rnd(2, 9), rnd(2, 9)]; return { ask: `${T} shorter sides of ${p}${S}cm and ${q}${S}cm. Find the length of the hypotenuse. Leave your answer in surd form if necessary.`, ans: [`${root(p * p + q * q)}${cm()}`] }; }
  if (rnd(0, 1)) { const d = pick([0, 1]); return { ask: `A triangle has sides of ${a}${S}cm, ${b}${S}cm and ${h + d}${S}cm. Is it right-angled? Give a reason.`, ans: [words(d ? `No, because ${a}² + ${b}² = ${a * a + b * b} but ${h + d}² = ${(h + d) ** 2}` : `Yes, because ${a}² + ${b}² = ${h}² = ${h * h}`)] }; }
  const L = rnd(4, 9), f = rnd(1, 3); return { ask: `A ladder ${L}${S}m long leans against a wall. Its foot is ${f}${S}m from the wall. How high up the wall does it reach${near}?`, ans: [`${fixed(Math.sqrt(L * L - f * f))}${up(`${S}m`)}`] };
}
function circleArea(l) {
  const r = rnd(2, 15), pi = Math.PI, d = rnd(0, 1), give = d ? `diameter of ${2 * r}${S}cm` : `radius of ${r}${S}cm`;
  if (l === 0) return { ask: `A circle has a ${give}. Find its circumference${near}.`, ans: [`C=${fixed(2 * pi * r)}${cm()}`] };
  if (l === 1) return { ask: `A circle has a ${give}. Find its area${near}.`, ans: [`A=${fixed(pi * r * r)}${cm(2)}`] };
  if (rnd(0, 1)) return { ask: `A circle fits exactly inside a square with sides of ${2 * r}${S}cm. Find the area of the square that is outside the circle${near}.`, ans: [`A=${fixed(4 * r * r - pi * r * r)}${cm(2)}`] };
  const C = rnd(20, 90); return { ask: `The circumference of a circle is ${C}${S}cm. Find its radius${near}.`, ans: [`r=${fixed(C / 2 / pi)}${cm()}`] };
}
function prisms(l) {
  const [a, b, c] = [rnd(2, 12), rnd(2, 12), rnd(3, 15)], box = `A rectangular box is ${a}${S}cm by ${b}${S}cm by ${c}${S}cm.`;
  if (l === 0) return { ask: `${box} Find its volume.`, ans: [`V=${a * b * c}${cm(3)}`] };
  if (l === 1) return { ask: `${box} Find its total surface area.`, ans: [`A=${2 * (a * b + b * c + a * c)}${cm(2)}`] };
  if (rnd(0, 1)) { const s = rnd(2, 9); return { ask: `The volume of a cube is ${s ** 3}${S}cm³. Find its total surface area.`, ans: [`A=${6 * s * s}${cm(2)}`] }; }
  const L = rnd(3, 9) * 10, B = rnd(2, 6) * 10, H = rnd(2, 5) * 10; return { ask: `A fish tank is ${L}${S}cm long, ${B}${S}cm wide and ${H}${S}cm high. How many litres of water does it hold when full?`, ans: [`${num(L * B * H / 1000)}${up(`${S}litres`)}`] };
}
function averages(l) {
  const n = l === 0 ? 5 : 8, v = until(() => Array.from({ length: n }, () => rnd(2, 20)), a => new Set(a).size === n - 1 && (l || sum(a) % n === 0)), s = [...v].sort((a, b) => a - b), mode = s.find((q, i) => q === s[i + 1]), median = n % 2 ? s[(n - 1) / 2] : (s[n / 2] + s[n / 2 - 1]) / 2;
  if (l < 2) return { ask: `Find the mean, median, mode and range of: ${list(v)}`, ans: [words(`Mean ${num(sum(v) / n)}, median ${num(median)}, mode ${mode}, range ${s[n - 1] - s[0]}`)] };
  const k = rnd(4, 6), m = rnd(10, 20), m2 = m + not0(-2, 3); return { ask: `The mean of ${k} numbers is ${m}. When another number is added, the mean becomes ${m2}. Find the number that was added.`, ans: [String(m2 * (k + 1) - m * k)] };
}
function probability8(l) {
  const [r, g, b] = [rnd(2, 8), rnd(2, 8), rnd(2, 8)], n = r + g + b, bag = `A bag holds ${r} red, ${g} green and ${b} blue counters. One is taken at random.`;
  if (l === 0) return { ask: `${bag} Find the probability that it is green.`, ans: [`P=${frac(g, n)}`] };
  if (l === 1) return { ask: `${bag} Find the probability that it is not red.`, ans: [`P=${frac(g + b, n)}`] };
  const t = pick([60, 90, 120, 150, 300]), [w, p] = pick([['an even number', 3], ['a number greater than 4', 2], ['a prime number', 3], ['a number less than 6', 5]]);
  return { ask: `A fair dice is rolled ${t} times. About how many times would you expect ${w}?`, ans: [words(`About ${t * p / 6} times`)] };
}

// ---------- Grade 9 ----------

function exponents9(l) {
  const ask = 'Simplify and write with positive exponents:', [a, b] = until(() => [rnd(1, 7), rnd(2, 9)], v => v[0] !== v[1]), X = n => (n > 0 ? pow('x', n) : `\\frac{1}{${pow('x', -n)}}`);
  if (l === 0) return { ask, eq: [`${pow('x', a)}×x^{${-b}}`], ans: [X(a - b)] };
  if (l === 1) { const k = rnd(2, 4), n = rnd(2, 3); return { ask, eq: [`(${k}x^{${-a}})^{${n}}`], ans: [`\\frac{${k ** n}}{${pow('x', a * n)}}`] }; }
  const k = rnd(2, 5), p = rnd(1, 4), q = rnd(1, 4); return { ask, eq: [`\\frac{${k * k}x^{${-p}}y^{${q}}}{${k}x^{${b}}y^{${-p}}}`], ans: [`\\frac{${k}${pow('y', q + p)}}{${pow('x', p + b)}}`] };
}
function products9(l) {
  const ask = 'Expand and simplify:', a = not0(-9, 9), b = not0(-9, 9);
  if (l === 0) return { ask, eq: [pair(br(1, a), br(1, b))], ans: [poly([1, a + b, a * b])] };
  if (l === 1) { const k = rnd(2, 5); return rnd(0, 1) ? { ask, eq: [`(${poly([k, a])})^2`], ans: [poly([k * k, 2 * k * a, a * a])] } : { ask, eq: [`(${poly([k, -Math.abs(a)])})(${poly([k, Math.abs(a)])})`], ans: [poly([k * k, 0, -a * a])] }; }
  const c = not0(-6, 6), d = not0(-6, 6); return { ask, eq: [`${br(1, a)}${br(1, b)}-(${poly([1, c])})^2+${Math.abs(d)}x`], ans: [poly([a + b - 2 * c + Math.abs(d), a * b - c * c])] };
}
function factorise9(l) {
  const ask = 'Factorise fully:';
  if (l === 0) { const k = rnd(2, 9), [a, b] = until(() => [rnd(1, 7), not0(-9, 9)], v => gcd(...v) === 1); return rnd(0, 1) ? { ask, eq: [poly([k * a, k * b, 0])], ans: [`${k}x(${poly([a, b])})`] } : { ask, eq: [terms([[k * a, 'x'], [k * b, 'y']])], ans: [`${k}(${terms([[a, 'x'], [b, 'y']])})`] }; }
  const a = not0(-9, 9), b = until(() => not0(-9, 9), v => v !== -a), m = rnd(2, 10);
  if (l === 1) return rnd(0, 1) ? { ask, eq: [poly([1, 0, -m * m])], ans: [`(x-${m})(x+${m})`] } : { ask, eq: [poly([1, a + b, a * b])], ans: [pair(br(1, a), br(1, b))] };
  const k = rnd(2, 5); return rnd(0, 1) ? { ask, eq: [poly([k, 0, -k * m * m])], ans: [`${k}(x-${m})(x+${m})`] } : { ask, eq: [poly([k, k * (a + b), k * a * b])], ans: [k + pair(br(1, a), br(1, b))] };
}
function algFractions(l) {
  const ask = 'Simplify:', [m, n] = until(() => [rnd(2, 6), rnd(2, 6)], v => v[0] < v[1]), a = rnd(1, 7), b = rnd(1, 7);
  if (l === 0) { const k = rnd(2, 6), p = rnd(3, 6), q = rnd(1, 2), c = rnd(2, 5); return { ask, eq: [`\\frac{${k * c}x^{${p}}y^{3}}{${c}${pow('x', q)}y}`], ans: [`${k}${pow('x', p - q)}y^{2}`] }; }
  if (l === 1) { const L = m * n / gcd(m, n), A = L / m, B = L / n, g = gcd(gcd(A + B, a * A + b * B), L), top = [(A + B) / g, (a * A + b * B) / g]; return { ask: 'Write as a single fraction:', eq: [`\\frac{${poly([1, a])}}{${m}}+\\frac{${poly([1, b])}}{${n}}`], ans: [L === g ? poly(top) : `\\frac{${poly(top)}}{${L / g}}`] }; }
  const [p, q] = until(() => [not0(-7, 7), not0(-7, 7)], v => v[0] !== v[1] && v[0] !== -v[1]); // (x² - p²) / (x² + (p + q)x + pq)
  return { ask: `${ask.slice(0, -1)}, if the denominator is not 0:`, eq: [`\\frac{${poly([1, 0, -p * p])}}{${poly([1, p + q, p * q])}}`], ans: [`\\frac{${poly([1, -p])}}{${poly([1, q])}}`] };
}
function equations9(l) {
  if (l === 0) return linear(1);
  if (l === 1) return linear(2);
  const [a, b] = until(() => [not0(-9, 9), not0(-9, 9)], v => v[0] !== v[1]); return rnd(0, 1) ? { ask: 'Solve for x:', eq: [`${br(1, -a)}${br(1, -b)}=0`], ans: [roots('x', order([a, 1], [b, 1]))] } : { ask: 'Solve for x:', eq: [`${poly([1, -a - b, a * b])}=0`], ans: [roots('x', order([a, 1], [b, 1]))] };
}
function lines9(l) {
  const m = not0(-5, 5), c = not0(-8, 8), p = until(() => not0(-6, 6), v => v % m === 0 || Math.abs(m) === 1);
  if (l === 0) return { ask: 'Write down the gradient and the y-intercept of the line:', eq: [`y=${poly([m, c])}`], ans: [`m=${m}${AND}c=${c}`] };
  if (l === 1) return { ask: 'Find the x-intercept and the y-intercept of the line:', eq: [`y=${poly([m, -m * p])}`], ans: [`${point(p, 0)}${AND}${point(0, -m * p)}`] };
  const [x, z] = until(() => [rnd(-4, 5), rnd(-4, 5)], v => v[0] !== v[1]); return { ask: `Find the equation of the straight line through ${say(x, m * x + c)} and ${say(z, m * z + c)}.`, ans: [`y=${poly([m, c])}`] };
}
const money9 = l => (l === 2 ? (D => { const d = pick([10, 15, 20]), y = rnd(2, 4), r = rnd(8, 18); return { ask: `A TV costs ${rand(D)}. It is bought on hire purchase with a deposit of ${d}%. The rest is paid over ${y} years at ${r}% p.a. simple interest. Find the monthly payment.`, ans: [cents(D * (1 - d / 100) * (1 + y * r / 100) / (12 * y))] }; })(rnd(6, 40) * 500) : interest(l));
function solids9(l) {
  const r = rnd(2, 10), h = rnd(4, 20), pi = Math.PI;
  if (l === 0) return { ask: `Find the volume of a cylinder with radius ${r}${S}cm and height ${h}${S}cm${near}.`, ans: [`V=${fixed(pi * r * r * h)}${cm(3)}`] };
  const [a, b, c] = pick(TRIPLES.slice(0, 3)), T = `The ends of a triangular prism are right-angled triangles with sides of ${a}${S}cm, ${b}${S}cm and ${c}${S}cm. The prism is ${h}${S}cm long.`;
  if (l === 1) return rnd(0, 1) ? { ask: `${T} Find its volume.`, ans: [`V=${a * b * h / 2}${cm(3)}`] } : { ask: `${T} Find its total surface area.`, ans: [`A=${a * b + (a + b + c) * h}${cm(2)}`] };
  if (rnd(0, 1)) return { ask: `Find the total surface area of a closed cylinder with diameter ${2 * r}${S}cm and height ${h}${S}cm${near}.`, ans: [`A=${fixed(2 * pi * r * (r + h))}${cm(2)}`] };
  const V = rnd(5, 40) * 50; return { ask: `A cylindrical tin with radius ${r}${S}cm holds ${thousands(V)}${S}ml. Find its height${near}.`, ans: [`h=${fixed(V / pi / r / r)}${cm()}`] };
}
function chance9(l) {
  const r = rnd(2, 7), g = rnd(2, 7), n = r + g, bag = `A bag holds ${r} red and ${g} green counters. One is taken, its colour is noted and it is put back. Then a second one is taken.`;
  if (l === 0) { const [w, p] = pick([['two heads', 1], ['exactly one head', 2], ['at least one head', 3]]); return { ask: `Two fair coins are tossed. Find the probability of getting ${w}.`, ans: [`P=${frac(p, 4)}`] }; }
  if (l === 1) { const t = rnd(3, 11); return { ask: `Two fair dice are rolled. Find the probability that the total is ${t}.`, ans: [`P=${frac(6 - Math.abs(7 - t), 36)}`] }; }
  return rnd(0, 1) ? { ask: `${bag} Find the probability that both are red.`, ans: [`P=${frac(r * r, n * n)}`] } : { ask: `${bag} Find the probability that the colours are different.`, ans: [`P=${frac(2 * r * g, n * n)}`] };
}
function transformations(l) {
  const [x, y] = until(() => [not0(-8, 8), not0(-8, 8)], v => v[0] !== v[1]), a = not0(-7, 7), b = not0(-7, 7), P = `P${say(x, y)}`;
  const shift = `${Math.abs(a)} ${Math.abs(a) === 1 ? 'unit' : 'units'} ${a > 0 ? 'right' : 'left'} and ${Math.abs(b)} ${Math.abs(b) === 1 ? 'unit' : 'units'} ${b > 0 ? 'up' : 'down'}`;
  if (l === 0) return { ask: `${P} is moved ${shift}. Find the coordinates of the image.`, ans: [`P'${point(x + a, y + b)}`] };
  const [w, q] = pick([['reflected in the x-axis', [x, -y]], ['reflected in the y-axis', [-x, y]], ['reflected in the line y = x', [y, x]]]);
  if (l === 1) return { ask: `${P} is ${w}. Find the coordinates of the image.`, ans: [`P'${point(...q)}`] };
  return { ask: `${P} is ${w} and then moved ${shift}. Find the coordinates of the image.`, ans: [`P'${point(q[0] + a, q[1] + b)}`] };
}
function similar(l) {
  const [a, b, c] = until(() => [rnd(3, 9), rnd(3, 9), rnd(3, 9)], v => new Set(v).size === 3 && 2 * Math.max(...v) < sum(v)), k = pick([1.5, 2, 2.5, 3]), T = 'ΔABC is similar to ΔDEF.';
  if (l === 0) return { ask: `${T} AB = ${a}${S}cm, BC = ${b}${S}cm and DE = ${num(a * k)}${S}cm. Find EF.`, ans: [`EF=${num(b * k)}${cm()}`] };
  if (l === 1) return { ask: `${T} AB = ${a}${S}cm, BC = ${b}${S}cm, AC = ${c}${S}cm and DE = ${num(a * k)}${S}cm. Find the perimeter of ΔDEF.`, ans: [`${num((a + b + c) * k)}${cm()}`] };
  const [h, s, t] = until(() => [rnd(15, 19) / 10, rnd(8, 30) / 10, rnd(40, 150) / 10], v => v[1] < v[2]); return { ask: `${pick(NAMES)} is ${num(h)}${S}m tall and casts a shadow ${num(s)}${S}m long. At the same time a tree casts a shadow ${num(t)}${S}m long. How tall is the tree${near}?`, ans: [`${fixed(h * t / s)}${up(`${S}m`)}`] };
}

export const LOWER = {
  8: [
    ['Numbers', [['integers', 'Integers', integers], ['factors', 'Factors and multiples', factors], ['fractions', 'Fractions', fractions], ['percentages', 'Percentages and VAT', percentages], ['ratios', 'Ratio and rate', ratios], ['powers', 'Exponents', powers], ['scientific', 'Scientific notation', scientific]]],
    ['Algebra', [['likeTerms', 'Simplifying and expanding', likeTerms], ['equations8', 'Equations', equations8], ['patterns8', 'Patterns', patterns8]]],
    ['Geometry and measurement', [['angles', 'Angles', angles], ['pythagoras', 'Pythagoras', pythagoras], ['circleArea', 'Circles', circleArea], ['prisms', 'Boxes and cubes', prisms]]],
    ['Data and probability', [['averages', 'Mean, median, mode, range', averages], ['probability8', 'Probability', probability8]]],
  ],
  9: [
    ['Algebra', [['exponents9', 'Negative exponents', exponents9], ['products9', 'Products', products9], ['factorise9', 'Factorising', factorise9], ['algFractions', 'Algebraic fractions', algFractions], ['equations9', 'Equations', equations9], ['lines9', 'Straight line graphs', lines9], ['money9', 'Interest and hire purchase', money9]]],
    ['Geometry and measurement', [['solids9', 'Cylinders and prisms', solids9], ['transformations', 'Transformations', transformations], ['similar', 'Similar triangles', similar]]],
    ['Probability', [['chance9', 'Two events', chance9]]],
  ],
};
