// Check my working: reads the lines of maths in a selection and points out the ones that do not follow from the line before.
import { readWorking } from './reader.js';
import { drawEquation, equationSize, parseEquation, typedForm } from './equation.js';

export const css = `
#check ol { list-style: none; margin: 0; padding: 0; }
#check li { display: grid; grid-template-columns: 28px 1fr; align-items: center; gap: 2px 8px; padding: 8px 4px; border-top: 1px solid var(--line); }
#check li:first-child { border-top: 0; }
#check canvas { max-width: 100%; height: 40px; justify-self: start; background: #fff; border-radius: 4px; }
#check .sign { font-size: 20px; text-align: center; color: var(--quiet); }
#check .ok .sign { color: var(--accent); }
#check .fault .sign { color: var(--bad); font-weight: 700; }
#check .fault { background: var(--soft); border-radius: 8px; }
#check p { grid-column: 2; margin: 0; font-size: 14px; }
#check .sum { margin: 0 0 8px; font-size: 15px; }
#check .foot { margin: 10px 0 0; font-size: 13px; color: var(--quiet); }`;

const FAULT = new Set(['wrong', 'lost', 'extra']);
const SIGN = { ok: ['✓', 'Follows'], first: ['•', 'Start'], unsure: ['?', 'Not checked'], wrong: ['✗', 'Does not follow'], lost: ['!', 'A solution is missing'], extra: ['!', 'A solution was added'] };

/** The line as it was read, in print. */
function printed(make, line) {
  let src = '';
  for (const s of [() => typedForm(line.latex), () => line.text]) { try { src = s(); parseEquation(src); break; } catch { src = ''; } }
  if (!src) return make('span', { textContent: line.text || line.latex || 'I could not read this line.' });
  const box = equationSize(src, 40), k = Math.min(1, 460 / box.w, 76 / box.h), c = make('canvas', { width: Math.ceil(box.w * k + 12), height: 80 });
  c.setAttribute('role', 'img'); c.setAttribute('aria-label', line.text || src);
  drawEquation(c.getContext('2d'), { src, c: '#1f2a37', size: 40 * k, x: 6, y: (80 - box.h * k) / 2 });
  return c;
}

let run = 0;
export async function open(app, chosen) {
  const { make, surface } = app, strokes = (chosen ?? surface.selected()).filter(it => it.t === 's' && it.tool !== 'hl'), page = surface.pages[surface.selPage()]?.id;
  if (!strokes.length || !page) { app.toast('Circle the working with the lasso first, then tap Check working.', 4000); return; }
  const mine = ++run, mark = marks => { surface.marks = marks; surface.redraw(); };
  const panel = app.panel('Check my working', [], { id: 'check', w: 320 });
  panel.el.id = 'check';
  panel.closed = () => { run++; mark(null); };
  const say = (...kids) => panel.body.replaceChildren(...kids);
  mark(null);
  say(make('p', { className: 'sum', textContent: 'Reading your writing…' }));
  let lines;
  try { lines = await readWorking(strokes); } catch {
    if (mine === run) say(make('p', { className: 'sum', textContent: 'The handwriting reader could not start. The first time, it needs internet to download.' }));
    return;
  }
  if (mine !== run) return;
  if (!lines.length) { say(make('p', { className: 'sum', textContent: 'I could not find any maths here.' })); return; }
  const faults = lines.flatMap((l, i) => (FAULT.has(l.state) ? [i + 1] : [])), unsure = lines.filter(l => l.state === 'unsure').length;
  const sum = lines.length < 2 ? 'Circle two or more lines, so I can compare them.'
    : faults.length ? `Look at line ${faults.join(', ').replace(/, (\d+)$/, ' and $1')}.`
      : unsure ? 'I found no mistakes in the lines I could check.' : 'Each line follows from the one before.';
  say(make('p', { className: 'sum', textContent: sum }),
    make('ol', {}, ...lines.map(l => {
      const [sign, name] = SIGN[l.state], s = make('span', { className: 'sign', textContent: sign });
      s.setAttribute('role', 'img'); s.setAttribute('aria-label', name);
      return make('li', { className: FAULT.has(l.state) ? 'fault' : l.state }, s, printed(make, l), ...(l.reason ? [make('p', { textContent: l.reason })] : []));
    })),
    make('p', { className: 'foot', textContent: 'If a line was read wrongly, write it more clearly and check again.' }));
  mark(lines.filter(l => FAULT.has(l.state)).map(l => ({ page, box: l.box })));
}
