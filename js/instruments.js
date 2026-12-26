// Ruler, protractor and compass. They float over the page; ink drawn next to an
// edge follows it exactly. Positions are in screen pixels, sizes in page units.

const CM = 37.8; // page units in one centimetre
const REACH = 16;
const NS = 'http://www.w3.org/2000/svg';
const deg = r => r * 180 / Math.PI;

export class Instruments {
  constructor(host, view) {
    this.view = view; // () => page zoom
    this.svg = document.createElementNS(NS, 'svg');
    this.svg.id = 'instruments';
    host.append(this.svg);
    this.kind = null; this.touches = new Map();
  }
  show(kind) {
    this.kind = this.kind === kind ? null : kind;
    this.touches.clear();
    this.x = innerWidth / 2; this.y = innerHeight / 2 + 40; this.a = 0; this.r = 4 * CM;
    this.note = null;
    this.draw();
  }

  local(x, y) {
    const dx = x - this.x, dy = y - this.y, c = Math.cos(-this.a), s = Math.sin(-this.a);
    return [dx * c - dy * s, dx * s + dy * c];
  }
  world(u, v) {
    const c = Math.cos(this.a), s = Math.sin(this.a);
    return [this.x + u * c - v * s, this.y + u * s + v * c];
  }
  size() {
    const k = this.view();
    return this.kind === 'ruler' ? { L: 9 * CM * k, H: 62 } : this.kind === 'protractor' ? { R: Math.max(150, 5 * CM * k) } : { r: this.r * k };
  }

  /** Is the point on the body, where a finger or the Pencil moves the instrument? */
  grabs(x, y, finger) {
    if (!this.kind) return null;
    const [u, v] = this.local(x, y), s = this.size(), slack = finger ? 14 : 0;
    if (this.kind === 'ruler') return Math.abs(u) < s.L + slack && v > (finger ? -slack : REACH * 0.6) && v < s.H + slack ? 'body' : null;
    if (this.kind === 'protractor') return Math.hypot(u, v) < s.R + slack && v < (finger ? slack : -REACH) && (finger || Math.hypot(u, v) > s.R * 0.62) ? 'body' : null;
    if (Math.hypot(u - s.r, v) < (finger ? 34 : 20)) return 'arm';
    return Math.hypot(u, v) < (finger ? 34 : 22) ? 'body' : null;
  }

  /**
   * If ink starting here should follow an edge: { to(x, y) } gives the point on it,
   * and `start` is there when the result is one straight line from that point.
   */
  guide(x, y) {
    if (!this.kind) return null;
    const [u, v] = this.local(x, y), s = this.size();
    if (this.kind === 'ruler') {
      if (Math.abs(u) > s.L + 6 || Math.abs(v) > REACH) return null;
      const along = p => Math.max(-s.L, Math.min(s.L, p)), from = along(u);
      return {
        start: this.world(from, 0),
        to: (px, py) => {
          const q = along(this.local(px, py)[0]);
          this.say(`${(Math.abs(q - from) / this.view() / CM).toFixed(1)} cm`);
          return this.world(q, 0);
        },
      };
    }
    if (this.kind === 'protractor') {
      if (v > REACH || Math.hypot(u, v) > s.R * 0.62) return null;
      // From the centre outwards, at a whole number of degrees.
      let angle = 0;
      return { start: [this.x, this.y], to: (px, py) => {
        const [p, q] = this.local(px, py), d = Math.hypot(p, q);
        if (d > 12) angle = Math.max(0, Math.min(180, Math.round(deg(Math.atan2(-q, p)) + (q > 0 && p < 0 ? 360 : 0))));
        if (d > 12) this.say(`${angle}°`);
        const t = angle * Math.PI / 180;
        return this.world(d * Math.cos(t), -d * Math.sin(t));
      } };
    }
    if (Math.abs(Math.hypot(u, v) - s.r) > REACH) return null;
    return { to: (px, py) => { const [p, q] = this.local(px, py), t = Math.atan2(q, p); return this.world(s.r * Math.cos(t), s.r * Math.sin(t)); } };
  }
  say(note) { if (note !== this.note) { this.note = note; this.draw(); } }

