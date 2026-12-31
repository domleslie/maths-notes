// Pictures and PDF pages, turned into bitmaps the canvas can draw at once.
import { getFile } from './store.js';
import { night, darken } from './dark.js';

const pictures = new Map(); // file id → { img } once loaded
const docs = new Map();     // file id → promise of a PDF document
const sheets = new Map();   // 'file:page' → { canvas, width, used }
let budget = 36e6;          // most PDF pixels kept at once; iPadOS stops giving canvases beyond a limit

/** Where files come from. The class page asks the iPad instead. */
export const source = { get: getFile };
export const events = { ready: () => {}, idle: () => true, failed: () => {} };

export function picture(id) {
  const p = pictures.get(id);
  if (p) return p.img ?? null;
  pictures.set(id, {});
  loadPicture(id).then(() => events.ready(), () => {});
  return null;
}
export async function loadPicture(id) {
  const have = pictures.get(id)?.img;
  if (have) return have;
  const f = await source.get(id);
  if (!f) throw new Error('Picture missing');
  const img = new Image(), url = URL.createObjectURL(new Blob([f.data], { type: f.type }));
  img.src = url;
  await img.decode();
  pictures.set(id, { img });
  return img;
}

let lib;
async function pdfjs() {
  lib ??= import('../vendor/pdfjs/pdf.min.js').then(m => {
    m.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.js', import.meta.url).href;
    return m;
  });
  return lib;
}
export async function openPdf(data) {
  const at = p => new URL(`../vendor/pdfjs/${p}/`, import.meta.url).href;
  // The copy matters: pdf.js hands its data to a worker, which empties the original.
  return (await pdfjs()).getDocument({
    data: new Uint8Array(data.slice(0)), standardFontDataUrl: at('fonts'), wasmUrl: at('wasm'), isEvalSupported: false,
  }).promise;
}
function doc(id) {
  if (!docs.has(id)) {
    // Keep only one or two PDFs open.
    if (docs.size > 1) { const [k, d] = docs.entries().next().value; docs.delete(k); d.then(p => p.loadingTask.destroy(), () => {}); }
    const p = source.get(id).then(f => { if (!f) throw new Error('PDF missing'); return openPdf(f.data); });
    p.catch(() => docs.delete(id));
    docs.set(id, p);
  }
  return docs.get(id);
}

/** Draw one PDF page to a new canvas of the given pixel width. */
export async function renderPdf({ file, n }, width) {
  const page = await (await doc(file)).getPage(n);
  const scale = width / page.getViewport({ scale: 1 }).width, viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
  await page.render({ canvas, viewport, background: '#fff' }).promise;
  return canvas;
}

const queue = [];
let working = false;
/** The best bitmap there is for a PDF page now; a sharper one is prepared if needed. */
export function sheet(pdf, width) {
  const key = `${pdf.file}:${pdf.n}`, have = sheets.get(key);
  // Steps of 1.25 stop small zoom changes from causing new drawings.
  const want = Math.min(3200, Math.ceil(1.25 ** Math.ceil(Math.log(width) / Math.log(1.25))));
  if (have) have.used = performance.now();
  if (!have?.canvas || have.width < want * 0.99) ask(key, pdf, want);
  return have?.canvas ?? null;
}
function ask(key, pdf, width) {
  const i = queue.findIndex(q => q.key === key);
  if (i >= 0) queue.splice(i, 1);
  queue.push({ key, pdf, width });
  if (queue.length > 4) queue.shift();
  if (!working) work();
}
async function work() {
  working = true;
  while (queue.length) {
    // Never compete with the Pencil for time.
    if (!events.idle()) { await new Promise(r => setTimeout(r, 120)); continue; }
    const { key, pdf, width } = queue.pop();
    if (sheets.get(key)?.width >= width * 0.99 || sheets.get(key)?.failed) continue;
    try {
      const canvas = await renderPdf(pdf, width), dark = night.on;
      if (dark) darken(canvas);
      if (dark !== night.on) { release(canvas); ask(key, pdf, width); continue; } // switched meanwhile
      release(sheets.get(key)?.canvas);
      sheets.set(key, { canvas, width, used: performance.now() });
      trim();
      events.ready();
    } catch (e) {
      sheets.set(key, { ...sheets.get(key), failed: true, width: Infinity });
      events.failed(e);
    }
  }
  working = false;
}
const release = c => { if (c) c.width = c.height = 0; }; // hands the memory back at once on iPadOS
function trim() {
  const all = [...sheets].filter(([, s]) => s.canvas).sort((a, b) => b[1].used - a[1].used);
  let total = 0;
  all.forEach(([k, s], i) => {
    total += s.canvas.width * s.canvas.height;
    if (total > budget && i > 1) { release(s.canvas); sheets.delete(k); }
  });
}
/** Forget drawn PDF pages, so that they are drawn afresh. */
export function forgetSheets() {
  for (const s of sheets.values()) release(s.canvas);
  sheets.clear(); queue.length = 0;
}
export function forgetAll() {
  forgetSheets(); pictures.clear();
  for (const d of docs.values()) d.then(p => p.loadingTask.destroy(), () => {});
  docs.clear();
}
