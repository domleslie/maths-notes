// The formula sheet: a window that stays open over the page.
import { drawEquation, equationSize } from './equation.js';
import { H } from './questions-kit.js';

export const css = `
.fs .seg { margin: 0 0 6px; }
.fs .seg button { min-height: 44px; }
.fs .sheet { max-height: min(52vh, 520px); overflow: auto; touch-action: pan-y; }
.fs h3 { margin: 12px 0 2px; font-size: 13px; font-weight: 600; color: var(--quiet); }
.fs .f { display: flex; align-items: center; width: 100%; min-height: 44px; padding: 5px 8px; text-align: left; }
.fs .f[aria-pressed=true] { background: var(--tint); }
.fs .f canvas { display: block; max-width: 100%; }
.fs .row { display: flex; align-items: center; gap: 8px; padding-top: 8px; }
.fs .row .plain, .fs .row .main { min-height: 44px; padding: 0 14px; }
.fs .row .main { margin-left: auto; }
.fs table { border-collapse: collapse; font-size: var(--size); font-variant-numeric: tabular-nums; }
.fs .sheet.table { touch-action: pan-x pan-y; }
.fs th, .fs td { padding: 4px 6px; text-align: right; }
.fs th { color: var(--quiet); font-weight: 600; background: var(--card); }
.fs tr :first-child { position: sticky; left: 0; }
.fs thead th { position: sticky; top: 0; z-index: 1; }
.fs tbody tr:nth-child(odd) td { background: var(--soft); }
.fs p { margin: 2px 0 8px; font-size: 13px; color: var(--quiet); }
`;

