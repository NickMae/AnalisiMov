import type { Movement } from './intesa';
import { diffDays } from './dates';

/** Carta prepagata seguita dall'utente. `from`: prima di quel giorno vale la regola vecchia, cioe' conta la ricarica come spesa. */
export interface Card { id: string; name: string; digits?: string; from: string; alias?: string }
/** Cifre con cui riconoscerla: quelle scritte, altrimenti quelle nel nome ("Superflash 1234"). */
export const digitsOf = (c: Card) => c.digits ?? /(?:^|\D)(\d{4})(?:\D|$)/.exec(c.name)?.[1] ?? /(?:\s|\/\d*)(\d{4})$/.exec(c.id)?.[1] ?? null;
/** Tutti i gruppi di cifre di "Carta SuperFlash 1234 / 56789012": vale sia il numero della carta sia quello del rapporto. */
const ends = (s: string) => [...s.matchAll(/\d{4,}/g)].map((m) => m[0].slice(-4));
/** Carta corrispondente a "Conto o carta" della banca: stesso nome o stesse ultime quattro cifre. */
export const cardOf = (account: string, cards: Card[]) => cards.find((c) => c.id === account || c.alias === account) ?? cards.find((c) => { const d = digitsOf(c); return !!d && /^carta/i.test(account) && ends(account).includes(d); }) ?? null;
export const isTopUp = (m: Pick<Movement, 'title' | 'details'>) => { const t = `${m.title} ${m.details}`; return /\bricaric/i.test(t) && /cart|prepag|superflash|flash/i.test(t) && !/telef|cellul|tim\b|vodafone|iliad|windtre|\bho\b/i.test(t); };
export interface TopUps { inner: Set<string>; extra: Movement[]; pairs: { out: Movement; in: Movement }[]; pending: { in: Movement; maybe: Movement[] }[]; which: Movement[] }
/**
 * Una ricarica ha due facce: esce dal conto ed entra nella carta. Regola unica: o si tolgono tutte e due da spese ed entrate, o restano tutte e due.
 * Mai una sola, altrimenti la stessa spesa conterebbe due volte. I saldi invece si muovono sempre da entrambi i lati.
 */
export function topUps(account: Movement[], card: Movement[], cards: Card[], chosen: Record<string, string>): TopUps {
  const r: TopUps = { inner: new Set(), extra: [], pairs: [], pending: [], which: [] }; if (!cards.length) return r; const used = new Set<string>(); const outs = account.filter((m) => m.cents < 0 && m.kind !== 'salvadanaio' && m.kind !== 'commissione'); const gap = (a: Movement, b: Movement) => Math.abs(diffDays(a.date, b.date));
  const link = (o: Movement, i: Movement) => { used.add(o.key); used.add(i.key); r.inner.add(o.key); r.inner.add(i.key); r.pairs.push({ out: o, in: i }); };
  const entry = (o: Movement, id: string, days: number) => card.filter((x) => x.account === id && x.cents === -o.cents && !used.has(x.key) && gap(o, x) <= days).sort((a, b) => gap(o, a) - gap(o, b))[0];
  /** Quale carta: quella indicata, l'unica, quella con le cifre nel testo, o l'unica che ha ricevuto quella somma in quei giorni. */
  const goal = (o: Movement) => { const p = chosen[o.key]; if (p === '') return null; if (p) return cards.find((c) => c.id === p) ?? null; if (!isTopUp(o)) return null; if (cards.length === 1) return cards[0]; const text = `${o.title} ${o.details}`; const named = cards.filter((c) => { const d = digitsOf(c); return !!d && new RegExp(`(^|\\D|[xX*])${d}(\\D|$)`).test(text); }); if (named.length === 1) return named[0]; const got = cards.filter((c) => entry(o, c.id, 5)); return got.length === 1 ? got[0] : null; };
  // 1. Uscite dal conto riconosciute dal testo o indicate dall'utente. Prima si cercano le entrate vere, poi si ricavano quelle mancanti.
  const sure = outs.flatMap((o) => { const c = goal(o); return c ? [{ o, c }] : []; }); for (const { o, c } of sure) { const i = entry(o, c.id, chosen[o.key] ? 15 : 5); if (i) link(o, i); else { /* commissione compresa nell'uscita */ const f = card.filter((x) => x.account === c.id && /\bricaric/i.test(x.title) && x.cents > 0 && !used.has(x.key) && gap(o, x) <= 3 && -o.cents > x.cents && -o.cents - x.cents <= 300); if (f.length === 1) link(o, f[0]); } }
  // 2. Entrate "ricarica" sulla carta la cui uscita sul conto ha un testo diverso: si abbinano solo se c'e' un unico candidato.
  const top = card.filter((m) => m.cents > 0 && /\bricaric/i.test(`${m.title} ${m.details}`)).sort((a, b) => a.date.localeCompare(b.date)); const free = (i: Movement, days: number) => outs.filter((o) => !used.has(o.key) && chosen[o.key] !== '' && o.cents === -i.cents && gap(o, i) <= days);
  for (const i of top) if (!used.has(i.key)) { const l = free(i, 3), day = l.filter((o) => o.date === i.date); const o = day.length === 1 ? day[0] : l.length === 1 ? l[0] : null; const rivals = o ? top.filter((x) => x !== i && !used.has(x.key) && x.cents === i.cents && gap(o, x) <= 3).length : 0; if (o && !rivals) link(o, i); }
  // 3. Uscita certa senza entrata visibile: l'entrata si ricava, una volta sola.
  for (const { o, c } of sure) if (!used.has(o.key) && o.date >= c.from) { const i: Movement = { ...o, key: 'r:' + o.key, account: c.id, cents: -o.cents, title: 'Ricarica dal conto', details: '', category: '', kind: 'altro', ident: null, disp: null }; r.extra.push(i); link(o, i); }
  // 4. Entrata senza la sua uscita: restano tutte e due nei conti e si chiede all'utente.
  for (const i of top) if (!used.has(i.key)) r.pending.push({ in: i, maybe: free(i, 15).sort((a, b) => gap(a, i) - gap(b, i)).slice(0, 4) });
  // 5. Ricarica riconosciuta sul conto, ma con piu' carte non si sa quale.
  if (cards.length > 1) for (const o of outs) if (!used.has(o.key) && !chosen[o.key] && chosen[o.key] !== '' && isTopUp(o) && cards.some((c) => o.date >= c.from)) r.which.push(o);
  return r;
}
