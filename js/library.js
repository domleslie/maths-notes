// The lesson list: classes down the side, topics as headings, newest lessons first.
import { $, make, toast } from './ui.js';
import * as store from './store.js';
import { newLesson, today } from './lessons.js';
import { newPage } from './canvas.js';
import { openPdf } from './assets.js';
import { uid } from './geometry.js';
import { paperPicker } from './paper.js';
import { searchPage } from './reader.js';
import { makeBackup, restoreBackup } from './backup.js';

const day = iso => new Date(iso + 'T12:00').toLocaleDateString('en-ZA', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const byName = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

export function pickFile(accept, then, capture) {
  const input = make('input', { type: 'file', accept, ...(capture && { capture }) });
  input.addEventListener('change', () => input.files[0] && then(input.files[0]));
  input.click();
}

export async function pdfPages(file, lessonId) {
  const data = await file.arrayBuffer(), id = uid();
  let doc;
  try { doc = await openPdf(data); } catch (e) {
    throw new Error(e?.name === 'PasswordException' ? 'This PDF has a password. Save a copy without one first.' : 'This PDF could not be opened.');
  }
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const v = (await doc.getPage(n)).getViewport({ scale: 1 });
    // Upright pages become A4 wide, landscape pages A4 landscape wide.
    const w = v.width > v.height ? 1123 : 794;
    pages.push({ ...newPage('blank'), w, h: Math.round(v.height * w / v.width), pdf: { file: id, n } });
  }
  doc.loadingTask.destroy();
  await store.putFile({ id, lesson: lessonId, type: 'application/pdf', name: file.name, data });
  return pages;
}

/** hooks: { open(lesson), create(lesson, pages), current(), closed(id), paper(), found(pageId, boxes) } */
export class Library {
  constructor(hooks) { this.hooks = hooks; this.cls = localStorage.getItem('class'); this.query = ''; }

  async show() {
    this.list = await store.lessons();
    this.words = null; this.ink = new Map();
    $('library').hidden = false;
    this.draw();
  }
  hide() { $('library').hidden = true; $('sheet').hidden = true; }

  draw() {
    const classes = [...new Set(this.list.map(l => l.cls))].sort(byName);
    if (this.cls !== null && !classes.includes(this.cls)) this.cls = null;
    const side = (name, value, n) => make('button', {
      className: 'side', 'aria-pressed': this.cls === value,
      tap: () => { this.cls = value; value === null ? localStorage.removeItem('class') : localStorage.setItem('class', value); this.draw(); },
    }, make('span', { textContent: name }), make('small', { textContent: n }));
    const search = make('input', { type: 'search', placeholder: 'Search lessons', value: this.query, 'aria-label': 'Search lessons' });
    search.addEventListener('input', () => { this.query = search.value; this.drawList(); this.searchInk(); });
    $('library').replaceChildren(
      make('nav', { 'aria-label': 'Classes' }, make('h1', { textContent: 'Maths Notes' }),
        side('All lessons', null, this.list.length),
        ...classes.map(c => side(c || 'No class', c, this.list.filter(l => l.cls === c).length)),
        make('div', { className: 'foot' },
          make('button', { textContent: 'Back up lessons', tap: () => this.backup(), disabled: !this.list.length }),
          make('button', { textContent: 'Restore a backup', tap: () => this.restore() }))),
      make('section', {}, make('div', { className: 'top' }, search,
        make('button', { className: 'plain', tap: () => pickFile('application/pdf,.pdf', f => this.form(null, f)) }, 'Open PDF'),
        make('button', { className: 'main', tap: () => this.form() }, 'New lesson')),
      make('div', { id: 'lessons' })),
    );
    this.drawList();
  }

