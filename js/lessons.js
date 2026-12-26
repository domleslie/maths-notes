// Keeps the open lesson saved: only pages that changed are written, and never
// while the Pencil is moving.
import { uid } from './geometry.js';
import * as store from './store.js';

export const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

export function newLesson(details) {
  return { id: uid(), cls: '', topic: '', title: '', date: today(), made: Date.now(), updated: Date.now(), order: [], shared: {}, recordings: [], ...details };
}

export class Keeper {
  constructor(surface, failed) { this.surface = surface; this.failed = failed; this.lesson = null; this.saved = new Map(); this.timer = 0; this.dirty = false; }

  async open(lesson) {
    await this.save(true);
    const pages = await store.getPages(lesson);
    if (!pages.length) throw new Error('No pages');
    this.lesson = lesson;
    this.saved = new Map(pages.map(p => [p.id, p]));
    this.surface.load(pages, lesson.at);
  }
  async create(lesson, pages) {
    lesson.order = pages.map(p => p.id);
    await store.saveLesson(lesson, pages);
    return lesson;
  }
  soon() { this.dirty = true; clearTimeout(this.timer); this.timer = setTimeout(() => this.save(), 600); }

  async save(now = false) {
    clearTimeout(this.timer);
    if (!this.dirty || !this.lesson) return;
    if (!now && !this.surface.idle) { this.soon(); return; }
    this.dirty = false;
    const { lesson, saved } = this, pages = this.surface.pages;
    const changed = pages.filter(p => saved.get(p.id) !== p), here = new Set(pages.map(p => p.id));
    const gone = [...saved.keys()].filter(id => !here.has(id));
    Object.assign(lesson, { order: pages.map(p => p.id), at: this.surface.current ?? 0, updated: Date.now() });
    try {
      await store.saveLesson(lesson, changed, gone);
      if (this.lesson === lesson) { for (const p of changed) saved.set(p.id, p); for (const id of gone) saved.delete(id); }
      this.warned = false;
    } catch (e) {
      this.dirty = true;
      if (!this.warned) this.failed(e);
      this.warned = true;
      this.timer = setTimeout(() => this.save(), 5000);
    }
  }
}
