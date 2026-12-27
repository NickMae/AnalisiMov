import type { Item } from './categories';
import { addDays, diffDays, sameDay } from './dates';

export type Choice3 = 'seguo' | 'no' | 'dopo';
/** Cosa e' stato consigliato, cosa ha scelto l'utente e perche'. I numeri sono quelli del giorno: non si riscrivono. */
export interface Entry { id: string; at: string; tip: string; title: string; choice: Choice3; why: string; kind: 'vendi' | 'compra' | 'taglio' | 'altro'; name?: string; qty?: number; price?: number; shop?: string; cents?: number; /** Primo addebito atteso dopo la scelta, ogni quanti mesi, e da quale conto: servono a controllare che la disdetta sia riuscita. */ next?: string; every?: number; account?: string; date: string }
export const CHOICE: Record<Choice3, string> = { seguo: 'Lo seguo', no: 'Non lo seguo', dopo: 'Ci penso' };
/** Risparmio vero di una disdetta: addebiti attesi meno addebiti arrivati, solo fin dove arrivano i movimenti di quel conto. */
export function saved(e: Entry, items: Item[], to: string): { cents: number; missed: number; came: number; asOf: string } | null {
  if (e.kind !== 'taglio' || !e.shop || !e.next || !e.every || !e.cents) return null; let end = ''; for (const i of items) if ((!e.account || i.account === e.account) && i.date > end) end = i.date; if (end > to) end = to; if (end <= e.at.slice(0, 10)) return null;
  let due = 0; for (let k = 0; k < 400; k++) { if (addDays(sameDay(e.next, k * e.every), 5) > end) break; due++; } const came = items.filter((i) => i.shop === e.shop && i.cents < 0 && i.date > e.at.slice(0, 10) && i.date <= end).length; const missed = Math.max(0, due - came); return { cents: missed * Math.abs(e.cents), missed, came, asOf: end };
}
/** Un consiglio deciso non si ripropone per 90 giorni, uno rimandato per 14. */
export const settled = (l: Entry[], tip: string, now: string) => l.some((e) => e.tip === tip && diffDays(e.at.slice(0, 10), now) < (e.choice === 'dopo' ? 14 : 90));
export const MARKS = [3, 6, 12] as const;
/** `gain`: quanto avrebbe reso seguire il consiglio rispetto a non fare nulla. Null: non misurabile, e si dice perche'. */
export interface Result { months: number; due: string; state: 'presto' | 'misurato' | 'assente'; gain: number | null; text: string }
export interface Ctx { now: string; asOf: string | null; items: Item[]; priceAt: (name: string, date: string) => { price: number; date: string } | null; euro: (c: number) => string }
export function outcome(e: Entry, months: number, x: Ctx): Result {
  const due = sameDay(e.at.slice(0, 10), months); const no = (text: string): Result => ({ months, due, state: 'assente', gain: null, text }); if (due > x.now) return { months, due, state: 'presto', gain: null, text: '' };
  if (e.kind === 'taglio') {
    const s = saved(e, x.items, x.asOf && x.asOf < due ? x.asOf : due); if (!s || s.asOf < addDays(due, -10)) return no('Servono movimenti più recenti di quel conto.'); return { months, due, state: 'misurato', gain: s.cents, text: s.came ? `Ancora addebitato ${s.came} ${s.came === 1 ? 'volta' : 'volte'}${s.cents ? '' : ': nessun risparmio finora'}.` : s.missed ? `${s.missed === 1 ? 'Un addebito atteso non è arrivato' : `${s.missed} addebiti attesi non sono arrivati`}: risparmio vero.` : 'Il prossimo rinnovo non è ancora arrivato.' };
  }
  if ((e.kind === 'vendi' || e.kind === 'compra') && e.name && e.qty && e.price) { const p = x.priceAt(e.name, due); if (!p) return no('Manca un prezzo vicino a quella data.'); const g = Math.round((p.price - e.price) * e.qty * (e.kind === 'compra' ? 1 : -1)); return { months, due, state: 'misurato', gain: g, text: `Prezzo da ${x.euro(Math.round(e.price))} a ${x.euro(Math.round(p.price))}. ${g === 0 ? 'Seguirlo non cambiava nulla.' : `Seguirlo ${g > 0 ? 'rendeva' : 'costava'} ${x.euro(Math.abs(g))} rispetto a non fare nulla${g < 0 ? ': qui l’app ha sbagliato' : ''}.`} Senza tasse, commissioni e dividendi.` }; }
  return no('Questo tipo di consiglio non si misura in euro.');
}
export const ENOUGH = 10;
/** Bilancio dei consigli a un anno, o all'ultima verifica disponibile. Sotto dieci casi non c'e' giudizio. */
export function tally(l: Entry[], x: Ctx): { n: number; good: number; bad: number; sum: number; enough: boolean } {
  const g = l.flatMap((e) => { const r = [...MARKS].reverse().map((m) => outcome(e, m, x)).find((k) => k.state === 'misurato'); return r ? [r.gain!] : []; }); return { n: g.length, good: g.filter((k) => k > 0).length, bad: g.filter((k) => k < 0).length, sum: g.reduce((a, b) => a + b, 0), enough: g.length >= ENOUGH };
}
