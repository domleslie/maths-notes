// IEB Further Studies Mathematics: the core (algebra and calculus) and the Statistics elective.
// Each maker takes the level, 0, 1 or 2, and gives { ask, eq?, ans }. Angles are in radians.
import {
  H,  rnd, pick, until, not0, gcd, sum, fact, choose, S, fixed, num, plain, list, say, up, OR, AND, GAP, words, frac, terms, poly, br, pow, roots, order,
  mul, at, slope, root, nCr,
} from './questions-kit.js';

const lead = a => (a === 1 ? '' : a === -1 ? '-' : a), DX = `${GAP}dx`, DY = '\\frac{dy}{dx}=', C = `+${up('C')}`;
const cx = (a, b) => terms([[a, ''], [b, 'i']]);
const signed = v => (v > 0 ? `+${v}` : v < 0 ? String(v) : '');

// ---------- algebra ----------

function complex(l) {
  const [a, b, c, d] = [not0(-6, 6), not0(-6, 6), not0(-6, 6), not0(-6, 6)];
  if (l === 0) return { ask: 'Write in the form a + bi:', eq: [`(${cx(a, b)})(${cx(c, d)})`], ans: [cx(a * c - b * d, a * d + b * c)] };
  if (l === 1) { const m = c * c + d * d; return { ask: 'Write in the form a + bi:', eq: [`\\frac{${cx(a, b)}}{${cx(c, d)}}`], ans: [terms([[[a * c + b * d, m], ''], [[b * c - a * d, m], 'i']])] }; }
  const p = not0(-5, 5), q = rnd(1, 5), r = not0(-4, 4), f = [1, -2 * p, p * p + q * q], pm = `x=${p}±${lead(q)}i`;
  return rnd(0, 1) ? { ask: 'Solve for x, where x is a complex number:', eq: [`${poly(f)}=0`], ans: [pm] } : { ask: `One root of the equation is x = ${plain(r)}. Find the other roots:`, eq: [`${poly(mul(f, [1, -r]))}=0`], ans: [pm] };
}
function absEquations(l) {
  const ask = 'Solve for x:';
  if (l === 0) { const a = rnd(1, 4), b = not0(-9, 9), c = rnd(1, 12); return { ask, eq: [`|${poly([a, b])}|=${c}`], ans: [roots('x', order([-b - c, a], [c - b, a]))] }; }
  if (l === 1) { const a = rnd(1, 3), b = not0(-6, 6), c = rnd(2, 9), g = pick(['<', '≤', '>', '≥']), [p, q] = order([-b - c, a], [c - b, a]), lt = '<>'.includes(g) ? '<' : '≤', gt = lt === '<' ? '>' : '≥'; return { ask, eq: [`|${poly([a, b])}|${g}${c}`], ans: ['<≤'.includes(g) ? `${p}${lt}x${lt}${q}` : `x${lt}${p}${OR}x${gt}${q}`] }; }
  // |ax + b| = cx + d, where a root may be false
  const [a, b, c, d] = until(() => [rnd(1, 4), not0(-8, 8), not0(-3, 3), rnd(-8, 9)], ([p, q, r, s]) => p !== r && p !== -r && [[s - q, p - r], [-s - q, p + r]].some(([n, m]) => r * n / m + s > 0) && (s - q) * (p + r) !== (-s - q) * (p - r));
  const good = [[d - b, a - c], [-d - b, a + c]].filter(([n, m]) => c * n / m + d >= 0);
  return { ask, eq: [`|${poly([a, b])}|=${poly([c, d])}`], ans: [roots('x', order(...good)), ...(good.length < 2 ? [words('The other value does not work in the original equation')] : [])] };
}
function polyIneq(l) {
  const ask = 'Solve for x:', g = pick(['<', '≤', '>', '≥']), strict = '<>'.includes(g), lt = strict ? '<' : '≤', gt = strict ? '>' : '≥', wantLow = '<≤'.includes(g);
  const [p, q, r] = until(() => [rnd(-6, 3), rnd(-4, 5), rnd(-3, 7)], v => v[0] < v[1] && v[1] < v[2]);
  if (l === 0) { const f = poly(mul(mul([1, -p], [1, -q]), [1, -r])); return { ask, eq: [`${f}${g}0`], ans: [wantLow ? `x${lt}${p}${OR}${q}${lt}x${lt}${r}` : `${p}${lt}x${lt}${q}${OR}x${gt}${r}`] }; }
  if (l === 1) { const flip = rnd(0, 1), [n, m] = flip ? [q, p] : [p, q]; return { ask, eq: [`\\frac{${poly([1, -n])}}{${poly([1, -m])}}${g}0`], ans: [wantLow ? (flip ? `${p}<x${lt}${q}` : `${p}${lt}x<${q}`) : (flip ? `x<${p}${OR}x${gt}${q}` : `x${lt}${p}${OR}x>${q}`)] }; }
  // ((k+1)x - (k+1)z + k(z - m)) / (x - m) - k = (x - z) / (x - m), which is negative between m and z
  const [m, z, k] = until(() => [rnd(-5, 5), rnd(-7, 7), rnd(2, 4)], v => v[0] !== v[1]), lo = Math.min(m, z), hi = Math.max(m, z);
  const inner = v => (v === m ? '<' : lt), outer = v => (v === m ? '>' : gt);
  return { ask, eq: [`\\frac{${poly([k + 1, -z - k * m])}}{${poly([1, -m])}}${g}${k}`], ans: [wantLow ? `${lo}${inner(lo)}x${inner(hi)}${hi}` : `x${inner(lo)}${lo}${OR}x${outer(hi)}${hi}`] };
}
function partial(l) {
  const ask = 'Write in partial fractions:', part = (n, d) => [n, `\\frac{${Math.abs(n)}}{${d}}`], join = ps => ps.map(([n, f], i) => (n < 0 ? '-' : i ? '+' : '') + f).join('');
  const [p, q, r] = until(() => [not0(-5, 5), not0(-5, 5), not0(-5, 5)], v => new Set(v).size === 3), [A, B, D] = [not0(-6, 6), not0(-6, 6), not0(-6, 6)], X = v => poly([1, -v]);
  if (l === 0) return { ask, eq: [`\\frac{${poly([A + B, -A * q - B * p])}}{(${X(p)})(${X(q)})}`], ans: [join([part(A, X(p)), part(B, X(q))])] };
  if (l === 1) { const a = mul([1, -q], [1, -r]), b = mul([1, -p], [1, -r]), c = mul([1, -p], [1, -q]); return { ask, eq: [`\\frac{${poly([0, 1, 2].map(i => A * a[i] + B * b[i] + D * c[i]))}}{(${X(p)})(${X(q)})(${X(r)})}`], ans: [join([part(A, X(p)), part(B, X(q)), part(D, X(r))])] }; }
  if (rnd(0, 1)) { const a = mul([1, -q], [1, -q]), b = mul([1, -p], [1, -q]), c = [0, 1, -p]; return { ask, eq: [`\\frac{${poly([0, 1, 2].map(i => A * a[i] + B * b[i] + D * c[i]))}}{(${X(p)})(${X(q)})^2}`], ans: [join([part(A, X(p)), part(B, X(q)), part(D, `(${X(q)})^2`)])] }; }
  const n = rnd(1, 5), m = rnd(1, 5); return { ask, eq: [`\\frac{${poly([A + m, B - m * p, A * n - B * p])}}{(${X(p)})(x^2+${n})}`], ans: [`${join([part(A, X(p))])}+\\frac{${poly([m, B])}}{x^2+${n}}`] };
}
function expLog(l) {
  const ask = 'Solve for x, correct to two decimal places where necessary:';
  if (l === 0) { const a = rnd(2, 5), b = not0(-4, 4), k = rnd(2, 40); return { ask, eq: [`e^{${poly([a, b])}}=${k}`], ans: [`x=\\frac{ln ${k}${signed(-b)}}{${a}}=${fixed((Math.log(k) - b) / a)}`] }; }
  if (l === 1) { const [x, a] = until(() => [rnd(2, 9), not0(-6, 6)], v => v[0] + v[1] > 0), y = -a - x; return { ask, eq: [`ln x+ln(${poly([1, a])})=ln ${x * (x + a)}`], ans: [`x=${x}`, words(`x = ${plain(y)} does not work, because ln x needs x > 0`)] }; }
  const [a, b] = until(() => [rnd(1, 9), not0(-6, 9)], v => v[0] !== v[1]), one = v => (v === 1 ? 'x=0' : `x=ln ${v}=${fixed(Math.log(v))}`);
  return { ask, eq: [`e^{2x}${terms([[1, ''], [-a - b, 'e^x'], [a * b, '']]).slice(1)}=0`], ans: b > 0 ? [one(Math.min(a, b)) + OR, one(Math.max(a, b))] : [one(a), words(`eˣ = ${plain(b)} has no solution`)] };
}
function induction(l) {
  const ask = 'Prove by mathematical induction for all natural numbers n:', key = up(`Key step:${S}`);
  if (l === 0) { const a = 2 * rnd(1, 4), b = rnd(-3, 5), h = a / 2, sumTo = n => terms([[h, `${n}^2`], [h + b, n]]); return { ask, eq: [`\\sum_{i=1}^{n}${br(a, b, 'i')}=${sumTo('n')}`], ans: [`${key}${sumTo('k')}+${br(a, a + b, 'k')}=${sumTo('(k+1)')}`] }; }
  if (l === 1) return pick([
    { ask, eq: ['\\sum_{i=1}^{n}i^2=\\frac{n(n+1)(2n+1)}{6}'], ans: [`${key}\\frac{k(k+1)(2k+1)}{6}+(k+1)^2=\\frac{(k+1)(k+2)(2k+3)}{6}`] },
    { ask, eq: ['\\sum_{i=1}^{n}i(i+1)=\\frac{n(n+1)(n+2)}{3}'], ans: [`${key}\\frac{k(k+1)(k+2)}{3}+(k+1)(k+2)=\\frac{(k+1)(k+2)(k+3)}{3}`] },
    { ask, eq: ['\\sum_{i=1}^{n}\\frac{1}{i(i+1)}=\\frac{n}{n+1}'], ans: [`${key}\\frac{k}{k+1}+\\frac{1}{(k+1)(k+2)}=\\frac{k+1}{k+2}`] },
    { ask, eq: ['\\sum_{i=1}^{n}i^3=\\frac{n^2(n+1)^2}{4}'], ans: [`${key}\\frac{k^2(k+1)^2}{4}+(k+1)^3=\\frac{(k+1)^2(k+2)^2}{4}`] },
    ...[2, 3, 4, 5].map(r => ({ ask, eq: [`\\sum_{i=1}^{n}${r}^{i-1}=${r === 2 ? '2^n-1' : `\\frac{${r}^n-1}{${r - 1}}`}`], ans: [`${key}${r === 2 ? '2^k-1' : `\\frac{${r}^k-1}{${r - 1}}`}+${r}^k=${r === 2 ? '2^{k+1}-1' : `\\frac{${r}^{k+1}-1}{${r - 1}}`}`] })),
  ]);
  const d = rnd(2, 12), b = d + 1, c = rnd(0, 3), m = c * d - 1; // bⁿ + (cd - 1) is divisible by d
  return { ask: `Prove by mathematical induction that the expression is divisible by ${d} for all natural numbers n:`, eq: [`${b}^n${signed(m)}`], ans: [`${key}${b}^{k+1}${signed(m)}=${b}(${b}^k${signed(m)})${signed(-d * m)}`] };
}