  drawList() {
    const q = this.query.trim().toLowerCase();
    const match = l => !q || q.split(/\s+/).every(w => `${l.cls} ${l.topic} ${l.title} ${l.date} ${day(l.date)} ${l.typed ?? ''}`.toLowerCase().includes(w));
    // While searching, look in every class.
    const found = this.list.filter(l => (q ? match(l) || this.ink.has(l.id) : this.cls === null || l.cls === this.cls));
    const groups = new Map();
    for (const l of found.sort((a, b) => byName(b.date, a.date) || b.made - a.made)) {
      const k = JSON.stringify([this.cls === null || q ? l.cls : '', l.topic]);
      groups.set(k, [...(groups.get(k) ?? []), l]);
    }
    const out = [];
    for (const [k, ls] of [...groups].sort(([a], [b]) => { const [c, t] = JSON.parse(a), [d, u] = JSON.parse(b); return byName(c, d) || byName(t, u); })) {
      const [cls, topic] = JSON.parse(k);
      out.push(make('h2', { textContent: [cls, topic || 'No topic'].filter(Boolean).join(' · ') }), make('div', { className: 'cards' }, ...ls.map(l => this.card(l))));
    }
    if (!out.length) {
      out.push(make('p', { className: 'empty', textContent: q ? 'Nothing matches that search.' : 'No lessons yet. Tap New lesson for blank pages, or Open PDF to write on a worksheet.' }));
    }
    $('lessons').replaceChildren(...out);
  }

  card(l) {
    const pages = l.order.length;
    return make('div', { className: 'card' },
      make('button', { className: 'open', tap: () => this.open(l, this.query.trim() && this.ink.get(l.id)) },
        l.thumb ? make('img', { src: l.thumb, alt: '' }) : make('span', { className: 'blank' }),
        make('b', { textContent: l.title || l.topic || 'Lesson' }),
        make('small', { textContent: `${day(l.date)} · ${pages} ${pages === 1 ? 'page' : 'pages'}` }),
        this.query.trim() && this.ink.has(l.id) ? make('small', { className: 'hit', textContent: `In your writing, page ${l.order.indexOf(this.ink.get(l.id).page) + 1}` }) : null),
      make('button', { className: 'dots', 'aria-label': 'Change or delete', textContent: '⋯', tap: () => this.form(l) }));
  }
  /** More pages have been read: look again if a search is showing. */
  wordsChanged() { this.words = null; if ($('lessons') && this.query.trim()) this.searchInk(); }

  /** Looks through handwriting a little at a time, so typing in the search box stays quick. */
  async searchInk() {
    const query = this.query.trim(), run = this.run = (this.run ?? 0) + 1;
    this.ink = new Map();
    if (query.length < 2) return;
    await new Promise(r => setTimeout(r, 250));
    if (run !== this.run) return;
    try {
      const look = await searchPage(), words = this.words ??= await store.allWords();
      const hits = new Map(), at = new Map(this.list.flatMap(l => l.order.map(p => [`${l.id}/${p}`, [l.id, p]])));
      let t = performance.now();
      for (const [key, w] of words) {
        if (!at.has(key)) continue; // a page that has since been deleted
        const { score, boxes } = look(w.index, query), [lesson, page] = at.get(key);
        if (score > (hits.get(lesson)?.score ?? 0)) hits.set(lesson, { score, boxes, page });
        if (performance.now() - t > 20) { await new Promise(r => setTimeout(r)); if (run !== this.run) return; t = performance.now(); }
      }
      if (run !== this.run) return;
      this.ink = hits;
      if (hits.size) this.drawList();
    } catch { /* searching titles still works */ }
  }

  async open(l, hit) {
    try { await this.hooks.open(l); this.hide(); if (hit) this.hooks.found(hit.page, hit.boxes); } catch { toast('This lesson could not be opened.'); }
  }