const up = s => `\\operatorname{${s}}`, S = '\u00a0', AND = up(`${S}and${S}`), OR = up(`${S}or${S}`), IF = up(`${S}if${S}`), GAP = up(S + S + S);
// The information sheet of the IEB Mathematics papers.
const MATHS = [
  ['Algebra', ['x=\\frac{-b±\\sqrt{b^2-4ac}}{2a}']],
  ['Sequences and series', ['T_n=a+(n-1)d', 'S_n=\\frac{n}{2}[2a+(n-1)d]', 'T_n=ar^{n-1}', `S_n=\\frac{a(r^n-1)}{r-1}${IF}r≠1`, `S_∞=\\frac{a}{1-r}${IF}{-1}<r<1`, '\\sum_{i=1}^{n}i=\\frac{n(n+1)}{2}', '\\sum_{i=1}^{n}i^2=\\frac{n(n+1)(2n+1)}{6}']],
  ['Finance', [`A=P(1+ni)${AND}A=P(1-ni)`, `A=P(1+i)^n${AND}A=P(1-i)^n`, 'F=\\frac{x[(1+i)^n-1]}{i}', 'P=\\frac{x[1-(1+i)^{-n}]}{i}']],
  ['Calculus', ["f'(x)=\\lim_{h→0}\\frac{f(x+h)-f(x)}{h}"]],
  ['Analytical geometry', ['d=\\sqrt{(x_2-x_1)^2+(y_2-y_1)^2}', `M(\\frac{x_1+x_2}{2};${up(S)}\\frac{y_1+y_2}{2})`, `m=\\frac{y_2-y_1}{x_2-x_1}${AND}m=tan θ`, `y=mx+c${AND}y-y_1=m(x-x_1)`, '(x-a)^2+(y-b)^2=r^2']],
  ['Trigonometry', ['\\frac{a}{sin A}=\\frac{b}{sin B}=\\frac{c}{sin C}', 'a^2=b^2+c^2-2bc cos A', `${up('Area')}=\\frac{1}{2}ab sin C`, 'sin(α±β)=sin α cos β±cos α sin β', 'cos(α±β)=cos α cos β∓sin α sin β', 'sin 2α=2sin α cos α', 'cos 2α=cos^2 α-sin^2 α', 'cos 2α=1-2sin^2 α', 'cos 2α=2cos^2 α-1']],
  ['Statistics and probability', ['\\overline{x}=\\frac{\\sum x}{n}', 'σ^2=\\frac{\\sum(x_i-\\overline{x})^2}{n}', '\\hat{y}=a+bx', 'b=\\frac{\\sum(x-\\overline{x})(y-\\overline{y})}{\\sum(x-\\overline{x})^2}', 'P(A)=\\frac{n(A)}{n(S)}', `P(A${OR}B)=P(A)+P(B)-P(A${AND}B)`]],
];
// Not on the exam sheet, so learners have to know them.
const KNOW = [
  ['Exponents and surds', ['a^m×a^n=a^{m+n}', '\\frac{a^m}{a^n}=a^{m-n}', '(a^m)^n=a^{mn}', `a^0=1${AND}a^{-n}=\\frac{1}{a^n}`, '\\sqrt{ab}=\\sqrt{a}×\\sqrt{b}']],
  ['Factorising', ['a^2-b^2=(a-b)(a+b)', '(a±b)^2=a^2±2ab+b^2', 'a^3+b^3=(a+b)(a^2-ab+b^2)', 'a^3-b^3=(a-b)(a^2+ab+b^2)']],
  ['Quadratics', ['Δ=b^2-4ac', 'x=-\\frac{b}{2a}', 'y=a(x-p)^2+q']],
  ['Logarithms', ['y=b^x⇒x=log_b y', 'log_b xy=log_b x+log_b y', 'log_b \\frac{x}{y}=log_b x-log_b y', 'log_b x^n=n log_b x']],
  ['Trigonometry', ['tan θ=\\frac{sin θ}{cos θ}', 'sin^2 θ+cos^2 θ=1', `sin 30°=\\frac{1}{2}${GAP}cos 30°=\\frac{\\sqrt{3}}{2}${GAP}tan 30°=\\frac{1}{\\sqrt{3}}`, `sin 45°=\\frac{1}{\\sqrt{2}}${GAP}cos 45°=\\frac{1}{\\sqrt{2}}${GAP}tan 45°=1`, `sin 60°=\\frac{\\sqrt{3}}{2}${GAP}cos 60°=\\frac{1}{2}${GAP}tan 60°=\\sqrt{3}`, `sin(180°-θ)=sin θ${GAP}cos(180°-θ)=-cos θ`, `sin(180°+θ)=-sin θ${GAP}cos(180°+θ)=-cos θ`, `sin(360°-θ)=-sin θ${GAP}cos(360°-θ)=cos θ`, `sin(90°-θ)=cos θ${GAP}cos(90°-θ)=sin θ`]],
  ['Calculus', ['\\frac{d}{dx}x^n=nx^{n-1}']],
  ['Lines', [`m_1=m_2${up(`${S}when parallel`)}`, `m_1×m_2=-1${up(`${S}when perpendicular`)}`]],
  ['Finance', [`1+i_{${up('eff')}}=(1+\\frac{i_{${up('nom')}}}{m})^m`]],
  ['Probability', [`P(A${AND}B)=P(A)×P(B)${up(`${S}when independent`)}`, `P(A${up(`${S}or${S}`)}B)=P(A)+P(B)${up(`${S}when mutually exclusive`)}`, `P(${up(`not${S}`)}A)=1-P(A)`]],
  ['Area', [`${up('Triangle')}=\\frac{1}{2}bh`, `${up('Parallelogram')}=bh`, `${up('Trapezium')}=\\frac{1}{2}(a+b)h`, `${up('Circle')}=πr^2`, `${up('Circumference')}=2πr`]],
  ['Volume and surface area', [`${up('Prism')}=${up('area of base')}×h`, `${up('Cylinder')}=πr^2h`, `${up('Cylinder surface')}=2πr^2+2πrh`, `${up('Cone or pyramid')}=\\frac{1}{3}×${up('area of base')}×h`, `${up('Cone surface')}=πr^2+πrs`, `${up('Sphere')}=\\frac{4}{3}πr^3`, `${up('Sphere surface')}=4πr^2`]],
];
const DX = `${up(S)}dx`, C = `+${up('C')}`, d = '\\frac{d}{dx}';
// The core and Statistics parts of the Further Studies information booklet.
const FURTHER = [
  ['Algebra', ['x=\\frac{-b±\\sqrt{b^2-4ac}}{2a}', '\\sum_{i=1}^{n}i=\\frac{n(n+1)}{2}', '\\sum_{i=1}^{n}i^2=\\frac{n(n+1)(2n+1)}{6}', '\\sum_{i=1}^{n}i^3=\\frac{n^2(n+1)^2}{4}', `z=a+bi${GAP}z^{∗}=a-bi`, 'ln A+ln B=ln(AB)', 'ln A-ln B=ln \\frac{A}{B}', 'ln A^n=n ln A', 'log_a x=\\frac{log_b x}{log_b a}']],
  ['Differentiation', ["f'(x)=\\lim_{h→0}\\frac{f(x+h)-f(x)}{h}", `${d}x^n=nx^{n-1}`, `${d}sin x=cos x${GAP}${d}cos x=-sin x`, `${d}tan x=sec^2 x${GAP}${d}cot x=-cosec^2 x`, `${d}sec x=sec x tan x`, `${d}cosec x=-cosec x cot x`, `${d}e^x=e^x${GAP}${d}ln x=\\frac{1}{x}`, `${d}f(g(x))=f'(g(x))\\cdot g'(x)`, `${d}f(x)g(x)=f'(x)g(x)+f(x)g'(x)`, `${d}\\frac{f(x)}{g(x)}=\\frac{g(x)f'(x)-f(x)g'(x)}{(g(x))^2}`, "x_{r+1}=x_r-\\frac{f(x_r)}{f'(x_r)}"]],
  ['Integration', [`\\int x^n${DX}=\\frac{x^{n+1}}{n+1}${C}${IF}n≠{-1}`, `\\int f'(g(x))g'(x)${DX}=f(g(x))${C}`, `\\int f(x)g'(x)${DX}=f(x)g(x)-\\int g(x)f'(x)${DX}`, `V=π\\int_{a}^{b}y^2${DX}`]],
  ['Trigonometry', [`s=rθ${GAP}A=\\frac{1}{2}r^2θ`, '\\frac{a}{sin A}=\\frac{b}{sin B}=\\frac{c}{sin C}', 'a^2=b^2+c^2-2bc cos A', `${up('Area')}=\\frac{1}{2}ab sin C`, 'sin^2 A+cos^2 A=1', '1+tan^2 A=sec^2 A', '1+cot^2 A=cosec^2 A', 'sin(A±B)=sin A cos B±cos A sin B', 'cos(A±B)=cos A cos B∓sin A sin B', 'sin 2A=2sin A cos A', 'cos 2A=cos^2 A-sin^2 A=2cos^2 A-1=1-2sin^2 A', 'sin A cos B=\\frac{1}{2}[sin(A+B)+sin(A-B)]', 'sin A sin B=\\frac{1}{2}[cos(A-B)-cos(A+B)]', 'cos A cos B=\\frac{1}{2}[cos(A-B)+cos(A+B)]']],
  ['Probability', ['P(A)=\\frac{n(A)}{n(S)}', 'P(B|A)=\\frac{P(A∩B)}{P(A)}', 'P(A∪B)=P(A)+P(B)-P(A∩B)', `{}^{n}P_r=\\frac{n!}{(n-r)!}${GAP}{}^{n}C_r=\\frac{n!}{r!(n-r)!}`]],
  ['Distributions', [`E[X]=\\sum x\\cdot P(X=x)`, `${up('Var')}[X]=E[X^2]-(E[X])^2`, 'P(X=x)={}^{n}C_x p^x(1-p)^{n-x}', `E[X]=np${GAP}${up('Var')}[X]=np(1-p)`, 'P(R=r)=\\frac{{}^{Np}C_r×{}^{N-Np}C_{n-r}}{{}^{N}C_n}']],
  ['Normal distribution and testing', ['z=\\frac{X-μ}{σ}', 'z=\\frac{\\overline{x}-μ}{\\frac{σ}{\\sqrt{n}}}', 'z=\\frac{\\overline{x}-\\overline{y}}{\\sqrt{\\frac{σ_x^2}{n_x}+\\frac{σ_y^2}{n_y}}}', '\\overline{x}±z\\frac{σ}{\\sqrt{n}}', 'p±z\\sqrt{\\frac{p(1-p)}{n}}']],
];
const TABS = [['Maths sheet', MATHS], ['To know', KNOW], ['FS Maths', FURTHER], ['z table', null]];
const SAVED = 'extra-formulas';