// ---------- calculus ----------

function limits(l) {
  const ask = 'Find the limit:', [p, q] = until(() => [not0(-6, 6), not0(-6, 6)], v => v[0] !== v[1]);
  if (l === 0) return { ask, eq: [`\\lim_{x→${p}}\\frac{${poly(mul([1, -p], [1, -q]))}}{${poly([1, -p])}}`], ans: [String(p - q)] };
  if (l === 1) { const a = not0(-6, 6), b = rnd(1, 6); return { ask, eq: [`\\lim_{x→∞}\\frac{${poly([a, rnd(-6, 6), not0(-9, 9)])}}{${poly([b, rnd(-6, 6), not0(-9, 9)])}}`], ans: [frac(a, b)] }; }
  if (rnd(0, 1)) { const a = rnd(2, 7), b = rnd(2, 7); return { ask, eq: [`\\lim_{x→0}\\frac{sin ${a}x}{${b}x}`], ans: [frac(a, b)] }; }
  const r = rnd(1, 5), a = until(() => not0(-6, 6), v => r * r !== v); return { ask, eq: [`\\lim_{x→${a}}\\frac{\\sqrt{${poly([1, r * r - a])}}-${r}}{${poly([1, -a])}}`], ans: [frac(1, 2 * r)] };
}
function continuity(l) {
  const p = not0(-3, 4), P = plain(p), T = f => f.replace(/\^\{?2\}?/g, '²').replace(/-/g, ' − ').replace(/\+/g, ' + ').replace(/^ − /, '−');
  const a = not0(-3, 3), b = rnd(-6, 6), c = not0(-4, 4);
  if (l === 0) return { ask: `f(x) = ${T(poly([a, 0, b]))} for x < ${P} and f(x) = ${T(terms([[c, 'x'], [1, 'k']]))} for x ≥ ${P}. Find the value of k that makes f continuous at x = ${P}.`, ans: [`k=${a * p * p + b - c * p}`] };
  if (l === 1) return { ask: `f(x) = ${T('kx^2')} for x ≤ ${P} and f(x) = ${T(poly([c, b]))} for x > ${P}. Find the value of k that makes f continuous at x = ${P}.`, ans: [`k=${frac(c * p + b, p * p)}`] };
  const m = 2 * a * p + c, k = a * p * p + c * p + b - m * p; return { ask: `f(x) = ${T(poly([a, c, b]))} for x < ${P} and f(x) = mx + c for x ≥ ${P}. Find m and c so that f is differentiable at x = ${P}.`, ans: [`m=${m}${AND}c=${k}`] };
}
function radians(l) {
  const r = rnd(3, 15), t = until(() => rnd(5, 28), v => v !== 10) / 10, cm = `${S}cm`, sec = `A sector of a circle with radius ${r}${cm} has an angle of ${num(t)} radians at the centre.`, near = ', correct to two decimal places.';
  if (l === 0) { const d = pick([15, 20, 30, 36, 40, 45, 60, 72, 75, 90, 100, 120, 135, 144, 150, 210, 225, 240, 270, 300, 315, 330]), g = gcd(d, 180), w = `\\frac{${d / g === 1 ? '' : d / g}π}{${180 / g}}`; return rnd(0, 1) ? { ask: `Write ${d}° in radians, in terms of π.`, ans: [w] } : { ask: 'Write in degrees:', eq: [w], ans: [`${d}°`] }; }
  if (l === 1) return rnd(0, 1) ? { ask: `${sec} Find the length of the arc${near}`, ans: [`s=${fixed(r * t)}${up(cm)}`] } : { ask: `${sec} Find the area of the sector${near}`, ans: [`A=${fixed(r * r * t / 2)}${up(cm)}^2`] };
  return { ask: `A chord of a circle with radius ${r}${cm} makes an angle of ${num(t)} radians at the centre. Find the area of the smaller segment${near}`, ans: [`A=${fixed(r * r * (t - Math.sin(t)) / 2)}${up(cm)}^2`] };
}
function chain(l) {
  const ask = 'Find dy/dx:', a = rnd(2, 5), b = not0(-6, 6), n = rnd(3, 6);
  if (l === 0) return pick([
    { ask, eq: [`y=(${poly([a, b])})^${n}`], ans: [`${DY}${a * n}(${poly([a, b])})^${n - 1}`] },
    { ask, eq: [`y=sin ${a}x`], ans: [`${DY}${a}cos ${a}x`] }, { ask, eq: [`y=cos ${a}x`], ans: [`${DY}-${a}sin ${a}x`] },
    { ask, eq: [`y=e^{${poly([a, b])}}`], ans: [`${DY}${a}e^{${poly([a, b])}}`] }, { ask, eq: [`y=ln(${poly([a, b])})`], ans: [`${DY}\\frac{${a}}{${poly([a, b])}}`] },
  ]);
  if (l === 1) return pick([
    { ask, eq: [`y=x^${n}e^{${a}x}`], ans: [`${DY}${pow('x', n - 1)}e^{${a}x}(${poly([a, n])})`] },
    { ask, eq: [`y=x^${n}ln x`], ans: [`${DY}${pow('x', n - 1)}(${n}ln x+1)`] },
    { ask, eq: [`y=${lead(b)}x sin ${a}x`], ans: [`${DY}${terms([[b, `sin ${a}x`], [a * b, `x cos ${a}x`]])}`] },
    { ask, eq: [`y=ln(x^2+${n})`], ans: [`${DY}\\frac{2x}{x^2+${n}}`] },
  ]);
  const [p, q] = until(() => [not0(-6, 6), not0(-6, 6)], v => v[1] * a !== v[0]), k = a * q - p; // (ax + p)/(x + q)
  return pick([
    { ask, eq: [`y=\\frac{${poly([a, p])}}{${poly([1, q])}}`], ans: [`${DY}\\frac{${k}}{(${poly([1, q])})^2}`.replace('\\frac{-', '-\\frac{')] },
    { ask, eq: [`y=\\frac{sin x}{x^${n}}`], ans: [`${DY}\\frac{x cos x-${n}sin x}{x^{${n + 1}}}`] },
    { ask, eq: [`y=\\sqrt{x^2+${n}}`], ans: [`${DY}\\frac{x}{\\sqrt{x^2+${n}}}`] },
    { ask, eq: [`y=sin^${n} ${a}x`], ans: [`${DY}${n * a}sin^${n - 1} ${a}x cos ${a}x`] },
  ]);
}
function implicit(l) {
  const a = rnd(1, 4), b = until(() => rnd(1, 5), v => v !== a), k = rnd(5, 40);
  if (l === 0) { const g = gcd(a, b); return { ask: 'Find dy/dx in terms of x and y:', eq: [`${terms([[a, 'x^2'], [b, 'y^2']])}=${k}`], ans: [`${DY}-\\frac{${lead(a / g)}x}{${lead(b / g)}y}`] }; }
  const c = 2 * not0(-2, 2); // x² + cxy + by² = k
  if (l === 1) return { ask: 'Find dy/dx in terms of x and y:', eq: [`${terms([[1, 'x^2'], [c, 'xy'], [b, 'y^2']])}=${k}`], ans: [`${DY}-\\frac{${terms([[1, 'x'], [c / 2, 'y']])}}{${c > 0 ? terms([[c / 2, 'x'], [b, 'y']]) : terms([[b, 'y'], [c / 2, 'x']])}}`] };
  const [x, y] = until(() => [not0(-3, 3), not0(-3, 3)], v => c * v[0] + 2 * b * v[1] !== 0 && v[0] * v[0] + c * v[0] * v[1] + b * v[1] * v[1] !== 0), n = -(2 * x + c * y), d = c * x + 2 * b * y;
  return { ask: `Find the gradient of the curve at the point ${say(x, y)}:`, eq: [`${terms([[1, 'x^2'], [c, 'xy'], [b, 'y^2']])}=${x * x + c * x * y + b * y * y}`], ans: [`${DY}${frac(n, d)}`] };
}
function integrals(l) {
  const ask = 'Find the integral:', a = rnd(2, 5), b = not0(-6, 6), n = rnd(2, 5), I = f => `\\int ${f}${DX}`;
  if (l === 0) { const f = [not0(-4, 4), not0(-6, 6), not0(-9, 9)]; return { ask, eq: [I(`(${poly(f)})`)], ans: [terms([[[f[0], 3], 'x^3'], [[f[1], 2], 'x^2'], [f[2], 'x']]) + C] }; }
  if (l === 1) return pick([
    { ask, eq: [I(`(${poly([a, b])})^${n}`)], ans: [`\\frac{(${poly([a, b])})^${n + 1}}{${a * (n + 1)}}${C}`] },
    { ask, eq: [I(`sin ${a}x`)], ans: [`-\\frac{1}{${a}}cos ${a}x${C}`] }, { ask, eq: [I(`cos ${a}x`)], ans: [`\\frac{1}{${a}}sin ${a}x${C}`] },
    { ask, eq: [I(`e^{${poly([a, b])}}`)], ans: [`\\frac{1}{${a}}e^{${poly([a, b])}}${C}`] }, { ask, eq: [I(`\\frac{${a}}{${poly([a, b])}}`)], ans: [`ln|${poly([a, b])}|${C}`] },
  ]);
  return pick([
    { ask, eq: [I(`x e^{${a}x}`)], ans: [`\\frac{1}{${a}}x e^{${a}x}-\\frac{1}{${a * a}}e^{${a}x}${C}`] },
    { ask, eq: [I(`x cos ${a}x`)], ans: [`\\frac{1}{${a}}x sin ${a}x+\\frac{1}{${a * a}}cos ${a}x${C}`] },
    { ask, eq: [I(`x sin ${a}x`)], ans: [`-\\frac{1}{${a}}x cos ${a}x+\\frac{1}{${a * a}}sin ${a}x${C}`] },
    { ask, eq: [I(`2x(x^2+${a})^${n}`)], ans: [`\\frac{(x^2+${a})^${n + 1}}{${n + 1}}${C}`] },
    { ask, eq: [I(`x^${n}ln x`)], ans: [`\\frac{x^${n + 1}}{${n + 1}}ln x-\\frac{x^${n + 1}}{${(n + 1) ** 2}}${C}`] },
    { ask, eq: [I('sin^2 x')], ans: [`\\frac{1}{2}x-\\frac{1}{4}sin 2x${C}`] }, { ask, eq: [I('cos^2 x')], ans: [`\\frac{1}{2}x+\\frac{1}{4}sin 2x${C}`] },
  ]);
}
function areas(l) {
  if (l === 0) { const f = [rnd(1, 4), not0(-5, 5), rnd(-6, 6)], p = rnd(-2, 1), q = p + rnd(1, 3), F = x => [2 * f[0] * x ** 3 + 3 * f[1] * x * x + 6 * f[2] * x, 6], [u, v] = [F(q), F(p)]; return { ask: 'Calculate the exact value:', eq: [`\\int_{${p}}^{${q}}(${poly(f)})${DX}`], ans: [frac(u[0] - v[0], 6)] }; }
  if (l === 1) { const [p, q] = until(() => [rnd(-4, 3), rnd(-3, 5)], v => v[0] < v[1]), m = not0(-3, 3), c = rnd(-5, 5); return { ask: 'Find the exact area enclosed by the two graphs:', eq: [`y=${poly([1, m - p - q, c + p * q])}`, `y=${poly([m, c])}`], ans: [`A=${frac((q - p) ** 3, 6)}${up(`${S}units`)}^2`] }; }
  const ask = (a, b) => `The area under the curve from x = ${a} to x = ${b} is rotated about the x-axis. Find the exact volume:`, a = rnd(0, 2), b = a + rnd(1, 3), V = (n, d) => `V=${frac(n, d).replace(/^\\frac\{(\d+)\}/, (_, t) => `\\frac{${t === '1' ? '' : t}π}`).replace(/^(\d+)$/, (_, t) => `${t === '1' ? '' : t}π`)}${up(`${S}units`)}^3`;
  if (rnd(0, 1)) { const k = rnd(1, 4), c = rnd(0, 5); return { ask: ask(a, b), eq: [`y=\\sqrt{${poly([k, c])}}`], ans: [V(k * (b * b - a * a) + 2 * c * (b - a), 2)] }; }
  const k = rnd(1, 3); return { ask: ask(a, b), eq: [`y=${poly([k, 0, 0])}`], ans: [V(k * k * (b ** 5 - a ** 5), 5)] };
}
function newton(l) {
  const [b, c] = until(() => [not0(-5, 5), not0(-9, 9)], ([p, q]) => { const f = [1, 0, p, q]; return [1, 2].some(x => at(f, x) * at(f, x + 1) < 0 && Math.abs(at(slope(f), x)) > 2 && at(slope(f), x + 1) > 2); }), f = [1, 0, b, c], x0 = [1, 2].find(x => at(f, x) * at(f, x + 1) < 0 && Math.abs(at(slope(f), x)) > 2) + 1, step = x => x - at(f, x) / at(slope(f), x);
  let r = x0; for (let i = 0; i < 40; i++) r = step(r);
  if (l === 0) return { ask: `Use one step of the Newton-Raphson method, starting at x = ${x0}, to find the next approximation, correct to four decimal places:`, eq: [`${poly(f)}=0`], ans: [`x_1=${fixed(step(x0), 4)}`] };
  if (l === 1) return { ask: `Use two steps of the Newton-Raphson method, starting at x = ${x0}, correct to four decimal places:`, eq: [`${poly(f)}=0`], ans: [`x_1=${fixed(step(x0), 4)}`, `x_2=${fixed(step(step(x0)), 4)}`] };
  return { ask: `The equation has a root between ${x0 - 1} and ${x0}. Use the Newton-Raphson method to find it, correct to five decimal places:`, eq: [`${poly(f)}=0`], ans: [`x=${fixed(r, 5)}`] };
}
function asymptotes(l) {
  const [p, q, r] = until(() => [not0(-5, 5), not0(-5, 5), not0(-6, 6)], v => new Set(v).size === 3), a = rnd(1, 4), ask = 'Find the equations of the asymptotes of:';
  if (l === 0) return { ask, eq: [`f(x)=\\frac{${poly([a, -a * r])}}{${poly([1, -p])}}`], ans: [`x=${p}${AND}y=${a}`] };
  if (l === 1) return { ask, eq: [`f(x)=\\frac{${poly([a, -a * r])}}{${poly(mul([1, -p], [1, -q]))}}`], ans: [`${order([p, 1], [q, 1]).map(v => `x=${v}`).join(`,${GAP}`)}${AND}y=0`] };
  const k = not0(-6, 6), top = mul([a, r], [1, -p]); top[2] += k; return { ask, eq: [`f(x)=\\frac{${poly(top)}}{${poly([1, -p])}}`], ans: [`x=${p}${AND}y=${poly([a, r])}`] };
}

