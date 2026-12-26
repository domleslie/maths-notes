// Text, photos, video, sound and the class timer.
import { $, make, toast } from './ui.js';
import { uid } from './geometry.js';
import { getFile, putFile } from './store.js';
import { pickFile, sheet } from './library.js';
import { LINE, textHeight } from './items.js';

const toBlob = (canvas, type, q) => new Promise((ok, no) => canvas.toBlob(b => (b ? ok(b) : no(new Error('No picture'))), type, q));

export class Media {
  /** hooks: { surface, lesson(), changed(), colour() } */
  constructor(hooks) { this.h = hooks; }
  get s() { return this.h.surface; }

  /** Puts a box of the given shape in the middle of what is showing. */
  place(item, w, h) {
    const s = this.s, i = s.current ?? 0, p = s.pages[i], k = Math.min(1, (p.w - 40) / w, (p.h - 40) / h);
    w *= k; h *= k;
    const [cx, cy] = s.toPage(i, s.W / 2, (s.H + s.inset) / 2);
    const it = { id: uid(), ...item, x: Math.max(20, Math.min(p.w - w - 20, cx - w / 2)), y: Math.max(20, Math.min(p.h - h - 20, cy - h / 2)), w, h };
    s.addItem(i, it); s.redraw();
    s.opts.tool = 'lasso'; // so it can be moved straight away
    s.select({ page: p.id, ids: new Set([it.id]) });
    return it;
  }
  async store(blob, name) {
    const id = uid();
    await putFile({ id, lesson: this.h.lesson().id, type: blob.type, name, data: await blob.arrayBuffer() });
    return id;
  }

  photo() {
    pickFile('image/*', async file => {
      try {
        const img = new Image(), url = URL.createObjectURL(file);
        img.src = url; await img.decode();
        const k = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        const clear = /png|gif|webp|svg/.test(file.type); // may be see-through
        const id = await this.store(await toBlob(c, clear ? 'image/png' : 'image/jpeg', 0.88), file.name);
        const show = Math.min(1, 460 / Math.max(c.width, c.height));
        this.place({ t: 'i', file: id }, c.width * show, c.height * show);
      } catch { toast('That picture could not be added.'); }
    });
  }

  video() {
    pickFile('video/*', async file => {
      toast('Adding the video…', 60000);
      try {
        const { poster, w, h } = await this.firstFrame(file);
        const item = { t: 'v', file: await this.store(file, file.name) };
        if (poster) item.poster = await this.store(poster, 'poster');
        this.place(item, 440, 440 * h / w);
        $('toast').hidden = true;
      } catch (e) { toast(e?.name === 'QuotaExceededError' ? 'There is not enough space on the iPad for this video.' : 'That video could not be added.'); }
    });
  }
  async firstFrame(file) {
    const v = make('video', { muted: true, playsInline: true, preload: 'auto' }), url = URL.createObjectURL(file);
    try {
      const ready = new Promise((ok, no) => { v.onseeked = ok; v.onerror = no; v.onloadeddata = () => { v.currentTime = Math.min(0.5, (v.duration || 1) / 2); }; setTimeout(no, 6000); });
      v.src = url; v.load();
      await ready;
      const c = document.createElement('canvas'), k = Math.min(1, 900 / v.videoWidth);
      c.width = v.videoWidth * k; c.height = v.videoHeight * k;
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      return { poster: await toBlob(c, 'image/jpeg', 0.8), w: v.videoWidth, h: v.videoHeight };
    } catch { return { poster: null, w: v.videoWidth || 16, h: v.videoHeight || 9 }; } finally { URL.revokeObjectURL(url); }
  }

  youtube() {
    const input = make('input', { type: 'url', placeholder: 'https://youtu.be/…', 'aria-label': 'YouTube link' });
    const close = sheet('Add a YouTube video', [make('label', { className: 'line' }, 'Link', input)], [
      make('button', { className: 'main', textContent: 'Add', tap: () => {
        const id = /(?:youtu\.be\/|[?&]v=|\/(?:embed|shorts|live)\/)([\w-]{11})/.exec(input.value)?.[1];
        if (!id) { toast('That does not look like a YouTube link.'); return; }
        close(); this.place({ t: 'v', yt: id }, 440, 247.5);
      } })]);
    input.focus();
  }

