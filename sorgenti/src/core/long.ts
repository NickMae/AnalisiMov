/** Quanto e' caro il mercato americano e cosa rende, in media, chi compra a questo prezzo. Dati mensili pubblici (serie di Robert Shiller), uguali per tutti. */
export interface Long { /** Mese del prezzo. */ d: string; /** Prezzo diviso per gli utili medi di 10 anni, al netto dell'inflazione. */ cape: number; /** Dividendi dell'ultimo anno sul prezzo. */ dy: number; /** Quota di mesi dal 1881 in cui costava meno. */ rank: number }
/** Legge il file mensile. Null se le colonne cambiano o i valori non sono credibili: meglio niente che un numero sbagliato. */
export function parseLong(csv: string): Long | null {
  const rows = csv.trim().split(/\r?\n/).map((r) => r.split(',')); const h = rows[0] ?? []; const [d, p, v, c] = ['Date', 'SP500', 'Dividend', 'PE10'].map((k) => h.indexOf(k)); if ([d, p, v, c].some((k) => k < 0)) return null;
  const pe = rows.slice(1).map((r) => ({ d: r[d], x: Number(r[c]) })).filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.d) && r.x > 0); const last = pe.at(-1); const div = [...rows.slice(1)].reverse().find((r) => Number(r[v]) > 0 && Number(r[p]) > 0); if (!last || !div || pe.length < 1200) return null;
  // Il dividendo arriva con mesi di ritardo: si divide per il prezzo di oggi, non per quello di allora.
  const now = Number(rows.find((r) => r[d] === last.d)![p]); const l = { d: last.d, cape: last.x, dy: Number(div[v]) / now, rank: pe.filter((r) => r.x < last.x).length / pe.length }; return isLong(l) ? l : null;
}
export const isLong = (o: unknown): o is Long => { const l = o as Long; return !!l && /^\d{4}-\d{2}-\d{2}$/.test(l.d) && l.cape > 3 && l.cape < 100 && l.dy > 0 && l.dy < 0.2 && l.rank >= 0 && l.rank <= 1; };
/** Crescita reale degli utili dal 1881, media storica del rendimento reale e legame fra prezzo pagato e 10 anni successivi: stimati fino al 2026. */
const GROW = 0.01902, MEAN = 0.06394, A = 0.23182, B = 0.0613;
/** Margine che ha contenuto circa 8 risultati su 10, usando ogni volta solo i dati di allora (1.269 mesi, periodi sovrapposti). */
const WIDE = 0.07;
/** Rendimento reale annuo atteso a 10 anni: media di tre stime, dividendi piu' crescita, prezzo pagato, storia. */
export function tenYears(l: Long): { mid: number; low: number; high: number } { const m = (Math.log1p(l.dy) + GROW + A - B * Math.log(l.cape) + MEAN) / 3; const f = Math.expm1; return { mid: f(m), low: f(m - WIDE), high: f(m + WIDE) }; }
