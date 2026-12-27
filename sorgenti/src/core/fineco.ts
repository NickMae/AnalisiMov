import { parseCents } from './money';

export interface Draft { name: string; qty: string; gain: string; pct: string; pmc: string; cost: string; value: string; type: string; doubts: string[] }
export interface Total { value: string; gain: string; pct: string }
export type Field = Exclude<keyof Draft, 'doubts'>;
const LINE = /Q[.,]?\s*t[aà][.,]?\s*([\d.,]+)\s+([+\-−–]?\s?[\d.,]+)\s*(?:€|EUR|[eE£])?\s+([+\-−–]?\s?[\d.,]+)\s*%/i;
const QTY = /^\s*Q[.,]?\s*t[aà]\b/i;
const MONEY = /^-?(\d+|\d{1,3}(\.\d{3})+),\d{2}$/;
const clean = (s: string) => s.replace(/\s/g, '').replace(/[−–]/g, '-').replace(/^\+/, '');
export const emptyDraft = (): Draft => ({ name: '', qty: '', gain: '', pct: '', pmc: '', cost: '', value: '', type: '', doubts: [] });

/**
 * Schermata Portafoglio > Sintesi dell'app Fineco: intestazione con la valorizzazione, poi per ogni titolo
 * nome e "Q.ta N  guadagno €  percentuale". Un titolo aperto mostra anche PMC, valori e tipo.
 */
export function parseFineco(text: string): { total: Total | null; rows: Draft[] } {
  const lines = text.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const rows: Draft[] = [];
  let total: Total | null = null;
  let cur: Draft | null = null;
  lines.forEach((l, i) => {
    if (/^VALORIZZAZIONE\b/i.test(l)) {
      const m = /^([\d.,]+)\s+([+\-−–]?\s?[\d.,]+)\s+([+\-−–]?\s?[\d.,]+)\s*%/.exec(lines[i + 1] ?? '');
      if (m) { const t = { value: clean(m[1]), gain: clean(m[2]), pct: clean(m[3]) }; if (totalOk(t)) total = t; }
      return;
    }
    if (QTY.test(l)) {
      const m = LINE.exec(l);
      const prev = lines[i - 1] ?? '';
      const named = prev.length >= 3 && !QTY.test(prev) && !/^(sintesi|portafoglio|dossier|valorizzazione|tipo|p\.?\s?mercato|val\.)/i.test(prev) && /[a-z]{2}/i.test(prev);
      cur = { ...emptyDraft(), name: named ? prev.replace(/\s*\*$/, '') : '' };
      if (m) {
        const [q, g, p] = [clean(m[1]), clean(m[2]), clean(m[3])];
        // Un valore scritto in modo inatteso resta vuoto: lo completa l'utente.
        if (/^\d{1,3}(\.\d{3})*(,\d+)?$|^\d+(,\d+)?$/.test(q)) cur.qty = q;
        if (MONEY.test(g)) cur.gain = g;
        if (MONEY.test(p)) cur.pct = p;
      }
      rows.push(cur);
      return;
    }
    if (!cur) return;
    const tail = clean(/([+\-−–]?[\d.,]+)$/.exec(l)?.[1] ?? '');
    if (/^PMC\b/i.test(l) && /^\d[\d.]*(,\d+)?$/.test(tail)) cur.pmc = tail;
    else if (/^VAL\.?\s*CARICO\s*EUR/i.test(l) && MONEY.test(tail)) cur.cost = tail;
    else if (/^VAL\.?\s*MERCATO\s*EUR/i.test(l) && MONEY.test(tail)) cur.value = tail;
    else if (/^TIPO\s+\S/i.test(l)) cur.type = l.replace(/^TIPO\s+/i, '');
  });
  for (const r of rows) r.doubts = doubts(r);
  return { total, rows };
}
/** La percentuale mostrata deve corrispondere a guadagno / costo, a meno dell'arrotondamento. */
const fits = (gain: number, cost: number, pct: number) => cost > 0 && Math.abs((gain / cost) * 100 - pct / 100) <= 0.0151;
export function totalOk(t: Total): boolean {
  const [v, g, p] = [parseCents(t.value), parseCents(t.gain), parseCents(t.pct)];
  return v !== null && g !== null && p !== null && fits(g, v - g, p);
}
/** Totale scritto a mano: la percentuale e' facoltativa, ma se c'e' deve tornare. */
export const totalUsable = (t: Total) => { const v = parseCents(t.value), g = parseCents(t.gain); return t.pct.trim() ? totalOk(t) : v !== null && v > 0 && g !== null && v - g > 0; };
export function doubts(d: Draft): string[] {
  const o: string[] = [];
  if (!d.name.trim()) o.push('nome mancante');
  if (!/^\d+([.,]\d+)*$/.test(d.qty) || !/[1-9]/.test(d.qty)) o.push('quantità da completare');
  const g = parseCents(d.gain), p = parseCents(d.pct);
  if (g === null) o.push('guadagno da completare');
  if (p === null) o.push('percentuale da completare');
  if (g !== null && p !== null && Math.sign(g) !== Math.sign(p) && g !== 0 && p !== 0) o.push('guadagno e percentuale hanno segno opposto');
  const c = parseCents(d.cost), v = parseCents(d.value);
  if ((d.cost && c === null) || (d.value && v === null)) o.push('valore di carico o di mercato non leggibile');
  if (g !== null && c !== null && v !== null && Math.abs(c + g - v) > 1) o.push('carico più guadagno non dà il valore di mercato');
  if (g !== null && p !== null && c !== null && !fits(g, c, p)) o.push('la percentuale non torna con il valore di carico');
  return o;
}
const DETAILS = ['pmc', 'cost', 'value', 'type'] as const;
/** Unisce piu' schermate. La stessa riga conta una volta, anche se in una e' tagliata; valori diversi vengono segnalati. */
export function merge(shots: { total: Total | null; rows: Draft[] }[]): { total: Total | null; rows: Draft[]; repeated: number; clash: boolean } {
  let rows: Draft[] = [];
  let repeated = 0;
  const numbers = (a: Draft, b: Draft) => !!a.gain && a.qty === b.qty && a.gain === b.gain && a.pct === b.pct;
  for (const shot of shots) {
    const before = [...rows];
    for (const d of shot.rows) {
      const twin = before.find((r) => numbers(r, d) && (r.name === d.name || !r.name || !d.name));
      if (twin) {
        repeated++;
        twin.name ||= d.name;
        for (const k of DETAILS) twin[k] ||= d[k];
        twin.doubts = doubts(twin);
        continue;
      }
      if (d.name && rows.some((r) => r.name === d.name)) d.doubts = [...d.doubts, 'titolo già presente con valori diversi'];
      rows.push(d);
    }
  }
  const totals = shots.map((s) => s.total).filter((t): t is Total => !!t);
  return { total: totals[0] ?? null, rows, repeated, clash: totals.some((t) => t.value !== totals[0].value) };
}
