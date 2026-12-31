// A direct connection between the iPad (`pad`) and the class page on the Mac (`mac`).
//
// The two find each other by leaving short notes on ntfy.sh, a free public message service. A note says where a device
// can be reached. It is locked with a key made from the code both know, and the service is asked not to keep it.
// Lessons never go there: they go straight from one device to the other over WebRTC, which encrypts them again.
// Without the service, the same notes can be carried by copy and paste.

export const SERVICE = globalThis.NOTES_SERVICE ?? 'https://ntfy.sh';
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789'; // nothing that looks like something else
const bytes = s => new TextEncoder().encode(s);
const b64 = u => { let s = ''; for (const b of u) s += String.fromCharCode(b); return btoa(s); };
const un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export function newCode() {
  let s = '';
  while (s.length < 10) for (const b of crypto.getRandomValues(new Uint8Array(20))) if (b < LETTERS.length * 8 && s.length < 10) s += LETTERS[b % LETTERS.length];
  return s;
}
/** What was typed, as a code, or null. */
export const readCode = s => { const c = s.toLowerCase().replace(/[^a-z0-9]/g, ''); return c.length === 10 && [...c].every(q => LETTERS.includes(q)) ? c : null; };
export const showCode = c => `${c.slice(0, 5)} ${c.slice(5)}`;

async function keysOf(code) {
  const base = await crypto.subtle.importKey('raw', bytes(code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes('maths-notes class page'), iterations: 300000 }, base, 384));
  return {
    topic: 'mn' + [...bits.slice(0, 16)].map(b => b.toString(16).padStart(2, '0')).join(''),
    key: await crypto.subtle.importKey('raw', bits.slice(16), 'AES-GCM', false, ['encrypt', 'decrypt']),
  };
}
const lock = async (key, what) => {
  const iv = crypto.getRandomValues(new Uint8Array(12)), body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes(JSON.stringify(what))));
  const all = new Uint8Array(12 + body.length); all.set(iv); all.set(body, 12);
  return b64(all);
};
const unlock = async (key, s) => { const u = un64(s); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, key, u.slice(12)))); };

const PIECE = 16000; // letters in one message; longer ones are cut up
const ANSWER_MS = 9000, REACH_MS = 15000, LOST_MS = 5000;
const AGAIN = [2000, 12000, 30000, 60000]; // pauses between tries after a connection is lost

export class Link {
  /**
   * on: { state(name), open(), message(object), file(string | ArrayBuffer) }
   * States: looking, waiting (nobody answered), linking, on, lost, blocked (they know of each other but cannot reach
   * each other), noservice, off.
   */
  constructor(role, on) { this.role = role; this.on = on; this.state = 'off'; this.tries = 0; this.run = 0; }
  is(state) { if (state !== this.state) { this.state = state; this.on.state(state); } }
  get connected() { return this.live?.readyState === 'open'; }