// ---------- statistics ----------

const below = z => 0.5 + Math.sign(z) * H(Math.abs(z)), r2 = v => Math.round((v + Math.sign(v) * 1e-9) * 100) / 100, p4 = v => fixed(v, 4);
const bin = (n, p, r) => choose(n, r) * p ** r * (1 - p) ** (n - r);

function conditional(l) {
  const [a, b, c] = until(() => [rnd(3, 7), rnd(3, 7), rnd(1, 4)], v => v[2] < Math.min(v[0], v[1]) && v[0] + v[1] - v[2] < 10);
  if (l === 0) return { ask: `P(A) = ${num(a / 10)}, P(B) = ${num(b / 10)} and P(A ∩ B) = ${num(c / 10)}. Find P(A | B).`, ans: [`P(A|B)=${frac(c, b)}`] };
  if (l === 1) { const [p, q, r, s] = [rnd(5, 30), rnd(5, 30), rnd(5, 30), rnd(5, 30)]; return { ask: `In a survey, ${p} girls and ${q} boys walk to school. ${r} girls and ${s} boys do not. A learner who walks to school is chosen at random. Find the probability that it is a girl.`, ans: [`P=${frac(p, p + q)}`] }; }
  const d = rnd(2, 12), [t, f] = [rnd(85, 98), rnd(3, 12)], n = d * t, m = d * t + (100 - d) * f; return { ask: `${d}% of people have a disease. A test is positive for ${t}% of people who have it and for ${f}% of people who do not. A person tests positive. Find the probability that they have the disease, correct to four decimal places.`, ans: [`P=${p4(n / m)}`] };
}
function arrangements(l) {
  const word = pick(['STATISTICS', 'PROBABILITY', 'BANANA', 'MISSISSIPPI', 'PARALLEL', 'CALCULUS', 'ALGEBRA', 'COMMITTEE', 'SUCCESS']), count = Object.values([...word].reduce((o, c) => ({ ...o, [c]: (o[c] ?? 0) + 1 }), {})).filter(v => v > 1);
  if (l === 0) return { ask: `In how many different ways can the letters of the word ${word} be arranged?`, ans: [`\\frac{${word.length}!}{${count.map(v => `${v}!`).join('×')}}=${count.reduce((s, v) => s / fact(v), fact(word.length))}`] };
  const g = rnd(4, 9), b = rnd(4, 9), i = rnd(2, 3), j = rnd(2, 3), T = `A committee of ${i + j} is chosen from ${g} girls and ${b} boys.`, ways = choose(g, i) * choose(b, j);
  if (l === 1) return { ask: `${T} In how many ways can it have exactly ${i} girls?`, ans: [`${nCr(g, i)}×${nCr(b, j)}=${ways}`] };
  if (rnd(0, 1) && b >= i + j) return { ask: `${T} It is chosen at random. Find the probability that it has at least one girl, correct to four decimal places.`, ans: [`P=1-\\frac{${nCr(b, i + j)}}{${nCr(g + b, i + j)}}=${p4(1 - choose(b, i + j) / choose(g + b, i + j))}`] };
  const n = rnd(5, 8), k = 3; return { ask: `${n} books, including ${k} Maths books, are placed in a row. In how many ways can this be done if the Maths books must stay together?`, ans: [`${n - k + 1}!×${k}!=${fact(n - k + 1) * fact(k)}`] };
}
function binomial(l) {
  const n = rnd(6, 15), q = rnd(1, 8) * 5 + 5, p = q / 100, r = rnd(1, 4), T = `${q}% of learners at a school wear glasses. ${n} learners are chosen at random.`, term = k => `${nCr(n, k)}(${num(p)})^{${k}}(${num(1 - p)})^{${n - k}}`;
  if (l === 0) return { ask: `${T} Find the probability that exactly ${r} of them wear glasses, correct to four decimal places.`, ans: [`P(X=${r})=${term(r)}=${p4(bin(n, p, r))}`] };
  if (l === 1) { const two = rnd(0, 1); return { ask: `${T} Find the probability that at least ${two ? 'two' : 'one'} of them ${two ? 'wear' : 'wears'} glasses, correct to four decimal places.`, ans: [`P(X≥${two + 1})=1-P(X=0)${two ? '-P(X=1)' : ''}=${p4(1 - bin(n, p, 0) - (two ? bin(n, p, 1) : 0))}`] }; }
  if (rnd(0, 1)) { const N = rnd(4, 30) * 10; return { ask: `X is binomially distributed with n = ${N} and p = ${num(p)}. Find the mean and the variance of X.`, ans: [`E[X]=${num(N * p)}${AND}${up('Var')}[X]=${num(N * p * (1 - p))}`] }; }
  const goal = pick([0.9, 0.95, 0.99]), m = Math.ceil(Math.log(1 - goal) / Math.log(1 - p) - 1e-9); return { ask: `${q}% of learners at a school wear glasses. How many must be chosen at random so that the probability of at least one with glasses is at least ${num(goal)}?`, ans: [`1-(${num(1 - p)})^n≥${num(goal)}`, `n=${m}`] };
}
function hypergeometric(l) {
  const a = rnd(4, 9), b = rnd(5, 12), n = rnd(3, 5), r = rnd(1, Math.min(3, n - 1)), T = `A box holds ${a} faulty and ${b} working bulbs. ${n} bulbs are taken at random without replacement.`, P = k => choose(a, k) * choose(b, n - k) / choose(a + b, n), term = k => `\\frac{${nCr(a, k)}×${nCr(b, n - k)}}{${nCr(a + b, n)}}`;
  if (l === 0) return { ask: `${T} Find the probability that exactly ${r} ${r === 1 ? 'is' : 'are'} faulty, correct to four decimal places.`, ans: [`P(X=${r})=${term(r)}=${p4(P(r))}`] };
  if (l === 1) return { ask: `${T} Find the probability that at least one is faulty, correct to four decimal places.`, ans: [`P(X≥1)=1-${term(0)}=${p4(1 - P(0))}`] };
  return { ask: `${T} Find the probability that at most one is faulty, and the expected number of faulty bulbs.`, ans: [`P(X≤1)=${p4(P(0) + P(1))}`, `E[X]=${frac(n * a, a + b)}`] };
}
function distributions(l) {
  if (l === 0) { const v = until(() => Array.from({ length: 3 }, () => rnd(1, 6)), w => sum(w) < 10), k = 10 - sum(v); return { ask: `X takes the values 1; 2; 3; 4 with probabilities ${list([...v.map(x => x / 10), 'k'])}. Find k and E[X].`, ans: [`k=${num(k / 10)}${AND}E[X]=${num((v[0] + 2 * v[1] + 3 * v[2] + 4 * k) / 10)}`] }; }
  if (l === 1) { const v = until(() => Array.from({ length: 4 }, () => rnd(1, 6)), w => sum(w) === 10), E = sum(v.map((p, i) => p * i)) / 10, E2 = sum(v.map((p, i) => p * i * i)) / 10; return { ask: `X takes the values 0; 1; 2; 3 with probabilities ${list(v.map(x => x / 10))}. Find E[X] and Var[X].`, ans: [`E[X]=${num(E)}${AND}${up('Var')}[X]=${num(E2 - E * E)}`] }; }
  const b = rnd(2, 5), n = rnd(1, 2); return { ask: `X has the probability density function f(x) = kx${n === 2 ? '²' : ''} for 0 ≤ x ≤ ${b}, and 0 elsewhere. Find k and E[X].`, ans: [`k=${frac(n + 1, b ** (n + 1))}${AND}E[X]=${frac((n + 1) * b, n + 2)}`] };
}
function normal(l) {
  const s = pick([4, 5, 6, 8, 10, 12]), m = rnd(10, 40) * 5, T = `The heights of plants are normally distributed with a mean of ${m}${S}mm and a standard deviation of ${s}${S}mm.`, x = m + until(() => not0(-2 * s, 2 * s), v => v), z = r2((x - m) / s), Z = v => fixed(v), end = ', correct to four decimal places.';
  if (l === 0) { const less = rnd(0, 1); return { ask: `${T} Find the probability that a plant is ${less ? 'shorter' : 'taller'} than ${x}${S}mm${end}`, ans: [`z=${Z(z)}`, `P(X${less ? '<' : '>'}${x})=${p4(less ? below(z) : 1 - below(z))}`] }; }
  if (l === 1) { const [u, v] = until(() => [m + rnd(-2 * s, s), m + rnd(-s, 2 * s)], w => w[1] - w[0] >= 3), [a, b] = [r2((u - m) / s), r2((v - m) / s)]; return { ask: `${T} Find the probability that a plant is between ${u}${S}mm and ${v}${S}mm tall${end}`, ans: [`${Z(a)}<z<${Z(b)}`, `P(${u}<X<${v})=${p4(below(b) - below(a))}`] }; }
  const [pc, k] = pick([[5, 1.645], [10, 1.28], [2.5, 1.96], [20, 0.84], [25, 0.67], [1, 2.33]]), top = rnd(0, 1); return { ask: `${T} The ${top ? 'tallest' : 'shortest'} ${num(pc)}% are kept. Find the height that separates them from the rest, correct to one decimal place.`, ans: [`z=${top ? '' : '-'}${num(k)}`, `x=${fixed(m + (top ? k : -k) * s, 1)}${up(`${S}mm`)}`] };
}
function normalApprox(l) {
  const [n, q] = until(() => [rnd(5, 20) * 10, rnd(4, 12) * 5], ([u, v]) => u * v / 100 > 10 && u * (1 - v / 100) > 10), p = q / 100, m = n * p, s = Math.sqrt(m * (1 - p)), k = Math.round(m) + not0(-Math.round(1.6 * s), Math.round(1.6 * s)), T = `${q}% of voters support a party. ${n} voters are chosen at random. Use a normal approximation to find the probability that`, stats = `μ=${num(m)}${AND}σ=${fixed(s)}`, end = ', correct to four decimal places.';
  const Z = v => r2((v - m) / s), out = (edge, tail) => [stats, `z=${fixed(Z(edge))}`, `P=${p4(tail > 0 ? 1 - below(Z(edge)) : below(Z(edge)))}`];
  if (l === 0) return { ask: `${T} at most ${k} support it${end}`, ans: out(k + 0.5, -1) };
  if (l === 1) return { ask: `${T} at least ${k} support it${end}`, ans: out(k - 0.5, 1) };
  return { ask: `${T} exactly ${k} support it${end}`, ans: [stats, `${fixed(Z(k - 0.5))}<z<${fixed(Z(k + 0.5))}`, `P=${p4(below(Z(k + 0.5)) - below(Z(k - 0.5)))}`] };
}
const LEVELS = [[90, 1.645], [95, 1.96], [99, 2.575]];
function confidence(l) {
  const [c, z] = pick(LEVELS), n = rnd(35, 150), s = rnd(20, 90) / 10, m = rnd(400, 900) / 10, e = z * s / Math.sqrt(n), use = `(use z = ${num(z)})`;
  if (l === 0) return { ask: `A sample of ${n} apples has a mean mass of ${num(m)}${S}g. The population standard deviation is ${num(s)}${S}g. Find a ${c}% confidence interval for the mean mass, correct to two decimal places ${use}.`, ans: [`${fixed(m - e)}<μ<${fixed(m + e)}`] };
  if (l === 1) { const N = rnd(10, 60) * 10, k = rnd(Math.round(N * 0.2), Math.round(N * 0.8)), p = k / N, w = z * Math.sqrt(p * (1 - p) / N); return { ask: `In a sample of ${N} people, ${k} own a car. Find a ${c}% confidence interval for the proportion of people who own a car, correct to four decimal places ${use}.`, ans: [`${p4(p - w)}<p<${p4(p + w)}`] }; }
  const E = rnd(5, 20) / 10; return { ask: `The population standard deviation is ${num(s)}${S}g. How large must a sample be for the ${c}% confidence interval for the mean to be within ${num(E)}${S}g of the sample mean ${use}?`, ans: [`n≥(\\frac{${num(z)}×${num(s)}}{${num(E)}})^2`, `n=${Math.ceil((z * s / E) ** 2 - 1e-9)}`] };
}
function hypothesis(l) {
  const n = rnd(36, 100), s = rnd(20, 60) / 10, m = rnd(40, 90), z0 = until(() => not0(-30, 30) / 10, v => Math.abs(v) > 0.8), x = Math.round((m + z0 * s / Math.sqrt(n)) * 10) / 10, z = (x - m) / s * Math.sqrt(n), H0 = 'H_0', H1 = 'H_1', say1 = (reject, w) => words(reject ? `Reject H₀: there is enough evidence that ${w}` : `Do not reject H₀: there is not enough evidence that ${w}`);
  if (Math.abs(Math.abs(z) - 1.96) < 0.05 || Math.abs(Math.abs(z) - 1.645) < 0.05 || Math.abs(z) < 0.3) return hypothesis(l);
  if (l === 0) return { ask: `A machine should fill bags with a mean of ${m}${S}g. The standard deviation is ${num(s)}${S}g. A sample of ${n} bags has a mean of ${num(x)}${S}g. Test at the 5% level of significance whether the mean has changed (critical values ±1,96).`, ans: [`${H0}:μ=${m},${GAP}${H1}:μ≠${m}`, `z=${fixed(z)}`, say1(Math.abs(z) > 1.96, 'the mean has changed')] };
  if (l === 1) { const more = z > 0; return { ask: `The mean mark in a test is ${m} with a standard deviation of ${num(s)}. A class of ${n} has a mean of ${num(x)}. Test at the 5% level of significance whether this class is ${more ? 'better' : 'weaker'} than average (critical value ${more ? '' : '−'}1,645).`, ans: [`${H0}:μ=${m},${GAP}${H1}:μ${more ? '>' : '<'}${m}`, `z=${fixed(z)}`, say1(Math.abs(z) > 1.645, `the class is ${more ? 'better' : 'weaker'} than average`)] }; }
  const k = rnd(36, 100), t = rnd(20, 60) / 10, se = Math.sqrt(s * s / n + t * t / k), y = Math.round((x - z0 * se) * 10) / 10, w = (x - y) / se;
  if (Math.abs(Math.abs(w) - 1.96) < 0.05 || Math.abs(w) < 0.3) return hypothesis(2);
  return { ask: `School A has ${n} learners in a sample with a mean of ${num(x)} and a standard deviation of ${num(s)}. School B has ${k} learners with a mean of ${num(y)} and a standard deviation of ${num(t)}. Test at the 5% level of significance whether the means differ (critical values ±1,96).`, ans: [`${H0}:μ_A=μ_B,${GAP}${H1}:μ_A≠μ_B`, `z=${fixed(w)}`, say1(Math.abs(w) > 1.96, 'the means differ')] };
}