  async play(v) {
    const box = $('player'), close = () => { box.hidden = true; box.replaceChildren(); if (url) URL.revokeObjectURL(url); };
    let url, screen;
    if (v.yt) {
      if (!navigator.onLine) { toast('YouTube videos need internet.'); return; }
      screen = make('iframe', { src: `https://www.youtube-nocookie.com/embed/${v.yt}?autoplay=1&playsinline=1&rel=0`, allow: 'autoplay; fullscreen; picture-in-picture', allowFullscreen: true, title: 'YouTube video', referrerPolicy: 'strict-origin-when-cross-origin' });
    } else {
      const f = await getFile(v.file);
      if (!f) { toast('This video is missing.'); return; }
      url = URL.createObjectURL(new Blob([f.data], { type: f.type }));
      screen = make('video', { src: url, controls: true, playsInline: true, autoplay: true });
    }
    screen.style.aspectRatio = `${v.w} / ${v.h}`;
    screen.style.setProperty('--shape', v.w / v.h);
    box.replaceChildren(screen, make('button', { textContent: 'Close video', tap: close }));
    box.hidden = false;
  }

  /** Type into a box on the page. With an item, changes that one. */
  text(item) {
    const s = this.s, size = item?.size ?? 20, w = item?.w ?? 360;
    const i = item ? s.pages.findIndex(p => p.items.some(q => q.id === item.id)) : s.current ?? 0;
    const [cx, cy] = s.toPage(i, s.W / 2, s.inset + 120);
    const x = item?.x ?? Math.max(20, Math.min(s.pages[i].w - w - 20, cx - w / 2)), y = item?.y ?? Math.max(20, cy);
    const k = s.view.s, area = make('textarea', { value: item?.text ?? '', placeholder: 'Type here', 'aria-label': 'Text' });
    Object.assign(area.style, {
      left: `${s.view.x + (s.left(i) + x) * k}px`, top: `${Math.max(s.inset + 6, s.view.y + (s.tops[i] + y) * k)}px`,
      width: `${w * k}px`, font: `${size * k}px/${LINE} -apple-system, system-ui, sans-serif`, color: item?.c ?? this.h.colour(),
    });
    const grow = () => { area.style.height = 'auto'; area.style.height = `${Math.max(area.scrollHeight, size * k * LINE)}px`; };
    area.addEventListener('input', grow);
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      const text = area.value.trimEnd();
      area.remove();
      if (item) {
        if (text !== item.text) s.commit(s.withItems(i, s.pages[i].items.flatMap(q => (q.id !== item.id ? [q] : text ? [{ ...q, text, h: textHeight(text, q.w, q.size) }] : []))));
      } else if (text) s.addItem(i, { id: uid(), t: 'x', text, c: this.h.colour(), size, x, y, w, h: textHeight(text, w, size) });
      s.select(null); s.redraw();
    };
    area.addEventListener('blur', finish);
    document.body.append(area); grow(); area.focus();
  }

  // ---------- sound ----------

  async record() {
    if (this.recorder) { this.recorder.stop(); return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { toast('Allow the microphone to record sound.'); return; }
    const type = ['audio/mp4', 'audio/webm'].find(t => MediaRecorder.isTypeSupported(t));
    const rec = this.recorder = new MediaRecorder(stream, { ...(type && { mimeType: type }), audioBitsPerSecond: 64000 });
    const lesson = this.h.lesson(), chunks = [], start = Date.now();
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    rec.onstop = async () => {
      this.recorder = null; clearInterval(tick); stream.getTracks().forEach(t => t.stop()); $('sound').hidden = true;
      const length = Date.now() - start, id = uid(), blob = new Blob(chunks, { type: rec.mimeType });
      try {
        await putFile({ id, lesson: lesson.id, type: blob.type, name: 'recording', data: await blob.arrayBuffer() });
        lesson.recordings.push({ id: uid(), file: id, start, length });
        await this.h.changed(lesson);
        toast('Recording saved with this lesson.');
      } catch { toast('The recording could not be saved.'); }
    };
    rec.start(1000);
    const clock = make('span', { textContent: '0:00' });
    $('sound').replaceChildren(make('i', { className: 'rec' }), clock, make('button', { textContent: 'Stop', tap: () => rec.stop() }));
    $('sound').hidden = false;
    const tick = setInterval(() => (clock.textContent = mmss((Date.now() - start) / 1000)), 500);
  }
  stopAll() { this.recorder?.stop(); this.closeSound?.(); $('player').hidden = true; $('player').replaceChildren(); }

  /** Plays a recording; ink written later than the sound has reached is faint. */
  async listen(r) {
    this.closeSound?.();
    const f = await getFile(r.file);
    if (!f) { toast('This recording is missing.'); return; }
    const url = URL.createObjectURL(new Blob([f.data], { type: f.type })), audio = new Audio(url), s = this.s;
    const bar = make('input', { type: 'range', min: 0, max: r.length / 1000, step: 0.1, value: 0, 'aria-label': 'Position' });
    const clock = make('span', { textContent: `0:00 / ${mmss(r.length / 1000)}` });
    const play = make('button', { textContent: 'Pause', tap: () => (audio.paused ? audio.play() : audio.pause()) });
    let frame;
    const show = () => {
      s.replay = { now: r.start + audio.currentTime * 1000, to: r.start + r.length }; s.later();
      if (document.activeElement !== bar) bar.value = audio.currentTime;
      clock.textContent = `${mmss(audio.currentTime)} / ${mmss(r.length / 1000)}`;
    };
    const run = () => { show(); frame = setTimeout(run, 200); };
    audio.onplay = () => { play.textContent = 'Pause'; clearTimeout(frame); run(); };
    audio.onpause = () => { play.textContent = 'Play'; clearTimeout(frame); show(); };
    bar.addEventListener('input', () => { audio.currentTime = +bar.value; show(); });
    this.closeSound = () => { audio.pause(); audio.onpause = null; clearTimeout(frame); URL.revokeObjectURL(url); s.replay = null; s.later(); $('sound').hidden = true; this.closeSound = null; };
    $('sound').replaceChildren(play, bar, clock, make('button', { textContent: 'Close', tap: () => this.closeSound?.() }));
    $('sound').hidden = false;
    audio.play().catch(() => { play.textContent = 'Play'; show(); });
  }
}
export const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

