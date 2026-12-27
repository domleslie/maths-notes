import * as ort from './ort/ort.wasm.min.mjs';
import { engine } from './engine.js';

ort.env.wasm.numThreads = 1; // more would need special headers that free hosts do not send
ort.env.wasm.wasmPaths = new URL('./ort/', import.meta.url).href;

// The runtime asks for shared memory that may grow to 4 GB. Safari on iPad sets the whole amount
// aside at once and refuses ("Out of memory"), so ask for less, and less again if need be.
const Memory = WebAssembly.Memory;
WebAssembly.Memory = function (want) {
  if (!want.shared) return new Memory(want);
  let failed;
  for (const mb of [512, 256, 128]) {
    try { return new Memory({ ...want, maximum: Math.min(want.maximum, mb * 16) }); } catch (e) { failed = e; }
  }
  throw failed;
};
WebAssembly.Memory.prototype = Memory.prototype;

// Large files are kept in pieces under 5 MB, the most some free hosts accept.
const PIECES = { 'ort/ort-wasm-simd-threaded.wasm': 3, 'models/words.onnx': 2 };
async function bytes(path) {
  const names = PIECES[path] ? Array.from({ length: PIECES[path] }, (_, i) => `${path}.${i + 1}`) : [path];
  const parts = await Promise.all(names.map(async n => {
    const r = await fetch(new URL(`./${n}`, import.meta.url));
    if (!r.ok) throw new Error(`Could not load ${n}`);
    return new Uint8Array(await r.arrayBuffer());
  }));
  const all = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  parts.reduce((at, p) => { all.set(p, at); return at + p.length; }, 0);
  return all;
}

const run = engine(ort, async name => {
  ort.env.wasm.wasmBinary ??= await bytes('ort/ort-wasm-simd-threaded.wasm');
  const b = await bytes(`models/${name}`);
  return name.endsWith('.json') ? JSON.parse(new TextDecoder().decode(b)) : b;
});

// One job at a time; maths goes ahead of background indexing.
const queue = [];
let busy = false;
onmessage = ({ data }) => { data.job === 'words' ? queue.push(data) : queue.unshift(data); next(); };
async function next() {
  if (busy || !queue.length) return;
  busy = true;
  const { id, job, arg } = queue.shift();
  try {
    const value = await run[job](arg);
    postMessage({ id, value: job === 'maths' ? { beams: [...value], note: value.note } : value });
  } catch (e) { postMessage({ id, error: String(e?.message ?? e) }); }
  busy = false; next();
}
