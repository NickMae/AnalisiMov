import { addMonths, diffDays, monthEnd } from './dates';

export interface Part { s: { sym: string; d: string[]; c: number[]; cur: 'EUR' | 'USD' }; w: number }
export interface Plan { start: number; monthly: number; rebalance: boolean; years?: number }
export interface Past { pts: { d: string; v: number }[]; put: { d: string; v: number }[]; end: number; paid: number; rate: number; drop: number; dropFrom: string; dropTo: string; back: number | null; years: { y: string; r: number }[]; from: string; to: string; short: string }
/** Prezzi di fine mese in euro. Null dove manca un prezzo entro 10 giorni o il cambio. */
export function monthly(s: Part['s'], months: string[], fx: (d: string) => number | null): (number | null)[] {
  let i = -1; return months.map((m) => { const e = monthEnd(m); while (i + 1 < s.d.length && s.d[i + 1] <= e) i++; if (i < 0 || diffDays(s.d[i], e) > 10) return null; if (s.cur === 'EUR') return s.c[i]; const f = fx(s.d[i]); return f ? s.c[i] / f : null; });
}
/** Cosa sarebbe successo con questi pesi e questi versamenti, mese per mese. Prezzi con dividendi reinvestiti, senza tasse ne' commissioni. Le quote non note si dichiarano fuori, non si inventano. */
export function backtest(parts: Part[], p: Plan, fx: (d: string) => number | null, today: string): Past | null {
  const l = parts.filter((x) => x.w > 0 && x.s.d.length > 1); const tot = l.reduce((a, x) => a + x.w, 0); if (!tot || p.start + p.monthly <= 0) return null; const w = l.map((x) => x.w / tot);
  const last = today === monthEnd(today.slice(0, 7)) ? today.slice(0, 7) : addMonths(today.slice(0, 7), -1); const all: string[] = []; for (let m = l.map((x) => x.s.d[0]).sort()[0].slice(0, 7); m <= last; m = addMonths(m, 1)) all.push(m);
  const px = l.map((x) => monthly(x.s, all, fx)); let end = all.length - 1; while (end >= 0 && px.some((q) => q[end] === null)) end--; let a = end; while (a > 0 && px.every((q) => q[a - 1] !== null)) a--; if (p.years) a = Math.max(a, end - p.years * 12); if (end - a < 12) return null;
  const at = (k: number, i: number) => px[k][i]!; const late = l.map((x, k) => ({ sym: x.s.sym, i: px[k].findIndex((v) => v !== null) })).sort((x, y) => y.i - x.i)[0].sym;
  let q = w.map((x, k) => (p.start * x) / at(k, a)); let paid = p.start, idx = 1, top = 1, topAt = a, drop = 0, dropFrom = a, dropTo = a, back: number | null = null; let iq = w.map((x, k) => x / at(k, a)); const pts = [{ d: monthEnd(all[a]), v: p.start }], put = [{ d: monthEnd(all[a]), v: p.start }]; const ys = new Map<string, [number, number]>(); let yBase = 1;
  for (let i = a + 1; i <= end; i++) {
    // Il rendimento si misura su una quota senza versamenti, il valore in euro con i versamenti.
    idx = iq.reduce((s, x, k) => s + x * at(k, i), 0); let v = q.reduce((s, x, k) => s + x * at(k, i), 0);
    if (idx >= top) { if (back === null && dropTo > dropFrom && i > dropTo && idx >= top) back = i; top = idx; topAt = i; } else if (1 - idx / top > drop) { drop = 1 - idx / top; dropFrom = topAt; dropTo = i; back = null; }
    const y = all[i].slice(0, 4); if (all[i - 1].slice(0, 4) !== y) yBase = ys.get(all[i - 1].slice(0, 4))?.[1] ?? 1; ys.set(y, [yBase, idx]);
    v += p.monthly; paid += p.monthly; const jan = all[i].slice(5) === '12';
    if (p.rebalance && jan) { q = w.map((x, k) => (v * x) / at(k, i)); iq = w.map((x, k) => (idx * x) / at(k, i)); } else q = q.map((x, k) => x + (p.monthly * w[k]) / at(k, i));
    pts.push({ d: monthEnd(all[i]), v: Math.round(v) }); put.push({ d: monthEnd(all[i]), v: paid });
  }
  // Solo anni interi: un anno tagliato non e' ne' il migliore ne' il peggiore.
  const whole = [...ys].filter(([y]) => all.slice(a, end + 1).includes(`${Number(y) - 1}-12`) && all[end] >= `${y}-12`).map(([y, [b, e]]) => ({ y, r: e / b - 1 }));
  return { pts, put, end: pts.at(-1)!.v, paid, rate: Math.pow(idx, 12 / (end - a)) - 1, drop, dropFrom: all[dropFrom], dropTo: all[dropTo], back: back === null ? null : back - dropFrom, years: whole, from: all[a], to: all[end], short: late };
}
