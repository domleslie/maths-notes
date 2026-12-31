// Sends the lesson to the class page on the Mac (js/class.js) while the iPad keeps its tools.
//
// Nothing here is called by the Pencil. A few times a second it compares the pages with what the Mac already has
// (pages and items are never changed in place, so that is a comparison of references) and sends the difference.
// If the connection is slow it sends less often, and the Mac still ends up with the same pages.
import { Link } from './link.js';
import { getFile } from './store.js';
import { placeGraph } from './graph.js';
import { night } from './dark.js';

const TICK = 40, FULL = 200000; // ms between looks; bytes that may wait to be sent
const ROOM = 60000;             // numbers and letters sent at once, so that a full page is spread over several looks
const CHUNK = 16384;
const round = v => Math.round(v * 100) / 100;
const weight = it => 40 + (it.pts?.length ?? 60);

export class Cast {
  /** look: () => { surface, lens, instruments, open } as they are now. state: called when the connection changes. */
  constructor(look, state) {
    this.look = look;
    this.link = new Link('pad', { state, open: () => this.fresh(), message: m => this.asked(m) });
    this.queue = [];
  }
  start(code) { this.link.start(code); }
  stop() { clearInterval(this.clock); if (this.link.connected) try { this.link.send({ bye: true }); } catch { /* it has gone already */ } setTimeout(() => this.link.stop(), 60); }

  /** A new connection: the Mac may know nothing yet. */
  fresh() {
    this.sent = new Map(); this.order = ''; this.pages = null; this.act = null; this.was = {}; this.shone = 0; this.held = false;
    this.queue = [];
    clearInterval(this.clock);
    this.clock = setInterval(() => { if (!this.link.connected) { clearInterval(this.clock); return; } try { this.tick(); } catch (e) { console.warn(e); } }, TICK);
  }

  tick() {
    const now = this.look(), { surface } = now;
    this.pump(surface.idle);
    if (!now.open || this.link.live.bufferedAmount > FULL) return;
    const m = {};
    this.heads(surface, m);
    this.items(surface, m);
    this.live(now, m);
    this.laser(surface, m);
    this.rest(now, m);
    for (const k in m) { this.link.send(m); break; }
  }
  /** Sends a value only when it differs from the last time. */
  put(m, k, v) { const s = JSON.stringify(v ?? null); if (this.was[k] !== s) { this.was[k] = s; m[k] = v ?? null; } }

  heads({ pages }, m) {
    if (pages === this.pages) return;
    this.pages = pages;
    const heads = [];
    for (const p of pages) {
      let have = this.sent.get(p.id);
      if (have?.page === p) continue;
      const { items, ...rest } = p, head = JSON.stringify(rest);
      if (!have) this.sent.set(p.id, have = { items: [] });
      if (have.head !== head) { have.head = head; heads.push(rest); }
      have.page = p;
    }
    if (heads.length) m.heads = heads;
    const ids = pages.map(p => p.id), order = ids.join();
    if (order !== this.order) {
      this.order = order; m.order = ids;
      const here = new Set(ids);
      for (const id of this.sent.keys()) if (!here.has(id)) this.sent.delete(id);
    }
  }

  items(surface, m) {
    const { pages, act } = surface, at = surface.current ?? 0;
    // While something is rubbed out, the page as it is so far is with the eraser.
    const now = i => (act?.items && act.page === i ? act.items : pages[i].items);
    let room = ROOM;
    const look = i => {
      const have = this.sent.get(pages[i]?.id);
      if (!have || room <= 0) return;
      const next = now(i), old = have.items;
      if (next === old) return;
      let a = 0, b = 0;
      while (a < old.length && a < next.length && old[a] === next[a]) a++;
      while (b < old.length - a && b < next.length - a && old[old.length - 1 - b] === next[next.length - 1 - b]) b++;
      const known = new Set(old.slice(a, old.length - b)), put = [];
      let k = a;
      for (; k < next.length - b && room > 0; k++) { const it = next[k]; if (known.has(it)) { put.push(it.id); room -= 10; } else { put.push(it); room -= weight(it); } }
      const done = k === next.length - b;
      (m.put ??= []).push([pages[i].id, a, done ? old.length - a - b : 0, put]);
      have.items = done ? next : [...next.slice(0, k), ...old.slice(a)];
    };
    look(at); look(at - 1); look(at + 1);
    if (act) look(act.page);
    // The pages further away go when the Pencil rests.
    if (surface.idle) for (let i = 0; i < pages.length && room > ROOM / 2; i++) look(i);
    else if (this.pages) for (let i = 0; i < pages.length; i++) if (this.sent.get(pages[i].id)?.items.length && Math.abs(i - at) > 1) look(i);
  }

