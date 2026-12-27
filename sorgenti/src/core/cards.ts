import type { Movement } from './intesa';
import { diffDays } from './dates';

/** Carta prepagata seguita dall'utente. `from`: prima di quel giorno vale la regola vecchia, cioe' conta la ricarica come spesa. */
export interface Card { id: string; name: string; digits?: string; from: string }
const tail = (s: string) => /(\d{4})\D*$/.exec(s)?.[1] ?? null;
/** Carta corrispondente a "Conto o carta" della banca: stesso nome o stesse ultime quattro cifre. */
export const cardOf = (account: string, cards: Card[]) => cards.find((c) => c.id === account) ?? cards.find((c) => { const t = tail(account); return !!t && t === (c.digits ?? tail(c.id)); }) ?? null;
export const isTopUp = (m: Pick<Movement, 'title' | 'details'>) => { const t = `${m.title} ${m.details}`; return /\bricaric/i.test(t) && /cart|prepag|superflash|flash/i.test(t) && !/telef|cellul|tim\b|vodafone|iliad|windtre|\bho\b/i.test(t); };
/**
 * Con una carta seguita la spesa e' quella fatta con la carta. La ricarica e' uno spostamento tra due conti propri: esce dal conto, entra nella carta.
 * Se la banca non mostra l'entrata sulla carta, la si ricava dall'uscita, una volta sola.
 */
export function topUps(account: Movement[], card: Movement[], cards: Card[], chosen: Record<string, string>): { inner: Set<string>; extra: Movement[] } {
  const inner = new Set<string>(), extra: Movement[] = [], used = new Set<string>(); if (!cards.length) return { inner, extra };
  for (const m of card) if (m.cents > 0 && /\bricaric/i.test(m.title + ' ' + m.details)) inner.add(m.key);
  for (const m of account) {
    if (m.cents >= 0) continue; const pick = chosen[m.key]; if (pick === '') continue; const c = pick ? cards.find((x) => x.id === pick) : cards.length === 1 && isTopUp(m) ? cards[0] : null; if (!c || m.date < c.from) continue;
    inner.add(m.key); const hit = card.find((x) => x.account === c.id && x.cents === -m.cents && !used.has(x.key) && Math.abs(diffDays(m.date, x.date)) <= 5); if (hit) { used.add(hit.key); inner.add(hit.key); continue; }
    const key = 'r:' + m.key; inner.add(key); extra.push({ ...m, key, account: c.id, cents: -m.cents, title: 'Ricarica dal conto', details: '', category: '', kind: 'altro', ident: null, disp: null });
  }
  return { inner, extra };
}