export const FS = {
  FS: [
    ['Algebra', [['complex', 'Complex numbers', complex], ['absEquations', 'Absolute value', absEquations], ['polyIneq', 'Polynomial and rational inequalities', polyIneq], ['partial', 'Partial fractions', partial], ['expLog', 'Equations with e and ln', expLog], ['induction', 'Mathematical induction', induction]]],
    ['Calculus', [['limits', 'Limits', limits], ['continuity', 'Continuity', continuity], ['radians', 'Radians, arcs and sectors', radians], ['chain', 'Chain, product and quotient rules', chain], ['implicit', 'Implicit differentiation', implicit], ['integrals', 'Integration', integrals], ['areas', 'Areas and volumes', areas], ['newton', 'Newton-Raphson method', newton], ['asymptotes', 'Asymptotes', asymptotes]]],
    ['Statistics', [['conditional', 'Conditional probability', conditional], ['arrangements', 'Permutations and combinations', arrangements], ['distributions', 'Probability distributions', distributions], ['binomial', 'Binomial distribution', binomial], ['hypergeometric', 'Hypergeometric distribution', hypergeometric], ['normal', 'Normal distribution', normal], ['normalApprox', 'Normal approximation', normalApprox], ['confidence', 'Confidence intervals', confidence], ['hypothesis', 'Hypothesis tests', hypothesis]]],
  ],
};
