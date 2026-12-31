// The class page: opened on the Mac, it shows the page of the lesson that is open on the iPad, and nothing else.
import { Surface } from './canvas.js';
import { Instruments } from './instruments.js';
import { NO_TOOLS } from './zoomwin.js';
import { drawItem } from './items.js';
import { transformed } from './geometry.js';
import { night } from './dark.js';
import { events as assets, source, forgetSheets } from './assets.js';
import { $, make, icon } from './ui.js';
import { Link, newCode, showCode } from './link.js';

// ---------- the page ----------

let pages = new Map(), order = [], lift = null;
let live = null, ghost = null, want = null, seen = null, pad = null, held = false;
const scale = () => surface.view.s, spot = (x, y) => [surface.view.x + x * scale(), surface.view.y + y * scale()];
const ruler = new Instruments($('stage'), () => pad?.k ?? 1);
/** Ruler, protractor and compass are drawn at the size they have on the iPad, then stretched like the page. */
function drawRuler() {
  if (!surface) return;
  if (pad) {
    const k = scale() / pad.k, [x, y] = spot(...pad.at);
    Object.assign(ruler, { a: pad.a, r: pad.r, note: pad.note, x: x / k, y: y / k });
    ruler.svg.style.transform = `scale(${k})`;
  }
  ruler.kind = pad?.kind ?? null;
  ruler.draw();
}
let surface;
surface = new Surface($('stage'), { tool: 'pen', still: true }, { change() {}, view() {}, select() {}, placed() {}, hint() {}, tap() {} }, { ...NO_TOOLS, draw: drawRuler });
Object.assign(surface, { inset: 0, fitScale: () => 0.05, fit() {}, goTo() {}, drawTop: () => drawLive() });
surface.clampView = () => { drawRuler(); surface.current = surface.pageAtY(surface.toDoc(0, surface.H / 2)[1]); };
assets.ready = () => surface.later();

const near = () => want.every((v, i) => Math.abs(v - seen[i]) * scale() < 0.4);
let moving = 0;
/** Follows the iPad: glides over small steps, jumps over large ones. */
function follow() {
  moving = 0;
  if (!want) return;
  const jump = !seen || Math.abs(want[1] - seen[1]) > (want[3] - want[1]) * 1.2;
  seen = jump ? want : seen.map((v, i) => v + (want[i] - v) * 0.4);
  if (near()) seen = want;
  const [x0, y0, x1, y1] = seen, s = Math.min(surface.W / (x1 - x0), surface.H / (y1 - y0));
  surface.view = { s, x: surface.W / 2 - (x0 + x1) / 2 * s, y: surface.H / 2 - (y0 + y1) / 2 * s };
  // What lies outside the iPad's view, such as the next question, stays hidden here too.
  const [a, b] = spot(x0, y0), [c, d] = spot(x1, y1);
  $('frame').style.cssText = `left:${a}px;top:${b}px;width:${c - a}px;height:${d - b}px`;
  surface.clampView(); surface.redraw();
  if (seen !== want) moving = requestAnimationFrame(follow);
}
const go = () => { moving ||= requestAnimationFrame(follow); };
addEventListener('resize', () => { surface.resize(); seen = null; go(); });

let due = 0;
const drawSoon = () => { due ||= requestAnimationFrame(() => { due = 0; if (!surface.laser) drawLive(); }); };
function drawLive() {
  surface.clearTop();
  const what = ghost ?? live, c = surface.t, i = what ? surface.pages.findIndex(p => p.id === what[0]) : -1;
  surface.top.style.mixBlendMode = i >= 0 && what[1].tool === 'hl' ? (night.on ? 'screen' : 'multiply') : '';
  if (i < 0 || (what === live && !live[1].pts.length)) return;
  c.save(); surface.aim(c, i); surface.clipPage(c, i); drawItem(c, what[1]); c.restore();
}
const glow = surface.drawLaser.bind(surface);
surface.drawLaser = () => { const last = surface.laser?.at(-1)?.at(-1); if (held && last) last[2] = performance.now(); if (surface.laser) glow(); };

