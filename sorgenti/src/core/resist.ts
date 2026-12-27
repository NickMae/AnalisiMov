/** Prova di resistenza: calo dei mercati, meno reddito e una spesa imprevista tutti insieme. */
export interface Shock { drop: number; income: number; hit: number }
export interface Body { cash: number; invested: number; in: number; fixed: number; variable: number; pac: number; cuts: number }
export const LIMIT = 120;
/** Mesi coperti dalla sola liquidita' e poi vendendo gli investimenti ai prezzi scesi. Null: regge oltre dieci anni. */
export function hold(b: Body, s: Shock): { cash: number | null; all: number | null; gap: number; short: number } {
  const gap = b.fixed + b.variable + b.pac - b.in * (1 - s.income / 100); const cash = b.cash - s.hit; const inv = b.invested * (1 - s.drop / 100); const short = Math.max(0, -cash - inv); const m = (v: number, g: number) => (g <= 0 ? (v >= 0 ? null : 0) : v <= 0 ? 0 : v / g > LIMIT ? null : v / g);
  // Quando la liquidita' finisce i PAC si fermano da soli: vendere titoli per ricomprarli non avrebbe senso.
  const a = m(cash, gap); if (a === null) return { cash: null, all: null, gap, short }; const bare = gap - b.pac; const rest = Math.max(0, inv + Math.min(0, cash)); const more = m(rest, bare); return { cash: a, all: more === null ? null : a + more > LIMIT ? null : a + more, gap, short };
}
export interface Move { id: 'pac' | 'tagli' | 'variabili' | 'cuscino'; title: string; gain: number | null; now: number | null }
/** Una mossa alla volta: quanti mesi in piu' di sola liquidita'. `gain` null: da sola basta a reggere oltre dieci anni. */
export function moves(b: Body, s: Shock, extra: number): Move[] {
  const base = hold(b, s).cash; if (base === null) return []; const t = (id: Move['id'], title: string, n: Body): Move => { const r = hold(n, s).cash; return { id, title, now: r, gain: r === null ? null : r - base }; };
  return [...(b.pac ? [t('pac', 'Fermare i PAC', { ...b, pac: 0 })] : []), ...(b.cuts ? [t('tagli', 'Disdire i pagamenti che hai segnato da tagliare', { ...b, fixed: b.fixed - b.cuts })] : []), t('variabili', 'Ridurre del 15% le spese variabili', { ...b, variable: b.variable * 0.85 }), t('cuscino', 'Avere un mese di spese in più da parte', { ...b, cash: b.cash + extra })].filter((x) => x.gain === null || x.gain > 0.05).sort((x, y) => (y.gain ?? 1e9) - (x.gain ?? 1e9));
}