  /** Looks for the other device with this code, and keeps looking after it for as long as the page is open. */
  async start(code) {
    this.stop(); const run = this.run;
    this.is('looking');
    const keys = await keysOf(code);
    if (run !== this.run) return;
    this.keys = keys;
    this.listen();
  }
  listen() {
    const mine = this.role === 'mac' ? 'm' : 'p', run = this.run;
    this.ears?.close();
    const ears = this.ears = new EventSource(`${SERVICE}/${this.keys.topic}${mine}/sse`);
    ears.onopen = () => { if (run === this.run && !this.connected) this.call(); };
    ears.onerror = () => {
      if (run !== this.run || this.connected) return;
      if (['looking', 'waiting', 'noservice'].includes(this.state)) this.is('noservice');
      if (ears.readyState === 2) this.after(15000, () => this.listen()); // the browser has given up by itself
    };
    ears.onmessage = async e => {
      let note;
      try { note = await unlock(this.keys.key, JSON.parse(e.data).message); } catch { return; } // not ours
      if (run === this.run) this.heard(note).catch(() => this.is('blocked'));
    };
  }
  async say(note) {
    const run = this.run, to = this.role === 'mac' ? 'p' : 'm', body = await lock(this.keys.key, note);
    // Not kept by the service, and not passed on to phones through Google.
    try {
      const r = await fetch(`${SERVICE}/${this.keys.topic}${to}?cache=no&firebase=no`, { method: 'POST', body, credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!r.ok) throw 0;
    } catch { if (run === this.run && !this.connected) this.is('noservice'); }
  }
  /** Tells the other device that this one is here. */
  async call() {
    if (!this.keys) return;
    if (this.role === 'mac') { if (this.state === 'noservice') this.is('looking'); await this.say({ t: 'hello' }); return; }
    const run = this.run, sdp = await this.offer(), id = this.id;
    if (run !== this.run || id !== this.id) return;
    if (this.state !== 'lost') this.is('looking');
    await this.say({ t: 'offer', id, sdp });
    this.after(ANSWER_MS, () => { if (id === this.id && !this.connected && this.state !== 'noservice') this.is('waiting'); });
  }
  async heard(note) {
    if (note.t === 'hello' && this.role === 'pad') { this.tries = 0; await this.call(); }
    if (note.t === 'offer' && this.role === 'mac') { const sdp = await this.answer(note.sdp); if (sdp) await this.say({ t: 'answer', id: note.id, sdp }); }
    if (note.t === 'answer' && this.role === 'pad' && note.id === this.id) await this.accept(note.sdp);
  }

  // The same by copy and paste, with no service in between.
  async copyOffer() { this.stop(); this.is('looking'); return 'MATHSNOTES1' + btoa(await this.offer()); }
  async copyAnswer(s) { this.stop(); return 'MATHSNOTES2' + btoa(await this.answer(read(s, 'MATHSNOTES1'))); }
  async pasteAnswer(s) { await this.accept(read(s, 'MATHSNOTES2')); }

  peer() {
    this.pc?.close(); clearTimeout(this.reach);
    const pc = this.pc = new RTCPeerConnection({ iceServers: [] });
    const live = this.live = pc.createDataChannel('live', { negotiated: true, id: 0 });
    const files = this.files = pc.createDataChannel('files', { negotiated: true, id: 1 });
    files.binaryType = 'arraybuffer';
    let part = '';
    live.onmessage = e => { part += e.data.slice(1); if (e.data[0] === '.') { const s = part; part = ''; this.on.message(JSON.parse(s)); } };
    files.onmessage = e => this.on.file?.(e.data);
    let open = 0;
    live.onopen = files.onopen = () => { if (++open === 2 && pc === this.pc) { clearTimeout(this.reach); this.tries = 0; this.is('on'); this.on.open(); } };
    live.onclose = () => this.dropped(pc);
    pc.onconnectionstatechange = () => {
      if (pc !== this.pc) return;
      clearTimeout(this.gone);
      if (pc.connectionState === 'failed') this.dropped(pc);
      if (pc.connectionState === 'disconnected') this.gone = setTimeout(() => this.dropped(pc), LOST_MS);
    };
    return pc;
  }
  async offer() {
    const pc = this.peer(); this.id = b64(crypto.getRandomValues(new Uint8Array(6)));
    await pc.setLocalDescription(await pc.createOffer());
    return this.gathered(pc);
  }
  async answer(sdp) {
    const pc = this.peer();
    if (this.state !== 'lost') this.is('linking');
    await pc.setRemoteDescription({ type: 'offer', sdp });
    await pc.setLocalDescription(await pc.createAnswer());
    const s = await this.gathered(pc);
    if (pc !== this.pc) return null; // a newer offer came meanwhile
    this.limit(pc);
    return s;
  }
  async accept(sdp) {
    const { pc } = this;
    if (pc?.signalingState !== 'have-local-offer') return;
    if (this.state !== 'lost') this.is('linking');
    this.limit(pc);
    await pc.setRemoteDescription({ type: 'answer', sdp });
  }
  limit(pc) { clearTimeout(this.reach); this.reach = setTimeout(() => { if (pc === this.pc && !this.connected) { pc.close(); this.is('blocked'); } }, REACH_MS); }
  /** The description with every address this device has found. */
  async gathered(pc) {
    if (pc.iceGatheringState !== 'complete') await new Promise(r => { pc.addEventListener('icegatheringstatechange', () => pc.iceGatheringState === 'complete' && r()); setTimeout(r, 2500); });
    // Addresses for TCP are of no use here, and a note has to stay short.
    return (pc.localDescription?.sdp ?? '').split('\r\n').filter(l => !/^a=candidate:\S+ \d+ tcp/i.test(l)).join('\r\n');
  }

  dropped(pc) {
    if (pc !== this.pc || !['on', 'lost'].includes(this.state)) return;
    pc.close(); this.is('lost');
    if (!this.keys) return;
    const next = () => {
      if (this.connected || this.state === 'on') return;
      if (this.tries >= AGAIN.length) { this.is('waiting'); return; }
      this.after(AGAIN[this.tries++], () => { if (!this.connected) { this.call(); next(); } });
    };
    next();
  }
  /** Try again now, for instance when the app is opened again. */
  wake() {
    if (!this.keys || this.connected || this.state === 'linking') return;
    this.tries = 0;
    if (this.state === 'blocked') this.is('looking');
    if (this.ears?.readyState === 1) this.call(); else this.listen();
  }
  after(ms, fn) { const run = this.run; clearTimeout(this.timer); this.timer = setTimeout(() => run === this.run && fn(), ms); }
  stop() {
    this.run++; this.tries = 0; this.keys = null; this.id = null;
    for (const t of [this.timer, this.reach, this.gone]) clearTimeout(t);
    this.ears?.close(); this.ears = null;
    const { pc } = this; this.pc = null; this.live = this.files = null; pc?.close();
    this.is('off');
  }

  send(what) {
    const s = JSON.stringify(what);
    for (let i = 0; ;) {
      let j = Math.min(s.length, i + PIECE);
      if (j < s.length && (s.charCodeAt(j - 1) & 0xfc00) === 0xd800) j--; // never cut a letter in half
      this.live.send((j < s.length ? '+' : '.') + s.slice(i, j));
      if ((i = j) >= s.length) return;
    }
  }
}
function read(s, head) {
  s = s.trim();
  if (!s.startsWith(head)) throw new Error('This is not the right text.');
  return atob(s.slice(head.length));
}