  // Fingers: one moves, two move and turn. The Pencil can drag too.
  start(id, x, y, part) { this.touches.set(id, { x, y }); if (part === 'arm') this.arm = id; }
  move(id, x, y) {
    const t = this.touches.get(id);
    if (!t) return false;
    if (this.arm === id) {
      this.r = Math.max(0.5 * CM, Math.hypot(x - this.x, y - this.y) / this.view());
      this.r = Math.round(this.r / CM * 10) / 10 * CM; // whole millimetres
      this.a = Math.atan2(y - this.y, x - this.x);
    } else if (this.touches.size > 1) {
      const other = [...this.touches].find(([k]) => k !== id)[1];
      const before = Math.atan2(t.y - other.y, t.x - other.x), after = Math.atan2(y - other.y, x - other.x);
      const turn = after - before, c = Math.cos(turn), s = Math.sin(turn), dx = this.x - other.x, dy = this.y - other.y;
      this.x = other.x + dx * c - dy * s; this.y = other.y + dx * s + dy * c;
      this.a += turn;
    } else { this.x += x - t.x; this.y += y - t.y; }
    this.x = Math.max(20, Math.min(innerWidth - 20, this.x)); this.y = Math.max(70, Math.min(innerHeight - 10, this.y));
    t.x = x; t.y = y;
    this.draw();
    return true;
  }
  end(id) {
    const had = this.touches.delete(id);
    if (this.arm === id) this.arm = null;
    if (had && !this.touches.size && this.kind !== 'compass') {
      // Settle level or upright when nearly there.
      const q = Math.PI / 12, near = Math.round(this.a / q) * q;
      if (Math.abs(this.a - near) < 0.026) { this.a = near; this.draw(); }
    }
    return had;
  }

  draw() {
    const { svg, kind } = this;
    svg.style.display = kind ? '' : 'none';
    if (!kind) return;
    const s = this.size(), k = this.view(), out = [];
    const ink = 'stroke="#334155"', txt = 'font-size="11" text-anchor="middle" fill="#334155"';
    const flat = -deg(this.a);
    if (kind === 'ruler') {
      out.push(`<rect x="${-s.L}" y="0" width="${2 * s.L}" height="${s.H}" rx="4" fill="rgba(214,236,232,.62)" stroke="#0f766e"/>`);
      let d = '';
      const n = Math.round(s.L / k / CM * 10), mm = CM * k / 10, every = mm > 3.2 ? 1 : 5;
      for (let i = 0; i <= 2 * n; i += every) {
        const x = -s.L + i * mm;
        d += `M${x.toFixed(1)} 0V${i % 10 ? (i % 5 ? 6 : 10) : 15}`;
        if (i % 10 === 0 && i && i < 2 * n) out.push(`<text x="${x}" y="28" ${txt}>${i / 10}</text>`);
      }
      out.push(`<path d="${d}" ${ink} stroke-width="1"/>`);
      const turn = Math.round(((flat % 180) + 180) % 180);
      out.push(`<text x="0" y="50" ${txt} font-weight="600">${this.note ?? `${turn}°`}</text>`);
    } else if (kind === 'protractor') {
      const R = s.R;
      out.push(`<path d="M${-R} 0A${R} ${R} 0 0 1 ${R} 0Z" fill="rgba(214,236,232,.5)" stroke="#0f766e"/>`);
      let d = '';
      for (let i = 0; i <= 180; i++) {
        const t = i * Math.PI / 180, c = Math.cos(t), q = -Math.sin(t), l = i % 10 ? (i % 5 ? 7 : 11) : 16;
        d += `M${(R * c).toFixed(1)} ${(R * q).toFixed(1)}L${((R - l) * c).toFixed(1)} ${((R - l) * q).toFixed(1)}`;
        if (i % 10 === 0) {
          const turn = `rotate(${90 - i} ${(R - 27) * c} ${(R - 27) * q})`, turn2 = `rotate(${90 - i} ${(R - 43) * c} ${(R - 43) * q})`;
          out.push(`<text x="${(R - 27) * c}" y="${(R - 27) * q}" transform="${turn}" ${txt}>${i}</text>`);
          out.push(`<text x="${(R - 43) * c}" y="${(R - 43) * q}" transform="${turn2}" ${txt} opacity=".55">${180 - i}</text>`);
        }
      }
      out.push(`<path d="${d}" ${ink} stroke-width="1"/><path d="M-9 0H9M0 -9V5" ${ink} stroke-width="1.6"/>`);
      if (this.note) out.push(`<text x="0" y="${-R * 0.3}" ${txt} style="font-size:20px" font-weight="600">${this.note}</text>`);
    } else {
      out.push(`<circle r="${s.r}" fill="none" stroke="#0f766e" stroke-width="1.5" stroke-dasharray="5 5"/>`);
      out.push(`<path d="M0 0H${s.r}" stroke="#0f766e" stroke-width="2"/><circle r="15" fill="rgba(214,236,232,.9)" stroke="#0f766e"/><circle r="2.5" fill="#0f766e"/>`);
      out.push(`<circle cx="${s.r}" r="13" fill="#fff" stroke="#0f766e" stroke-width="2"/>`);
      const up = Math.cos(this.a) < 0 ? ` transform="rotate(180 ${s.r / 2} -10)"` : '';
      out.push(`<text x="${s.r / 2}" y="-7"${up} ${txt} font-weight="600">${(this.r / CM).toFixed(1)} cm</text>`);
    }
    svg.innerHTML = `<g transform="translate(${this.x} ${this.y}) rotate(${deg(this.a)})">${out.join('')}</g>`;
  }
}
