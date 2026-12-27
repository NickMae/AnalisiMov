export interface Cell<T> { x: number; y: number; w: number; h: number; of: T }
/** Mappa a riquadri: l'area e' proporzionale al valore, con forme il piu' possibile quadrate (algoritmo squarified). */
export function treemap<T>(list: { v: number; of: T }[], W: number, H: number): Cell<T>[] {
  const l = list.filter((x) => x.v > 0).sort((a, b) => b.v - a.v); const tot = l.reduce((a, x) => a + x.v, 0); const out: Cell<T>[] = []; if (!tot) return out;
  const a = l.map((x) => ({ s: (x.v / tot) * W * H, of: x.of })); let x = 0, y = 0, w = W, h = H, i = 0;
  const worst = (r: number[], side: number) => { const s = r.reduce((p, q) => p + q, 0); return Math.max((side * side * Math.max(...r)) / (s * s), (s * s) / (side * side * Math.min(...r))); };
  while (i < a.length) {
    const side = Math.min(w, h); const row = [a[i]]; let k = i + 1; while (k < a.length && worst([...row, a[k]].map((c) => c.s), side) <= worst(row.map((c) => c.s), side)) row.push(a[k++]);
    const s = row.reduce((p, q) => p + q.s, 0); const t = s / side; let o = 0; for (const c of row) { const len = c.s / t; out.push(w >= h ? { x, y: y + o, w: t, h: len, of: c.of } : { x: x + o, y, w: len, h: t, of: c.of }); o += len; }
    if (w >= h) { x += t; w -= t; } else { y += t; h -= t; } i = k;
  }
  return out;
}
