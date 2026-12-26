// Reads the maths model's output: finds the most likely expressions, not only the best one.

/** probs: Float32Array [T × V] of log-probabilities; 0 is "nothing here". Returns [{ tokens:[index…], p }]. */
export function beam(logp, T, V, width = 32) {
  let set = new Map([['', { t: [], b: 0, n: -Infinity }]]);
  const add = (a, b) => (a === -Infinity ? b : b === -Infinity ? a : Math.max(a, b) + Math.log1p(Math.exp(-Math.abs(a - b))));
  for (let i = 0; i < T; i++) {
    const row = logp.subarray(i * V, i * V + V), next = new Map(), some = [];
    for (let v = 1; v < V; v++) if (row[v] > -9) some.push(v);
    const at = (key, t) => { let e = next.get(key); if (!e) next.set(key, e = { t, b: -Infinity, n: -Infinity }); return e; };
    for (const [key, e] of set) {
      const both = add(e.b, e.n), last = e.t.at(-1), same = at(key, e.t);
      same.b = add(same.b, both + row[0]);
      if (last !== undefined) same.n = add(same.n, e.n + row[last]);
      for (const v of some) {
        const more = at(key + ',' + v, null);
        more.t ??= [...e.t, v];
        more.n = add(more.n, (v === last ? e.b : both) + row[v]);
      }
    }
    set = new Map([...next].map(x => [x, add(x[1].b, x[1].n)]).sort((a, b) => b[1] - a[1]).slice(0, width).map(x => x[0]));
  }
  return [...set.values()].map(e => ({ tokens: e.t, p: Math.exp(add(e.b, e.n)) })).sort((a, b) => b.p - a.p);
}
