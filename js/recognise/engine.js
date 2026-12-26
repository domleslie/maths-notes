// Runs the two models. Shared by the worker and by the tests.
import { mathsInput, FEATURES, linesOf, linePicture, LINE_H } from './ink.js';
import { beam } from './decode.js';
import { pack } from './search.js';

/** ort: ONNX Runtime; load(name): the bytes of a model or the contents of a .json file. */
export function engine(ort, load) {
  const open = {};
  const model = name => (open[name] ??= (async () => {
    const [bytes, labels] = await Promise.all([load(`${name}.onnx`), load(`${name}.json`)]);
    return { s: await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] }), labels };
  })().catch(e => { delete open[name]; throw e; }));

  async function maths(strokes) {
    if (!strokes.length) return [];
    const { s, labels } = await model('maths');
    let x = mathsInput(strokes);
    if (x.length > FEATURES * 1500) throw new Error('Too much writing for one equation');
    const r = await s.run({ x: new ort.Tensor('float32', x, [1, x.length / FEATURES, FEATURES]) });
    const { data, dims: [, T, V] } = r.y;
    return beam(data, T, V).slice(0, 16).map(b => ({ tokens: b.tokens.map(i => labels[i]), p: b.p }));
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
  return { maths, words, ready: name => model(name).then(() => true) };
}
