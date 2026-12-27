import type { Row } from './invest';
import type { Rule1 } from './propose';
import type { Card } from './radar';
import type { Test } from './quant';

/** `prezzo`: solo un'informazione sull'andamento. Un ordine nasce soltanto da una regola scritta dall'utente. */
export type Word = 'vendi' | 'riduci' | 'compra' | 'decidi' | 'prezzo' | 'sospeso' | 'tieni';
/** Giudizio su un titolo in parole comuni. `from`: chi lo ha deciso, una scelta dell'utente o la regola sui prezzi. */
export interface Verdict { word: Word; from: 'te' | 'prezzi' | 'nessuno'; head: string; why: string; todo: string; note: string[]; cents: number; qty: number; tag?: 'In calo' | 'In salita' | 'Stabile' }
const R = (n: number) => Math.round(Math.abs(n) * 100); const units = (r: Row) => Number(r.qty.replace(/\./g, '').replace(',', '.')) || 0;
const p1 = (n: number) => n.toFixed(1).replace('.', ',').replace(',0', '') + '%'; const quote = (n: number) => (n < 1 ? 'meno di una quota' : Math.round(n) === 1 ? 'circa una quota' : `circa ${Math.round(n)} quote`);
/** "l'8%", "l'11%", "il 12%": in italiano l'articolo cambia. */
export const art = (n: number) => { const s = String(Math.abs(Math.round(n))); return (/^(8|11$|8\d$|1$)/.test(s) ? "l'" : 'il ') + s + '%'; };
export const dell = (n: number) => art(n).replace(/^l'/, "dell'").replace(/^il /, 'del ');
const year = (m: number) => (R(m) === 0 ? 'nell’ultimo anno è rimasto fermo' : `nell’ultimo anno ${m > 0 ? 'ha guadagnato' : 'ha perso'} ${art(R(m))}`);
const mean = (t: number) => (R(t) === 0 ? 'Oggi costa quanto la sua media degli ultimi nove mesi' : `Oggi costa ${art(R(t))} in ${t > 0 ? 'più' : 'meno'} della sua media degli ultimi nove mesi`);
/** Cosa dicono i soli prezzi, indipendentemente da quanto pesa il titolo. */
export function byPrice(c: Card): Pick<Verdict, 'head' | 'why' | 'todo'> & { word: 'vendi' | 'compra' | 'tieni' } {
  const { trend, mom, hot, call } = c.sig; const why = `${mean(trend)} e ${year(mom)}.`;
  if (c.call === 'vendi') return { word: 'vendi', head: 'Il prezzo scende da mesi', why, todo: 'Se l’avevi comprato per guadagnarci in fretta, valuta di venderne almeno una parte. Se è un investimento di lungo periodo in cui credi ancora, puoi tenerlo, ma non aggiungere altri soldi adesso.' };
  if (c.call === 'compra') return { word: 'compra', head: 'Il prezzo sale da mesi', why, todo: 'Se hai soldi che non ti servono per qualche anno, è un momento favorevole per aggiungerne. Se ne hai già abbastanza, tienilo e basta.' };
  if (call === 'compra') return { word: 'tieni', head: 'Sale, ma ci sono notizie da controllare', why, todo: 'Non venderlo per questo. Prima di aggiungere soldi, leggi le notizie qui sotto.' };
  if (hot) return { word: 'tieni', head: 'È già salito molto', why, todo: 'Tieni quello che hai. Comprarne altro adesso vorrebbe dire pagarlo caro: meglio aspettare che il prezzo si calmi.' };
  return { word: 'tieni', head: 'Non c’è una direzione chiara', why, todo: 'Non fare nulla: un segnale dice sì e l’altro no.' };
}
/** Viene prima quello che ha deciso l'utente; i prezzi parlano solo se lui non ha scritto niente. */
export function verdict(r: Row, rule: Rule1, total: number, c: Card | null, state: 'spento' | 'attesa' | 'ignoto' | 'ok'): Verdict {
  const v = r.value, u = units(r); const size = (x: number) => ({ cents: Math.round(x), qty: v && u ? (x / v) * u : 0 }); const none = { cents: 0, qty: 0 }; const price = c && byPrice(c); const note: string[] = [];
  if (c && !c.s.same) note.push(`I prezzi sono quelli di ${c.s.sym}, un fondo simile quotato in America. Il tuo può comportarsi in modo un po’ diverso.`); if (c && c.row?.value && c.s.same && c.price === null) note.push('Il prezzo scaricato è troppo diverso dal tuo, quindi non lo uso per calcolare quanto hai.');
  if (rule.again === 'no') return { word: 'vendi', from: 'te', head: 'Hai detto che oggi non lo ricompreresti', why: 'Se non lo ricompreresti, tenerlo ha poco senso.', todo: v ? `Vendilo, tutto o un po’ alla volta. Oggi vale ${'{€}'}. Se invece vuoi tenerlo, cambia la tua risposta.` : 'Vendilo, tutto o un po’ alla volta. Se invece vuoi tenerlo, cambia la tua risposta.', note, ...(v ? size(v) : none) };
  if (rule.target !== undefined && v !== null && total > 0) {
    const goal = (rule.target / 100) * total, band = Math.max(1, rule.target * 0.25); const now = `Oggi è il ${p1(r.w)} dei tuoi titoli, tu volevi il ${p1(rule.target)}.`.replace(/il (8|11(?!\d)|1(?!\d))/g, "l'$1");
    if (r.w > rule.target + band) { const s = size(v - goal); return rule.target === 0 ? { word: 'vendi', from: 'te', head: 'Avevi deciso di non averne più', why: 'Hai scritto che deve pesare zero.', todo: 'Vendilo tutto, circa {€}.', note, ...s } : { word: 'riduci', from: 'te', head: 'Ne hai più di quanto volevi', why: now, todo: `Vendine ${quote(s.qty)}, {€}, per tornare alla quantità che avevi scelto. Oppure non venderlo e metti i prossimi versamenti su altro.`, note, ...s }; }
    if (r.w < rule.target - band) { const s = size(goal - v); return { word: 'compra', from: 'te', head: 'Ne hai meno di quanto volevi', why: now, todo: `Comprane ${quote(s.qty)}, {€}, usando i prossimi versamenti.${price?.word === 'vendi' ? ' Il prezzo però scende da mesi: se compri, fallo un po’ alla volta.' : ''}`, note, ...s }; }
    return { word: 'tieni', from: 'te', head: 'Ne hai la quantità giusta', why: now, todo: `Non fare nulla.${price && price.word !== 'tieni' ? ` Solo per informazione: ${price.head.charAt(0).toLowerCase() + price.head.slice(1)}.` : ''}`, note, ...none };
  }
  if (price) return { ...price, word: 'prezzo', tag: c!.sig.call === 'vendi' ? 'In calo' : c!.sig.call === 'compra' ? 'In salita' : 'Stabile', todo: 'Nessuna azione: il prezzo da solo non dice se vendere o comprare. Scrivi quanto ne vuoi avere e ti dirò se ne hai troppo o troppo poco.', from: 'prezzi', note, ...none };
  const ask = 'Intanto dimmi tu quanto ne vuoi avere: ti dirò se ne hai troppo o troppo poco.';
  return { word: 'decidi', from: 'nessuno', head: 'Non posso ancora dirti nulla', why: state === 'spento' ? 'Mi mancano i prezzi: vanno attivati una volta sola, gratis.' : state === 'attesa' ? 'Sto ancora scaricando i suoi prezzi: arrivano entro qualche giorno.' : 'Non è tra i titoli di cui posso scaricare i prezzi.', todo: ask, note, ...none };
}
export const SORT: Word[] = ['vendi', 'riduci', 'compra', 'sospeso', 'decidi', 'prezzo', 'tieni'];
const per = (n: number) => (R(n) === 0 ? 'non avresti guadagnato né perso' : `${n > 0 ? 'avresti guadagnato' : 'avresti perso'} in media ${art(R(n))} all’anno`);
/** Quanto valeva questa regola in passato sullo stesso titolo, con una conclusione netta. */
export function trust(t: Test | null): { good: boolean | null; text: string } {
  if (!t) return { good: null, text: 'Questo titolo ha meno di tre anni di prezzi: non posso controllare se la regola funziona.' }; const y = Math.round(t.years);
  const facts = `Negli ultimi ${y} anni, comprando e vendendo ogni volta che lo diceva la regola, ${per(t.rule)}. Tenendolo sempre, ${per(t.hold)}.`; const d = t.rule - t.hold;
  if (d > 0.005) return { good: true, text: `${facts} Su questo titolo ha funzionato, senza contare le tasse.` }; const drop = `Nel momento peggiore però avresti perso ${art(R(t.ruleDrop))} invece ${dell(R(t.holdDrop))}`;
  if (t.ruleDrop < t.holdDrop - 0.03) return { good: null, text: `${facts} ${d < -0.005 ? `Avresti guadagnato meno. ${drop}.` : `Cambiava poco. ${drop}.`}` };
  return { good: false, text: `${facts} Su questo titolo non è servita: dalle poco peso.` };
}
