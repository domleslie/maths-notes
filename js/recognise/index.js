// Handwriting recognition for Maths Notes. Everything runs on the device, in a worker.
//
//   recogniseMaths(items, parseFormula) → { text, latex, confidence, plottable, sliders, candidates }
//   checkWorking(items)                 → [{ box, text, latex, state, reason }]   one a line, top to bottom
//   recogniseWords(items)               → { text, index }        store index with the page
//   searchPage(index, query)            → { score, boxes }       score 0 means not found
//   prepare('maths' | 'words')          → loads a model early, for example when the lasso is picked
import { inkOf } from './ink.js';
import { readingOf } from './formula-text.js';
export { searchPage } from './search.js';

let worker = null, n = 0;
const waiting = new Map();
function ask(job, arg) {
  if (!worker) {
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data: { id, value, error } }) => {
      const w = waiting.get(id); waiting.delete(id);
      error ? w.no(new Error(error)) : w.ok(value);
    };
    worker.onerror = e => { // start afresh next time
      e.preventDefault?.(); worker.terminate(); worker = null;
      for (const w of waiting.values()) w.no(new Error('Recognition stopped'));
      waiting.clear();
    };
  }
  return new Promise((ok, no) => { waiting.set(++n, { ok, no }); worker.postMessage({ id: n, job, arg }); });
}

/** The path of the writing as short text, to paste to Claude when a reading fails. */
export const writingText = items => `ink1:${inkOf(items).map(p => p.map(q => q.map(v => Math.round(v * 100)).join(' ')).join(',')).join(';')}`;

export const prepare = name => ask('ready', name);
/** state: first, ok, wrong, lost (a solution is missing), extra (one appeared) or unsure. */
export const checkWorking = items => ask('working', inkOf(items));
export const recogniseWords = items => ask('words', inkOf(items));

export async function recogniseMaths(items, parseFormula) {
  const { beams, note } = await ask('maths', inkOf(items));
  return { ...rank(beams, parseFormula), ...(note && { note }) };
}

/** Puts readings that make sense as a graph ahead of slightly likelier ones that do not. */
export function rank(beams, parseFormula) {
  const seen = new Map();
  for (const { tokens, p } of [...beams, ...beams.slice(0, 3).flatMap(curlyX)]) {
    const r = readingOf(tokens, parseFormula);
    if (!r) continue;
    const key = r.text || r.latex, old = seen.get(key);
    if (old) old.confidence += p; else seen.set(key, { ...r, confidence: p });
  }
  const list = [...seen.values()].sort((a, b) => b.confidence - a.confidence);
  const lead = list[0]?.confidence ?? 0;
  list.sort((a, b) => weight(b) - weight(a));
  // A letter with a slider is rarer than a number, and easy to misread a digit as.
  function weight(r) { return r.confidence * (r.plottable && r.confidence > lead * 0.02 ? (r.sliders?.length ? 10 : 30) : 1); }
  const [best, ...rest] = list;
  return { ...(best ?? { text: '', latex: '', confidence: 0, plottable: false }), candidates: rest.filter(r => r.confidence > lead * 0.002).slice(0, 4) };
}

/** A curly x is easily read as "-c". Offer the x, and prefer it when a function has no other x. */
function curlyX({ tokens, p }) {
  const out = [], graph = /^(y|[fgh]\()/.test(tokens.join(''));
  for (const t of tokens) if (t === 'c' && out.at(-1) === '-') out[out.length - 1] = 'x'; else out.push(t);
  return out.length === tokens.length ? [] : [{ tokens: out, p: p * (graph && !tokens.includes('x') ? 1 : 0.03) }];
}

/** Files to keep for offline use, relative to this module. */
export const FILES = ['index.js', 'ink.js', 'formula-text.js', 'search.js', 'worker.js', 'engine.js', 'sample.js', 'decode.js', 'working.js',
  'ort/ort.wasm.min.mjs', 'ort/ort-wasm-simd-threaded.mjs', ...[1, 2, 3].map(i => `ort/ort-wasm-simd-threaded.wasm.${i}`),
  'models/maths.onnx', 'models/maths.json', 'models/words.onnx.1', 'models/words.onnx.2', 'models/words.json'];
