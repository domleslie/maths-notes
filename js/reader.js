// Connects the handwriting recogniser to the app: reading a selection, and
// quietly indexing pages so lessons can be searched by what was written.
import { getPages, getWords, lessons, putWords } from './store.js';
import { pagePrint } from './export.js';
import { parseFormula } from './formula.js';

const STORE = 'recogniser-7'; // change when anything in js/recognise/ changes, and READER in sw.js with it
const READ = 2; // raise to have every lesson looked at again for search
const home = new URL('./recognise/', import.meta.url);
let lib;
const load = () => (lib ??= import('./recognise/index.js').catch(e => { lib = null; throw e; }));

export const prepare = () => load().then(R => R.prepare('maths')).catch(() => {});
export const readMaths = async strokes => (await load()).recogniseMaths(strokes, parseFormula);
export const readWorking = async strokes => (await load()).checkWorking(strokes);
export const writingText = async strokes => (await load()).writingText(strokes);
export const searchPage = async () => (await load()).searchPage;

/** After the app is open and quiet, keep the recogniser's 23 MB on the device for offline use. */
export async function keepOffline(idle) {
  if (!('caches' in window) || !navigator.onLine) return;
  const { FILES } = await load(), cache = await caches.open(STORE);
  for (const f of FILES) {
    const url = new URL(f, home).href;
    while (!idle()) await new Promise(r => setTimeout(r, 1000));
    if (!await cache.match(url)) { const r = await fetch(`${url}?v=${STORE}`, { cache: 'no-cache' }); if (r.ok) await cache.put(url, r); else return; }
  }
  for (const k of await caches.keys()) if (k.startsWith('recogniser-') && k !== STORE) await caches.delete(k);
}

/**
 * Indexes handwriting one page at a time, when the Pencil has been still for a while: the open lesson first,
 * then any other lesson that changed since it was last read (left too soon, restored, or from an older version).
 */
export class Indexer {
  constructor(surface, lesson, changed) {
    Object.assign(this, { surface, lesson, changed, done: new WeakSet(), queue: [], tried: new Set() });
    setInterval(() => this.step(), 3000);
  }
  async step() {
    const { surface } = this, lesson = this.lesson();
    if (this.busy || !lesson || document.hidden || performance.now() - surface.lastPen < 5000) return;
    this.busy = true;
    const page = surface.pages.find(p => !this.done.has(p));
    try {
      if (page) { await this.read(lesson.id, page); this.done.add(page); } else await this.others(lesson.id);
      this.failures = 0;
    } catch { this.queue = []; if ((this.failures = (this.failures ?? 0) + 1) > 2 && page) this.done.add(page); } finally { this.busy = false; }
  }
  /** Returns true if the page had to be read. */
  async read(lessonId, page) {
    const ink = page.items.filter(it => it.t === 's' && it.tool !== 'hl' && !it.poly), key = `${lessonId}/${page.id}`;
    const print = pagePrint({ items: ink }), old = await getWords(key);
    if (old?.print === print || !(ink.length || old)) return false;
    const { index } = ink.length ? await (await load()).recogniseWords(ink) : { index: { lines: [] } };
    await putWords(key, { print, index });
    this.changed();
    return true;
  }
  /** Reads one waiting page of a lesson that is not open. `lessonId/` holds the time up to which a lesson was read. */
  async others(openId) {
    if (!this.queue.length) {
      for (const l of await lessons()) {
        const stamp = `${l.id} ${l.updated}`;
        if (l.id === openId || this.tried.has(stamp)) continue;
        this.tried.add(stamp);
        if ((await getWords(`${l.id}/`))?.seen === `${READ} ${l.updated}`) continue;
        this.queue = (await getPages(l)).map(page => [l.id, page]);
        this.queue.push([l.id, null, `${READ} ${l.updated}`]);
        break;
      }
    }
    while (this.queue.length) {
      const [id, page, seen] = this.queue.shift();
      if (id === openId) { this.queue = []; return; } // opened meanwhile, so it is read as the open lesson
      if (!page) await putWords(`${id}/`, { seen });
      else if (await this.read(id, page)) return;
    }
  }
}