  /** New lesson, new lesson from a PDF, or changing the details of one. */
  form(lesson, file) {
    const start = lesson ?? { cls: this.cls ?? '', topic: '', title: file ? file.name.replace(/\.pdf$/i, '') : '', date: today() };
    const names = k => [...new Set(this.list.map(l => l[k]).filter(Boolean))].sort(byName);
    const input = (k, label, props) => {
      const el = make('input', { value: start[k], autocomplete: 'off', 'aria-label': label, ...props });
      const known = k === 'cls' || k === 'topic' ? names(k) : [];
      const chips = make('div', { className: 'chips' }, ...known.slice(0, 12).map(n => make('button', { type: 'button', textContent: n, tap: () => { el.value = n; } })));
      return { el, row: make('label', { className: 'line' }, label, el), chips: known.length ? chips : null };
    };
    const f = { cls: input('cls', 'Class', { placeholder: 'Grade 10A' }), topic: input('topic', 'Topic', { placeholder: 'Quadratics' }), title: input('title', 'Title', { placeholder: 'Optional' }), date: input('date', 'Date', { type: 'date' }) };
    const value = () => ({ cls: f.cls.el.value.trim(), topic: f.topic.el.value.trim(), title: f.title.el.value.trim(), date: f.date.el.value || today() });
    let paper = this.hooks.paper();
    const papers = make('div', {}), pick = v => { paper = v; papers.replaceChildren(paperPicker(v, pick)); };
    pick(paper);
    const go = make('button', { className: 'main', textContent: lesson ? 'Save' : 'Create', tap: async () => {
      go.disabled = true;
      try {
        if (lesson) {
          const open = this.hooks.current(), target = open?.id === lesson.id ? open : lesson;
          Object.assign(target, value(), { updated: Date.now() });
          await store.putLesson(target);
          close(); this.show();
        } else {
          if (file) go.textContent = 'Opening…';
          const l = newLesson(value());
          const pages = file ? await pdfPages(file, l.id) : [newPage(paper)];
          await this.hooks.create(l, pages);
          close(); await this.open(l);
        }
      } catch (e) { toast(e.message || 'That did not work.', 5000); go.disabled = false; go.textContent = lesson ? 'Save' : 'Create'; }
    } });
    let sure = false;
    const remove = lesson && make('button', { className: 'danger', textContent: 'Delete lesson', tap: async () => {
      if (!sure) { sure = true; remove.textContent = 'Delete for good?'; return; }
      await store.dropLesson(lesson.id); this.hooks.closed(lesson.id);
      close(); this.show();
    } });
    const close = sheet(lesson ? 'Lesson details' : file ? 'Open PDF' : 'New lesson', [
      f.cls.row, f.cls.chips, f.topic.row, f.topic.chips, f.title.row, f.date.row,
      lesson || file ? null : make('div', { className: 'line top' }, 'Paper', papers),
    ], [remove, go]);
  }

  async backup() {
    toast('Preparing the backup…', 60000);
    let blob;
    try { blob = await makeBackup(this.list); } catch { toast('The backup could not be made.'); return; }
    $('toast').hidden = true;
    const file = new File([blob], `Maths Notes ${today()}.mathsnotes`, { type: 'application/octet-stream' });
    const close = sheet('Backup ready', [make('p', { textContent: `${this.list.length} ${this.list.length === 1 ? 'lesson' : 'lessons'}, ${size(blob.size)}. Save it somewhere off this iPad, such as OneDrive or iCloud Drive.` })],
      [make('button', { className: 'main', textContent: 'Save backup', tap: async () => { if (await sendFiles([file])) { localStorage.setItem('backup', Date.now()); close(); } } })]);
  }
  restore() {
    pickFile('', async file => {
      try {
        const { added, kept } = await restoreBackup(file);
        toast(`${added} restored${kept ? `, ${kept} already up to date` : ''}.`);
      } catch (e) { toast(e instanceof SyntaxError ? 'The backup file is damaged.' : e.message, 5000); }
      this.show();
    });
  }
}
const size = b => (b > 1e6 ? `${(b / 1e6).toFixed(b > 1e7 ? 0 : 1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);

/** Opens the iPad share sheet, or downloads where there is none. True if it went through. */
export async function sendFiles(files) {
  if (navigator.canShare?.({ files })) {
    try { await navigator.share({ files }); return true; } catch (e) {
      if (e.name === 'AbortError') return false;
      toast('Sharing did not open. Tap the button again.'); return false;
    }
  }
  for (const f of files) {
    const a = make('a', { href: URL.createObjectURL(f), download: f.name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  return true;
}

/** A small window in the middle of the screen. Returns a function that closes it. */
export function sheet(title, body, buttons = []) {
  const close = () => { document.activeElement?.blur?.(); $('sheet').hidden = true; $('sheet').replaceChildren(); };
  $('sheet').replaceChildren(make('div', { className: 'panel', role: 'dialog', 'aria-label': title },
    make('header', {}, make('h2', { textContent: title }), make('button', { 'aria-label': 'Close', textContent: '×', tap: close })),
    ...body.filter(Boolean), make('footer', {}, ...buttons.filter(Boolean))));
  $('sheet').hidden = false;
  return close;
}
