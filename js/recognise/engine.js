// Runs the two models. Shared by the worker and by the tests.
import { mathsLines, across, forward, steadied, tidied, mathsInput, FEATURES, linesOf, linePicture, LINE_H } from './ink.js';
import { SAMPLE } from './sample.js';
import { beam } from './decode.js';
import { pack } from './search.js';
import { checkPage } from './working.js';

/** ort: ONNX Runtime; load(name): the bytes of a model or the contents of a .json file. */
export function engine(ort, load) {
  const open = {};
  const model = name => (open[name] ??= (async () => {
    const [bytes, labels] = await Promise.all([load(`${name}.onnx`), load(`${name}.json`)]);
    return { s: await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] }), labels };
  })().catch(e => { delete open[name]; throw e; }));

  async function read(strokes) {
    const { s, labels } = await model('maths'), x = mathsInput(strokes);
    if (x.length > FEATURES * 1500) throw new Error('Too much writing for one equation');
    const r = await s.run({ x: new ort.Tensor('float32', x, [1, x.length / FEATURES, FEATURES]) });
    const { data, dims: [, T, V] } = r.y;
    if (!data.every(Number.isFinite)) throw new Error('The reader gave broken numbers');
    return beam(data, T, V).slice(0, 16).map(b => ({ tokens: b.tokens.map(i => labels[i]), p: b.p }));
  }

  /** If the first look is unsure, look again with the shaking taken out, and in order from left to right. */
  async function maths(strokes) {
    const ink = tidied(strokes);
    if (!ink.length) return [];
    const looks = [ink, forward(ink), steadied(ink, 0.08), steadied(ink, 0.16)];
    let best = [];
    for (const look of [...looks, across(looks[1]), across(looks[2])]) {
      const r = await read(look);
      if ((r[0]?.p ?? 0) > (best[0]?.p ?? 0)) best = r;
      if (best[0]?.p > 0.5) break;
    }
    if (best[0]?.p > 0.3) return best;
    // Say what was seen, so a failure can be explained from a screenshot.
    const path = p => p.reduce((s, q, i) => s + (i ? Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);
    const all = l => l.reduce((s, p) => s + path(p), 0), points = ink.reduce((s, p) => s + p.length, 0);
    const check = await read(SAMPLE).then(r => (r[0]?.tokens.join('') === 'y=x+2' ? 'ok' : `read ${r[0]?.tokens.join('') || 'nothing'}`), e => e.message);
    best.note = `${ink.length} strokes, ${points} points, shake ${(all(ink) / (all(looks[2]) || 1)).toFixed(2)}, best ${best[0]?.tokens.join('') || 'nothing'} ${((best[0]?.p ?? 0) * 100).toFixed(1)}%, check ${check}`;
    return best;
  }

  async function words(strokes) {
    const lines = linesOf(strokes);
    if (!lines.length) return { text: '', index: { lines: [] } };
    const { s, labels } = await model('words');
    const text = [], out = [];
    for (const l of lines) {
      const pic = linePicture(l);
      if (pic.w > 3200) continue;
      const r = await s.run({ x: new ort.Tensor('float32', pic.data, [1, 3, LINE_H, pic.w]) });
      const { data, dims: [, T, V] } = Object.values(r)[0];
      let str = '', last = 0;
      for (let t = 0; t < T; t++) {
        let k = 0; for (let v = 1; v < V; v++) if (data[t * V + v] > data[t * V + k]) k = v;
        if (k && k !== last) str += labels[k];
        last = k;
      }
      text.push(str);
      const round = v => Math.round(v * 10) / 10;
      out.push({ x0: round(pic.x(0)), x1: round(pic.x(pic.w)), y0: round(l.box.y0), y1: round(l.box.y1), s: pack(data, T, V, labels) });
    }
    return { text: text.join('\n'), index: { v: 1, lines: out } };
  }
  /** Reads working line by line and checks that each line follows from the one before. */
  async function working(strokes) {
    const lines = mathsLines(tidied(strokes)).slice(0, 40), seen = [];
    for (const l of lines) seen.push((await maths(l.strokes)).slice(0, 8));
    return checkPage(seen).map((r, i) => ({ box: lines[i].box, ...r }));
  }
  return { maths, words, working, ready: name => model(name).then(() => true) };
}
