import { doubts, parseFineco, type Draft, type Total } from './fineco';
import { parseFund, type FundShot } from './fund';
import { parseCents } from './money';

export interface Group { number: string | null; total: Total | null; rows: Draft[]; frames: number }
export interface Recording { groups: Group[]; fund: FundShot | null; frames: number; blank: number }
const flat = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, '');
/** Somiglianza tra due letture dello stesso nome, da 0 a 1. */
export function like(a: string, b: string): number {
  const x = flat(a), y = flat(b); if (!x || !y) return 0; let p = Array.from({ length: y.length + 1 }, (_, i) => i);
  for (let i = 1; i <= x.length; i++) { const n = [i]; for (let j = 1; j <= y.length; j++) n[j] = Math.min(p[j] + 1, n[j - 1] + 1, p[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1)); p = n; } return 1 - p[y.length] / Math.max(x.length, y.length);
}
const most = (l: string[]) => { const m = new Map<string, number>(); for (const x of l) if (x) m.set(x, (m.get(x) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''; };
/**
 * Una registrazione mostra lo stesso titolo in molti fotogrammi, a volte tagliato e con il prezzo che cambia. Le letture dello stesso titolo si
 * raccolgono insieme: nome e quantita' vanno a maggioranza, i valori vengono dall'ultima lettura che torna.
 */
export function join(frames: Draft[][]): Draft[] {
  const all: { seen: Draft[]; first: number }[] = []; const loose: Draft[] = []; let k = 0;
  for (const rows of frames) {
    const used = new Set<number>();
    for (const d of rows) { k++;
      if (!d.name) { loose.push(d); continue; }
      let best = -1, score = 0; all.forEach((c, i) => { if (used.has(i)) return; const s = like(most(c.seen.map((x) => x.name)), d.name); const q = most(c.seen.map((x) => x.qty)) === d.qty; if ((s >= 0.9 || (s >= 0.75 && q)) && s + (q ? 0.1 : 0) > score) { best = i; score = s + (q ? 0.1 : 0); } });
      if (best < 0) { all.push({ seen: [d], first: k }); used.add(all.length - 1); } else { all[best].seen.push(d); used.add(best); }
    }
  }
  // Un nome letto una volta sola con gli stessi numeri di un altro titolo e' un errore di lettura, non un titolo in piu'.
  const solid = all.filter((c) => c.seen.length > 1 || !all.some((o) => o !== c && (o.seen.length > 1 || all.indexOf(o) < all.indexOf(c)) && o.seen.some((d) => d.gain && d.qty === c.seen[0].qty && d.gain === c.seen[0].gain && d.pct === c.seen[0].pct)));
  const out = solid.map(({ seen }) => { const qty = most(seen.map((d) => d.qty)), name = most(seen.map((d) => d.name)); const good = seen.filter((d) => d.qty === qty && !doubts({ ...d, name }).length); const base = [...good].reverse().find((d) => d.value) ?? good.at(-1) ?? seen.at(-1)!; const r: Draft = { ...base, name, qty, pmc: base.pmc || most(seen.map((d) => d.pmc)), type: base.type || most(seen.map((d) => d.type)) }; r.doubts = doubts(r); return r; });
  // Righe con il nome fuori dallo schermo: se quantita' e guadagno somigliano a un titolo gia' letto sono la stessa riga, altrimenti la completa l'utente.
  for (const d of loose) { const g = parseCents(d.gain); if (g === null || !d.qty) continue; if (out.some((r) => r.qty === d.qty && Math.abs((parseCents(r.gain) ?? 0) - g) <= Math.max(500, Math.abs(g) * 0.1))) continue; out.push(d); }
  return out;
}
/** Ordina i testi dei fotogrammi: titoli Fineco divisi per numero di dossier, fondo Intesa, resto ignorato. */
export function readFrames(texts: string[]): Recording {
  const groups: { number: string | null; total: Total | null; list: Draft[][] }[] = []; let fund: FundShot | null = null, blank = 0; let cur: (typeof groups)[number] | null = null;
  for (const t of texts) {
    const f = parseFund(t); if (f) { if (!fund?.checked || f.checked) fund = f; continue; } const p = parseFineco(t); const n = /Dossier\D{0,3}0*(\d{4,})/i.exec(t)?.[1] ?? null; if (!p.rows.length && !p.total) { blank++; continue; }
    if (!cur || (n && cur.number && n !== cur.number)) { cur = groups.find((g) => g.number === n && n !== null) ?? null; if (!cur) { cur = { number: n, total: null, list: [] }; groups.push(cur); } } else if (n && !cur.number) cur.number = n;
    if (p.total) cur.total = p.total; cur.list.push(p.rows);
  }
  return { groups: groups.map((g) => ({ number: g.number, total: g.total, rows: join(g.list), frames: g.list.length })), fund, frames: texts.length, blank };
}
/** Si salva da solo unicamente se ogni titolo e' pulito e la somma dei guadagni coincide con il totale mostrato. */
export function safe(g: Group, before: string[] | null): boolean {
  const t = g.total && parseCents(g.total.gain); return !!g.rows.length && g.rows.every((r) => !r.doubts.length) && typeof t === 'number' && Math.abs(t - g.rows.reduce((a, r) => a + parseCents(r.gain)!, 0)) <= g.rows.length && !!before?.length && g.rows.every((r) => before.includes(r.name.trim()));
}
