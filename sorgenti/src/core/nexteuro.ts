import { monthlyLeft, pension, reserve, type Input } from './advice';
import { addDays, diffDays, sum } from './dates';
import type { Goal } from './db';
import { monthlyFor } from './invest';
import { upcoming } from './pac';
import { path, type Step1 } from './rebalance';

export type Use = 'riserva' | 'spese' | 'obiettivi' | 'pac' | 'pensione' | 'riequilibrio' | 'resto';
/** `need` null: non confrontabile, manca un dato. */
export interface Line1 { id: Use; title: string; need: number | null; give: number; why: string; gain?: number }
export interface Ask1 { free: number; lock: boolean; paid: number | null; rate: number | null }
export interface Plan1 { lines: Line1[]; buys: Step1[]; known: boolean }
/**
 * Distribuisce soldi gia' compresi nella liquidita'. L'ordine e' fisso e spiegato: prima cio' che evita debiti o vendite forzate, poi cio' che ha
 * una data, poi il beneficio fiscale certo ma vincolato, infine gli investimenti.
 */
export function nextEuro(a: Ask1, x: Input, goals: Goal[], targets: Record<string, number>, other: number): Plan1 {
  const { euro } = x; const r = reserve(x); const left0 = r.liquid - a.free; let left = Math.max(0, a.free); const lines: Line1[] = []; const put = (id: Use, title: string, need: number | null, why: string, gain?: (give: number) => number) => { const give = need === null ? 0 : Math.min(left, Math.max(0, Math.round(need))); left -= give; lines.push({ id, title, need: need === null ? null : Math.max(0, Math.round(need)), give, why, ...(gain && give ? { gain: Math.round(gain(give)) } : {}) }); };
  put('riserva', 'Riserva per imprevisti', r.known ? r.cushion - left0 : null, !r.known ? 'Mancano il saldo del conto o un mese completo di movimenti.' : left0 >= r.cushion ? `Già coperta: senza questi soldi restano ${euro(Math.round(left0))}, la riserva è ${euro(Math.round(r.cushion))}.` : `Prima di tutto: senza, un imprevisto ti farebbe vendere titoli nel momento sbagliato. La riserva è ${euro(Math.round(r.cushion))}.`);
  const spare = r.known ? Math.max(0, left0 - r.cushion) : 0; const planned = x.planned ?? 0; put('spese', 'Spese in arrivo', planned ? planned - spare : 0, planned ? `Hai previsto ${euro(planned)} entro un anno. Soldi con una data vicina non si investono.` : 'Nessuna spesa prevista entro un anno. Se ne hai, scrivile in Simula il futuro.');
  const open = goals.filter((g) => g.date > x.now && g.have < g.target); const month = sum(open.map((g) => monthlyFor(g.target, g.have, Math.max(1, Math.round(diffDays(x.now, g.date) / 30.44)), 0))); put('obiettivi', 'I tuoi obiettivi', month, open.length ? `È la quota di questo mese per ${open.map((g) => g.name).join(', ')}.` : 'Nessun obiettivo aperto.');
  const due = sum(upcoming(x.pacs, x.now, addDays(x.now, 30)).map((k) => k.cents + k.pac.fee)); const keep = monthlyLeft(x)?.left ?? null; put('pac', 'PAC del prossimo mese', due && keep === null ? null : due - Math.max(0, keep ?? 0), !due ? 'Nessuna rata nei prossimi 30 giorni.' : keep === null ? 'Non so quanto ti resta ogni mese.' : due <= keep ? `Le rate, ${euro(due)}, sono già coperte da quello che ti resta in un mese normale.` : `Le rate sono ${euro(due)}, in un mese normale te ne restano ${euro(Math.round(Math.max(0, keep)))}.`);
  if (!a.lock) put('pensione', 'Fondo pensione', 0, 'Hai detto che questi soldi non devono restare vincolati fino alla pensione.'); else if (a.paid === null || a.rate === null) put('pensione', 'Fondo pensione', null, 'Scrivi quanto hai già versato quest’anno e la tua aliquota: senza, il risparmio fiscale non si può confrontare.'); else { const room = pension(a.paid, 0, a.rate).room; put('pensione', 'Fondo pensione', room, room ? 'Il risparmio sulle tasse è quasi certo, il rendimento no. Per questo viene prima degli altri investimenti, ma i soldi restano bloccati.' : 'Hai già raggiunto il massimo deducibile.', (g) => (g * a.rate!) / 100); }
  const can = left; const p = Object.keys(targets).length && can > 0 ? path(x.rows, other, targets, can, 1) : null; const buys = p?.first ?? []; put('riequilibrio', 'Titoli sotto il peso scelto', !Object.keys(targets).length ? null : sum(buys.map((b) => b.cents)), !Object.keys(targets).length ? 'Non hai scritto quanto vuoi avere di ogni titolo: fallo in Consigli, Titoli.' : buys.length ? 'Quote intere di ciò che manca di più, senza vendere nulla.' : can > 0 ? 'Nessun titolo è abbastanza sotto il suo peso, o una quota costa più di quanto resta.' : 'Non resta nulla per questo passo.');
  lines.push({ id: 'resto', title: 'Resta da decidere', need: null, give: left, why: left ? 'Nessuna urgenza: puoi lasciarli fermi, su un deposito, o guardare le Idee.' : 'Tutto assegnato.' }); return { lines, buys, known: r.known };
}