function shown() {
  return order.map(id => {
    const p = pages.get(id);
    if (lift?.[0] !== id) return p;
    const ids = new Set(lift[1]);
    return { ...p, items: p.items.map(it => (ids.has(it.id) ? transformed(it, lift[2]) : it)) };
  });
}
function take(m) {
  if (m.bye) { cover('bye'); return; }
  let again = false; const add = [];
  for (const h of m.heads ?? []) { pages.set(h.id, { ...h, items: pages.get(h.id)?.items ?? [] }); again = true; }
  if (m.order) { order = m.order; const here = new Set(order); for (const id of pages.keys()) if (!here.has(id)) pages.delete(id); again = true; }
  for (const [id, at, gone, put] of m.put ?? []) {
    const p = pages.get(id), cut = put.some(q => typeof q === 'string') ? new Map(p.items.map(it => [it.id, it])) : null;
    const items = put.map(q => (typeof q === 'string' ? cut.get(q) : q)).filter(Boolean);
    const simple = !gone && at === p.items.length && items.every(it => it.t === 's') && !p.items.some(it => it.t === 'k');
    pages.set(id, { ...p, items: [...p.items.slice(0, at), ...items, ...p.items.slice(at + gone)] });
    if (simple) add.push([id, items]); else again = true;
  }
  if ('lift' in m) { lift = m.lift; again = true; }
  if ('dark' in m && m.dark !== night.on) { night.on = m.dark; document.documentElement.toggleAttribute('data-dark', night.on); forgetSheets(); again = true; }
  if ('replay' in m) { surface.replay = m.replay; again = true; }
  if (m.heads || m.order || m.put || 'lift' in m) { surface.pages = shown(); surface.layout(); }
  // One more stroke is drawn on top of what is there, like on the iPad.
  if (!again && !surface.frame) for (const [id, items] of add) { const i = order.indexOf(id); for (const it of items) surface.paint(i, it); }
  else if (again || add.length) surface.later();

  if ('ink' in m) live = m.ink ? [m.ink.p, { ...m.ink, t: 's', pts: [] }] : null;
  if (live && m.more) live[1] = { ...live[1], pts: [...live[1].pts, ...m.more] };
  if (live && m.snap) live[1] = { ...live[1], ...m.snap };
  if ('ghost' in m) ghost = m.ghost;
  if ('ink' in m || m.more || m.snap || 'ghost' in m) drawSoon();
  if (m.laser) {
    held = m.laser.held;
    const i = order.indexOf(m.laser.p), now = performance.now();
    for (const [on, ...xy] of m.laser.add) {
      surface.laser ??= [];
      if (!on || !surface.laser.length) surface.laser.push([]);
      const t = surface.laser.at(-1);
      for (let k = 0; k < xy.length; k += 2) t.push([xy[k], xy[k + 1], now]);
    }
    if (i >= 0) { surface.laserPage = i; if (surface.laser) surface.drawLaser(); }
  }
  if ('tool' in m) { pad = m.tool; drawRuler(); }
  if ('timer' in m) { $('clock').hidden = !m.timer; $('clock').textContent = m.timer?.text ?? ''; $('clock').classList.toggle('over', !!m.timer?.over); }
  if (m.view) { want = m.view; go(); }
  if (order.length && !$('cover').hidden) cover(null);
}

// ---------- pictures and PDF files from the iPad ----------

const files = new Map(); // id → { promise, done }, kept while this page is open
let coming = null;
source.get = id => {
  if (!files.has(id)) {
    const f = {}; f.promise = new Promise(r => { f.done = r; });
    files.set(id, f);
    if (link.connected) link.send({ file: id });
  }
  return files.get(id).promise;
};
function gotFile(d) {
  if (typeof d === 'string') { const h = JSON.parse(d); coming = { ...h, data: new Uint8Array(h.size), at: 0 }; } else { coming.data.set(new Uint8Array(d), coming.at); coming.at += d.byteLength; }
  if (coming.at < coming.size) return;
  const f = files.get(coming.id), { data, type, missing } = coming;
  coming = null;
  if (f?.done) { f.done(missing ? undefined : { data: data.buffer, type }); f.done = null; }
}

// ---------- finding the iPad ----------

const link = new Link('mac', {
  state: s => said(s), message: take, file: gotFile,
  open: () => {
    localStorage.setItem('class-met', 1); mic?.getTracks().forEach(t => t.stop()); mic = null;
    pages = new Map(); order = []; lift = live = ghost = coming = null; // the iPad sends everything again
    for (const [id, f] of files) if (f.done) link.send({ file: id });
    awake();
  },
});
const p = (text, more) => make('p', { textContent: text, ...more }), button = (textContent, tap, className = '') => make('button', { textContent, tap, className });
let mic = null, note = 0;
const code = () => { let c = localStorage.getItem('class-code'); if (!c) localStorage.setItem('class-code', c = newCode()); return c; };
const begin = () => { localStorage.setItem('class-ok', 1); link.start(code()); };
const codeBox = () => make('output', { className: 'code', textContent: showCode(code()) });

