import type { Tip } from './advice';
import { addDays, diffDays } from './dates';

export type Sure = 'alta' | 'media' | 'bassa';
/** Su cosa si regge un consiglio: data dei dati, affidabilita' e cosa lo farebbe cambiare. */
export interface Basis { date: string; from: 'movimenti' | 'titoli' | 'prezzi'; trust: Sure; flip: string }
/** Oltre questi giorni un consiglio si sospende: i movimenti e i titoli si aggiornano circa ogni mese, i prezzi ogni settimana. */
export const FRESH = { movimenti: 35, titoli: 35, prezzi: 14 } as const;
export const stale = (b: Basis, now: string) => diffDays(b.date, now) > FRESH[b.from];
export const expires = (b: Basis) => addDays(b.date, FRESH[b.from]);

const FLIP: [RegExp, string][] = [
  [/^commissioni$/, 'Un piano della banca con canone o commissioni diverse.'], [/^liquidita$/, 'Una spesa prevista, un obiettivo nuovo o un saldo più basso negli ultimi 60 giorni.'], [/^riserva$/, 'Un saldo più alto, o meno mesi di riserva nelle tue ipotesi.'], [/^bollo$/, 'Una giacenza media diversa nei prossimi 90 giorni, o altri conti nella stessa banca.'],
  [/^tagli$/, 'La fine degli addebiti, o se dici che ti servono ancora.'], [/^rincaro:/, 'Un addebito tornato al prezzo di prima, o se scegli di tenerlo.'], [/^doppio:/, 'Un rimborso, o se riconosci entrambi i pagamenti.'], [/^cresce:/, 'Il prossimo mese completo, se torna al livello di prima.'], [/^utenze$/, 'Un contratto nuovo o consumi diversi.'], [/^pac-costi$/, 'Rate più grandi, meno frequenti o senza commissione.'], [/^pac-saldo:/, 'Un saldo aggiornato o soldi spostati su quel conto.'], [/^pac-ritmo$/, 'Rate più basse o un mese tipo con più margine.'], [/^piccole$/, 'I pagamenti dei prossimi 90 giorni.']];
/** `months`: mesi completi caricati. Con meno di sei le medie contano poco. */
export function basisOf(t: Tip, moves: string | null, titles: string | null, months: number): Basis {
  const folio = t.area === 'portafoglio'; const date = (folio ? titles : moves) ?? '1970-01-01';
  return { date, from: folio ? 'titoli' : 'movimenti', trust: folio ? 'alta' : t.sure ? (months >= 6 ? 'alta' : 'media') : months >= 6 ? 'media' : 'bassa', flip: folio ? 'Un acquisto, una vendita o prezzi che spostano i pesi.' : FLIP.find(([r]) => r.test(t.id))?.[1] ?? 'Nuovi movimenti.' };
}