  /** What is being written or drawn this moment. */
  live({ surface, lens }, m) {
    const s = lens?.act ? lens : surface, { act } = s;
    let id = act && s.pages[act.page]?.id;
    if (act?.kind === 'ink' && act.pts?.length > 3 && !act.done) {
      if (act !== this.act) { this.act = act; this.n = 0; this.snap = null; m.ink = { p: id, tool: act.tool, c: act.c, ...act.look }; }
      if (act.snap) {
        if (act.snap.pts !== this.snap) { this.snap = act.snap.pts; m.snap = { pts: act.snap.pts.map(round), poly: act.snap.poly }; }
      } else if (act.pts.length > this.n) { m.more = act.pts.slice(this.n).map(round); this.n = act.pts.length; }
    } else if (this.act) { this.act = null; m.ink = null; }
    let ghost = null;
    if (act?.kind === 'shape') ghost = s.shapeOf(act);
    else if (act?.kind === 'edge') ghost = s.edgeLine(act);
    else if (act?.kind === 'cover') ghost = s.coverOf(act);
    else if (act?.kind === 'graph' && Math.hypot(act.to[0] - act.from[0], act.to[1] - act.from[1]) >= 30) ghost = placeGraph(s.opts.graph, act.from, act.to);
    if (ghost) ghost = { ...ghost, id: 'ghost' };
    this.put(m, 'ghost', ghost && [id, ghost]);
    this.put(m, 'lift', act?.kind === 'move' && act.lift && s.sel ? [s.sel.page, [...s.sel.ids], s.moveOf(act)] : null);
  }

  laser(surface, m) {
    const held = surface.act?.kind === 'laser', fresh = [];
    let newest = this.shone;
    for (const t of surface.laser ?? []) {
      const add = t.filter(p => p[2] > this.shone);
      if (add.length) { fresh.push([t[0][2] <= this.shone, ...add.flatMap(p => [round(p[0]), round(p[1])])]); newest = Math.max(newest, add.at(-1)[2]); }
    }
    this.shone = newest;
    if (fresh.length || held !== this.held) m.laser = { p: surface.pages[surface.laserPage]?.id, held, add: fresh };
    this.held = held;
  }

  /** Where the iPad is looking, instruments, timer and the like. */
  rest({ surface, instruments }, m) {
    const s = surface, a = s.toDoc(s.pad[0], s.inset), b = s.toDoc(s.W - s.pad[1], s.H - s.foot);
    this.put(m, 'view', [...a, ...b].map(round));
    const q = instruments;
    this.put(m, 'tool', q?.kind ? { kind: q.kind, a: q.a, r: q.r, note: q.note, at: s.toDoc(q.x, q.y).map(round), k: s.view.s } : null);
    this.put(m, 'dark', night.on);
    this.put(m, 'replay', s.replay);
    const box = document.getElementById('timer');
    this.put(m, 'timer', box.hidden ? null : { text: box.querySelector('output')?.textContent, over: box.classList.contains('over') });
  }

  // ---------- pictures and PDF files, sent when the Mac asks ----------

  asked(m) { if (m.file) this.queue.push({ id: m.file }); }
  pump(idle) {
    const job = this.queue[0], { files } = this.link;
    if (!job) return;
    if (!job.data) {
      if (job.asked) return;
      job.asked = true;
      getFile(job.id).then(f => { job.data = new Uint8Array(f?.data ?? 0); job.at = 0; files.send(JSON.stringify({ id: job.id, type: f?.type, size: job.data.length, missing: !f })); })
        .catch(() => { this.queue = this.queue.filter(q => q !== job); });
      return;
    }
    // Full speed while the Pencil rests, a trickle while it writes.
    const limit = idle ? 16 : files.bufferedAmount ? 0 : 1;
    for (let i = 0; i < limit && job.at < job.data.length && files.bufferedAmount < CHUNK * 16; i++) { files.send(job.data.slice(job.at, job.at + CHUNK)); job.at += CHUNK; }
    if (job.at >= job.data.length) this.queue.shift();
  }
}