const SCREENS = {
  first: () => [
    make('h1', { textContent: 'Show your lesson to the class' }),
    p('This page shows only the page you write on. Your tools stay on the iPad.'),
    button('Start', () => { cover('code'); begin(); }, 'main'),
    p('To find each other, this page and the iPad leave short locked notes on ntfy.sh, a free public message service. It can see your internet address and the web address of this app. It cannot read the notes. Your lesson is never sent there: it goes straight from the iPad to this Mac.', { className: 'tip' }),
    button('Connect by copy and paste', () => cover('paste'), 'plain'),
  ],
  code: () => [
    make('h1', { textContent: 'Type this code on the iPad' }), codeBox(),
    p('On the iPad, tap the screen button at the top, then Show on the Mac. You only need to do this once.'),
    make('p', { id: 'how', className: 'tip' }),
    p('Do this before you share your screen. Anyone with the code could see your lessons.', { className: 'tip' }),
    button('Connect by copy and paste', () => cover('paste'), 'plain'),
  ],
  wait: () => [
    make('h1', { textContent: 'Waiting for the iPad' }), p('Open a lesson on the iPad. It connects by itself.'), make('p', { id: 'how', className: 'tip' }),
    make('div', { className: 'pair' }, button('Try again', () => link.wake()), button('Show the code', () => cover('code')), button('Use a new code', () => { localStorage.removeItem('class-code'); localStorage.removeItem('class-met'); begin(); cover('code'); })),
  ],
  bye: () => [make('h1', { textContent: 'The iPad has stopped showing the lesson' }), p('To show it again, tap the screen button on the iPad.')],
  blocked: () => [
    make('h1', { textContent: 'This network keeps the iPad and the Mac apart' }),
    p('They found each other, but the lesson could not get across. Try these in order.'),
    make('ol', {},
      make('li', {}, make('b', { textContent: 'Let the browser show this Mac’s address. ' }), 'Browsers hide it until you allow the microphone. Nothing is recorded, and the microphone is switched off as soon as the iPad connects.', make('div', {}, button('Allow and try again', hear))),
      make('li', {}, make('b', { textContent: 'Check the Mac. ' }), 'In System Settings, Privacy & Security, Local Network, switch your browser on.'),
      make('li', {}, make('b', { textContent: 'Use a hotspot. ' }), 'Join the Mac and the iPad to the hotspot of a phone, then try again.')),
    make('div', { className: 'pair' }, button('Try again', () => link.wake())),
    p('If none of these work, use presenter view on the iPad and mirror it as before.', { className: 'tip' }),
  ],
  paste: () => {
    const box = make('textarea', { rows: 4, placeholder: 'Paste the text from the iPad here', 'aria-label': 'Text from the iPad' });
    const out = make('div');
    box.addEventListener('input', async () => {
      if (!box.value.trim()) return;
      try {
        const s = await link.copyAnswer(box.value);
        out.replaceChildren(p('Now copy the answer, and paste it on the iPad.'), button('Copy the answer', async e => { await navigator.clipboard.writeText(s); e.target.textContent = 'Copied'; }, 'main'));
      } catch { out.replaceChildren(p('That is not the text from the iPad. Copy it again there.')); }
    });
    return [make('h1', { textContent: 'Connect by copy and paste' }),
      p('On the iPad, tap the screen button, Show on the Mac, then the same button. What you copy on the iPad can be pasted here if both use the same Apple Account. Do it again each lesson.'), box, out,
      button('Back', () => { link.stop(); cover(localStorage.getItem('class-ok') ? 'code' : 'first'); if (localStorage.getItem('class-ok')) begin(); }, 'plain')];
  },
};
let showing = null;
function cover(name) { showing = name; $('cover').hidden = !name; if (name) { $('card').replaceChildren(...SCREENS[name]()); how(); } }
const HOW = { looking: 'Looking for the iPad…', waiting: 'Looking for the iPad…', linking: 'Connecting…', on: 'Connected. Open a lesson on the iPad.', noservice: 'ntfy.sh cannot be reached. Check the internet, or connect without it.' };
function how() { const el = $('how'); if (el) el.textContent = HOW[link.state] ?? ''; }
function said(s) {
  clearTimeout(note); $('note').hidden = true;
  if (s === 'on') { if (showing && showing !== 'wait') cover('wait'); how(); return; }
  if (s === 'blocked' && showing !== 'bye') { cover('blocked'); return; }
  // The last page stays up when the connection breaks, with a small note for the teacher.
  if (order.length && !showing) { if (s !== 'off') { $('note').textContent = s === 'noservice' ? 'No internet' : 'Reconnecting to the iPad…'; note = setTimeout(() => { $('note').hidden = false; }, 1500); } return; }
  if (showing === 'blocked' && s !== 'off') cover('wait');
  how();
}
let hear = async () => {
  try { mic = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { /* it may still work without */ }
  link.wake();
};
let sleepless;
async function awake() { try { sleepless = await navigator.wakeLock?.request('screen'); } catch { sleepless = null; } }
document.addEventListener('visibilitychange', () => { if (document.hidden) return; link.wake(); if (link.connected && sleepless?.released !== false) awake(); });

$('full').innerHTML = icon('screen');
$('full').addEventListener('click', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()));
let still;
addEventListener('pointermove', () => { document.body.classList.remove('still'); clearTimeout(still); still = setTimeout(() => document.body.classList.add('still'), 2500); });

if (localStorage.getItem('class-ok')) { cover(localStorage.getItem('class-met') ? 'wait' : 'code'); begin(); } else cover('first');
if (location.hash === '#debug') Object.assign(window, { surface, link, files, state: () => ({ pages, order, live, ghost, want, seen, held }) });
