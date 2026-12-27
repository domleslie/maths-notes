// Flattens pages to pictures, and packs them into one PDF for sharing.
import { drawPaper } from './canvas.js';
import { drawItem } from './items.js';
import { loadPicture, renderPdf } from './assets.js';
import { readyFor } from './extras.js';

/** A fingerprint of what is on a page, to tell whether it changed since it was shared. */
export function pagePrint(page) {
  const s = JSON.stringify([page.paper, page.pdf, page.items], (k, v) => (k === 'at' || k === 'open' ? undefined : v));
  let a = 0x811c9dc5, b = 5381;
  for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 0x01000193); b = Math.imul(b, 33) + s.charCodeAt(i) | 0; }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36) + s.length.toString(36);
}
export const shareState = (lesson, page) => {
  const was = lesson.shared[page.id];
  return !was ? 'new' : was === pagePrint(page) ? 'shared' : 'changed';
};

const FOOT = 34; // height of the label under a picture, in page units
/** Draws a page as a picture. A label goes in a strip of its own under the page, never over the writing. */
export async function flatten(page, width, label) {
  const k = width / page.w;
  // Everything must be loaded first: drawing itself cannot wait.
  for (const it of page.items) for (const f of [it.t === 'i' && it.file, it.poster]) if (f) await loadPicture(f).catch(() => {});
  await readyFor(page.items);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width); canvas.height = Math.round((page.h + (label ? FOOT : 0)) * k);
  const c = canvas.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, canvas.width, canvas.height);
  if (page.pdf) {
    const sheet = await renderPdf(page.pdf, canvas.width);
    c.drawImage(sheet, 0, 0, canvas.width, Math.round(page.h * k));
    sheet.width = sheet.height = 0;
  }
  c.scale(k, k);
  c.save(); c.beginPath(); c.rect(0, 0, page.w, page.h); c.clip();
  drawPaper(c, page);
  for (const cover of [false, true]) for (const it of page.items) if ((it.t === 'k') === cover) drawItem(c, it);
  c.restore();
  if (label) {
    c.fillStyle = '#eef1f4'; c.fillRect(0, page.h, page.w, FOOT + 1);
    c.fillStyle = '#3d4a58'; c.font = '600 16px -apple-system, system-ui, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle';
    c.fillText(label, 16, page.h + FOOT / 2, page.w - 32);
  }
  return canvas;
}
const jpeg = (canvas, q) => new Promise((ok, no) => canvas.toBlob(b => (b ? ok(b) : no(new Error('Could not make a picture of the page'))), 'image/jpeg', q));

/** One page for the clipboard, which takes only PNG. */
export async function pagePng(page, label) {
  const canvas = await flatten(page, 1654, label);
  try { return await new Promise((ok, no) => canvas.toBlob(b => (b ? ok(b) : no(new Error('Could not make a picture of the page'))), 'image/png')); }
  finally { canvas.width = canvas.height = 0; }
}

export async function pageImages(pages, step = () => {}, label = () => '') {
  const out = [];
  for (const [i, page] of pages.entries()) {
    step(i);
    const canvas = await flatten(page, 1654, label(page)); // A4 at 200 dots per inch
    out.push({ blob: await jpeg(canvas, 0.86), w: canvas.width, h: canvas.height, page });
    canvas.width = canvas.height = 0;
  }
  return out;
}

export async function makePdf(pages, step) {
  const shots = await pageImages(pages, step), parts = [], at = [];
  let size = 0;
  const put = x => { parts.push(x); size += x.size ?? x.length; };
  const obj = (n, body) => { at[n] = size; put(`${n} 0 obj\n`); for (const b of [].concat(body)) put(b); put('\nendobj\n'); };
  put('%PDF-1.4\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Count ${shots.length} /Kids [${shots.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
  shots.forEach(({ blob, w, h, page }, i) => {
    const n = 3 + i * 3, W = (page.w * 0.75).toFixed(2), H = (page.h * 0.75).toFixed(2), draw = `q ${W} 0 0 ${H} 0 0 cm /P Do Q`;
    obj(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents ${n + 1} 0 R /Resources << /XObject << /P ${n + 2} 0 R >> >> >>`);
    obj(n + 1, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
    obj(n + 2, [`<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${blob.size} >>\nstream\n`, blob, '\nendstream']);
  });
  const count = 3 + shots.length * 3, start = size;
  put(`xref\n0 ${count}\n0000000000 65535 f \n${at.slice(1).map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`);
  put(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
