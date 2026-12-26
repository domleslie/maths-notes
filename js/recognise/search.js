// Finds words in handwriting, including ones the recogniser read slightly wrong.
// Each line keeps the few likeliest letters for every slice of the line, so a search
// asks "could this say gradient?" and not "did we spell gradient correctly?".

const Q = 4;       // steps per unit of log-probability
const FLOOR = 7;   // cost of a letter that was not considered at all
const CODE = '0123456789abcdefghijklmnopqrstuvwxyz';

const fold = c => ({ '×': 'x', '²': '2', '³': '3', '’': "'", '‘': "'", '–': '-' }[c] ?? c.toLowerCase());

/** probs [T × V] to a short string per slice: letter, cost, letter, cost… `~` stands for "no letter". */
export function pack(probs, T, V, chars) {
  const out = [];
  for (let t = 0; t < T; t++) {
    const m = new Map();
    for (let v = 0; v < V; v++) {
      const p = probs[t * V + v];
      if (p < 0.002) continue;
      const c = v === 0 ? '~' : chars[v] === ' ' ? '_' : chars[v] === '~' ? '-' : fold(chars[v]);
      m.set(c, (m.get(c) ?? 0) + p);
    }
    out.push([...m].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([c, p]) => c + CODE[Math.min(35, Math.round(-Math.log(Math.min(1, p)) * Q))]).join(''));
  }
  return out;
}
const unpacked = new WeakMap();
function unpack(line) {
  if (!unpacked.has(line)) unpacked.set(line, line.s.map(f => { const m = new Map(); for (let i = 0; i < f.length; i += 2) m.set(f[i], CODE.indexOf(f[i + 1]) / Q); return m; }));
  return unpacked.get(line);
}

/** Cheapest place in one line for one word: { cost, from, to } where cost is per letter. */
function spot(frames, word) {
  const n = word.length, S = 2 * n;          // even: on letter i, odd: blank after letter i
  let cost = new Array(S).fill(Infinity), from = new Array(S).fill(0), best = { cost: Infinity };
  frames.forEach((f, t) => {
    const top = Math.min(...f.values());
    const c = k => Math.min(FLOOR, f.get(k) ?? FLOOR) - top, blank = Math.min(c('~'), c('_') + 0.5);
    const nc = new Array(S), nf = new Array(S);
    for (let s = 0; s < S; s++) {
      const i = s >> 1;
      let bc = cost[s], bf = from[s];
      const take = (v, w) => { if (v < bc) { bc = v; bf = w; } };
      if (s === 0) take(0, t);
      if (s > 0) take(cost[s - 1], from[s - 1]);
      if (!(s & 1) && i > 0 && word[i] !== word[i - 1]) take(cost[s - 2], from[s - 2]);
      nc[s] = bc + (s & 1 ? blank : c(word[i])); nf[s] = bf;
    }
    cost = nc; from = nf;
    if (cost[S - 2] / n < best.cost) best = { cost: cost[S - 2] / n, from: from[S - 2], to: t };
  });
  return best;
}

/** How wrong a match may be. Short words must be nearly exact, or everything would match. */
const allowed = n => (n <= 2 ? 0.35 : n <= 4 ? 0.8 : 1.15);

/** index is what recogniseWords returned. Every word of the query must be on the page. */
export function searchPage(index, query) {
  const words = query.trim().split(/\s+/).filter(Boolean).map(w => [...w].map(fold).filter(c => c !== '^').join(''));
  if (!words.length || !index?.lines) return { score: 0, boxes: [] };
  const boxes = []; let score = 1;
  for (const w of words) {
    let found = 0;
    for (const line of index.lines) {
      const m = spot(unpack(line), w);
      if (!(m.cost <= allowed(w.length))) continue;
      const fit = 1 - m.cost / 2.5, k = (line.x1 - line.x0) / line.s.length;
      found = Math.max(found, fit);
      boxes.push({ x0: line.x0 + m.from * k, x1: line.x0 + (m.to + 1) * k, y0: line.y0, y1: line.y1, score: fit });
    }
    if (!found) return { score: 0, boxes: [] };
    score = Math.min(score, found);
  }
  return { score, boxes: boxes.sort((a, b) => b.score - a.score) };
}