/** The middle of the widest space beside the window, or below it, so that the window does not hide the formula. */
function clear(r) {
  const [a, b] = r.left > innerWidth - r.right ? [0, r.left] : [r.right, innerWidth];
  return b - a > 300 ? [(a + b) / 2, innerHeight / 2] : [innerWidth / 2, Math.min(innerHeight - 60, (r.bottom + innerHeight) / 2)];
}

export function open(app) {
  const { make } = app, read = () => { try { return JSON.parse(localStorage.getItem(SAVED)) ?? {}; } catch { return {}; } };
  const now = { tab: 0, big: false, ...read() }; if (!TABS[now.tab]) now.tab = 0;
  let chosen = null;
  const save = () => localStorage.setItem(SAVED, JSON.stringify(now)), tabs = make('div', { className: 'seg', role: 'group', 'aria-label': 'Which formulas' }), list = make('div', { className: 'sheet' });
  const put = make('button', { className: 'main', textContent: 'Put on page', disabled: true, tap: () => { if (chosen) app.place([app.equationItem(chosen, { size: 30 })], { at: clear(panel.el.getBoundingClientRect()) }); } });
  const size = make('button', { className: 'plain', tap: () => { now.big = !now.big; save(); draw(); } });
  const body = make('div', { className: 'fs' }, tabs, list, make('div', { className: 'row' }, size, put));
  const panel = app.panel('Formulas', [body], { id: 'formulas', w: 400 });
  if (!body.isConnected) return; // it was open already

  const picture = (src, z, room) => {
    const one = equationSize(src, z), fit = Math.min(1, room / one.w), k = Math.min(3, devicePixelRatio || 1), c = make('canvas', { width: Math.ceil(one.w * fit * k), height: Math.ceil(one.h * fit * k) }), g = c.getContext('2d');
    c.style.width = `${one.w * fit}px`; g.scale(k, k); drawEquation(g, { src, c: getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#1f2a37', size: z * fit, x: 0, y: 0 });
    return c;
  };
  function draw() {
    const w = Math.min(innerWidth - 16, now.big ? 640 : 400), z = now.big ? 34 : 21;
    panel.el.style.width = `${w}px`; dispatchEvent(new Event('resize')); // keeps the wider window on the screen
    size.textContent = now.big ? 'Smaller' : 'Bigger'; chosen = null; put.disabled = true;
    tabs.replaceChildren(...TABS.map(([name], i) => make('button', { textContent: name, 'aria-pressed': i === now.tab, tap: () => { now.tab = i; save(); draw(); list.scrollTop = 0; } })));
    const groups = TABS[now.tab][1];
    put.hidden = !groups; list.classList.toggle('table', !groups);
    if (!groups) { list.replaceChildren(...table(z * 0.66)); return; }
    list.replaceChildren(...groups.flatMap(([name, fs]) => [make('h3', { textContent: name }), ...fs.map(src => make('button', { className: 'f', 'aria-label': src, 'aria-pressed': false, tap: e => {
      const b = e.currentTarget, on = b.getAttribute('aria-pressed') !== 'true';
      for (const o of list.querySelectorAll('.f')) o.setAttribute('aria-pressed', false);
      b.setAttribute('aria-pressed', on); chosen = on ? src : null; put.disabled = !on;
    } }, picture(src, z, w - 44)))]));
  }
  /** Areas under the normal curve from 0 to z. */
  function table(px) {
    const t = make('table', {}, make('thead', {}, make('tr', {}, make('th', { textContent: 'z' }), ...Array.from({ length: 10 }, (_, k) => make('th', { textContent: `,0${k}` })))), make('tbody', {}, ...Array.from({ length: 41 }, (_, r) =>
      make('tr', {}, make('th', { textContent: (r / 10).toFixed(1).replace('.', ',') }), ...Array.from({ length: r === 40 ? 1 : 10 }, (_, k) => make('td', { textContent: H((r * 10 + k) / 100).toFixed(4).replace('.', ',') }))))));
    t.style.setProperty('--size', `${px}px`);
    return [make('p', { textContent: 'Area under the normal curve between 0 and z' }), t];
  }
  // Colours follow the light or dark pages.
  const seen = new MutationObserver(draw); seen.observe(document.documentElement, { attributes: true, attributeFilter: ['data-dark'] });
  panel.closed = () => seen.disconnect();
  draw();
}
