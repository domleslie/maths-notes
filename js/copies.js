// Copy and paste of writing and pages, within a lesson or from one to another, and copies of whole lessons.
import * as store from './store.js';
import { uid } from './geometry.js';

const FILE_KEYS = ['file', 'poster'];
/** Ids of the stored files (photos, video, PDFs) that some pages or items use. */
function filesOf(pages, items = []) {
  const all = [...items, ...pages.flatMap(p => p.items)];
  return new Set([...pages.map(p => p.pdf?.file), ...all.flatMap(it => FILE_KEYS.map(k => it[k]))].filter(Boolean));
}
/** Files belong to one lesson, so another lesson gets its own copies. Returns old id → new id, without files that are gone. */
async function bring(ids, lessonId) {
  const map = new Map();
  for (const id of ids) {
    const f = await store.getFile(id);
    if (!f) continue;
    if (f.lesson === lessonId) { map.set(id, id); continue; }
    const copy = uid();
    await store.putFile({ ...f, id: copy, lesson: lessonId });
    map.set(id, copy);
  }
  return map;
}
const newItem = (it, map) => ({ ...it, id: uid(), ...Object.fromEntries(FILE_KEYS.filter(k => it[k]).map(k => [k, map.get(it[k])])) });
const whole = (it, map) => FILE_KEYS.every(k => !it[k] || map.has(it[k]));
const newPageFrom = (p, map) => ({ ...p, id: uid(), items: p.items.filter(it => whole(it, map)).map(it => newItem(it, map)), ...(p.pdf && { pdf: { ...p.pdf, file: map.get(p.pdf.file) } }) });

async function pagesInto(pages, lessonId) {
  const map = await bring(filesOf(pages), lessonId);
  return pages.filter(p => !p.pdf || map.has(p.pdf.file)).map(p => newPageFrom(p, map));
}

/** What was copied last: { items } or { pages }. Kept on the device, so it survives closing the app. */
export const clip = {
  now: null,
  async load() { this.now = await store.getClip() ?? null; },
  set(what) { this.now = what; return store.putClip(what); },
  async items(lessonId) {
    const { items } = this.now, map = await bring(filesOf([], items), lessonId);
    return items.filter(it => whole(it, map)).map(it => ({ ...newItem(it, map), at: Date.now() }));
  },
  pages(lessonId) { return pagesInto(this.now.pages, lessonId); },
};

/** A new lesson holding copies of another's pages. `lesson` is the record to use, with an id of its own. */
export async function copyLesson(from, lesson) {
  const pages = await pagesInto(await store.getPages(from), lesson.id);
  lesson.order = pages.map(p => p.id);
  if (from.thumb) lesson.thumb = from.thumb;
  await store.saveLesson(lesson, pages);
  return lesson;
}