// ---------- class timer ----------

let ticking = 0;
export function timer() {
  const box = $('timer');
  let left = 300, end = 0, sound;
  clearInterval(ticking);
  const face = make('output', { textContent: mmss(left) });
  const draw = () => { face.textContent = mmss(Math.ceil(left)); };
  const pick = m => { stop(); left = m * 60; box.classList.remove('over'); draw(); };
  const stop = () => { clearInterval(ticking); ticking = 0; go.textContent = 'Start'; };
  const start = () => {
    if (left <= 0) left = 300;
    box.classList.remove('over');
    sound ??= new (window.AudioContext || window.webkitAudioContext)(); sound.resume(); // must begin from a tap
    end = Date.now() + left * 1000; go.textContent = 'Pause';
    ticking = setInterval(() => {
      left = Math.max(0, (end - Date.now()) / 1000); draw();
      if (left > 0) return;
      stop(); box.classList.add('over');
      for (const [i, f] of [660, 880, 660, 880].entries()) {
        const o = sound.createOscillator(), g = sound.createGain(), t = sound.currentTime + i * 0.28;
        o.frequency.value = f; g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
        o.connect(g).connect(sound.destination); o.start(t); o.stop(t + 0.27);
      }
    }, 200);
  };
  const go = make('button', { className: 'main', textContent: 'Start', tap: () => (ticking ? stop() : start()) });
  box.replaceChildren(
    make('button', { className: 'x', 'aria-label': 'Close timer', textContent: '×', tap: () => { stop(); box.hidden = true; } }), face,
    make('div', { className: 'seg' }, ...[1, 2, 5, 10, 20].map(m => make('button', { textContent: m, 'aria-label': `${m} minutes`, tap: () => pick(m) }))),
    make('div', { className: 'pair' }, make('button', { textContent: '+1 min', tap: () => { left += 60; end += 60000; box.classList.remove('over'); draw(); } }), go));
  box.classList.remove('over'); box.hidden = false;
}
