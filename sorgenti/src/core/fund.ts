/** Schermata "Dettaglio fondo" di Intesa, struttura verificata a dicembre 2026. Il nome del fondo non compare: lo scrive l'utente. */
export interface FundShot { value: number; gain: number; qty: string; date: string | null; checked: boolean }
const L = { value: /^controvalore e u/i, cost: /^controvalore di carico/i, price: /^valore ultima quota/i, qty: /^quote possedute/i };
/** "2.345,67", "2.345 o7<" e "12 345": i decimali sono piu' piccoli e il lettore puo' perdere la virgola o scambiare zero e o. */
function digits(s: string, dec: number[]): number | null {
  const t = s.replace(/[oO](?=\d)|(?<=\d)[oO]/g, '0').replace(/[€<>|]/g, ' ').trim(); const m = /^([+\-−–]?)\s?(\d{1,3}(?:\.\d{3})+|\d+)\s?[, ]\s?(\d+)(?!\d)/.exec(t);
  return m && dec.includes(m[3].length) ? Number(`${/[-−–]/.test(m[1]) ? '-' : ''}${m[2].replace(/\./g, '')}.${m[3]}`) : null;
}
export function parseFund(text: string): FundShot | null {
  const l = text.split('\n').map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean); const at = (r: RegExp) => l.findIndex((x) => r.test(x)); const v = at(L.value), q = at(L.qty); if (v < 0 || q < 0) return null;
  const value = digits(l[v + 1] ?? '', [2]); const qty = digits(l[q + 1] ?? '', [1, 2, 3, 4, 5, 6]); if (value === null || qty === null) return null;
  const c = at(L.cost), p = at(L.price); const cost = c < 0 ? null : digits(l[c + 1] ?? '', [2]); const price = p < 0 ? null : digits(l[p + 1] ?? '', [2, 3, 4, 5]);
  const g = /([+\-−–])\s?(\d[\d.]*)\s?,\s?(\d{2})\s?€/.exec(l.slice(v + 2, c > v ? c : v + 4).join(' ')); const shown = g ? Math.round(Number(`${g[2].replace(/\./g, '')}.${g[3]}`) * 100) * (g[1] === '+' ? 1 : -1) : null;
  const V = Math.round(value * 100); const byCost = cost === null ? null : V - Math.round(cost * 100); const gain = shown ?? byCost; if (gain === null) return null;
  const d = p < 0 ? null : /(\d{2})[.\/](\d{2})[.\/](\d{4})/.exec(l[p]); const iso = d ? `${d[3]}-${d[2]}-${d[1]}` : null;
  // Due conferme indipendenti: quote per prezzo, e carico piu' guadagno. L'arrotondamento vale un centesimo.
  const checked = price !== null && Math.abs(Math.round(qty * price * 100) - V) <= Math.max(1, Math.ceil(qty * 0.05)) && shown !== null && byCost !== null && Math.abs(shown - byCost) <= 1;
  return { value: V, gain, qty: qty.toLocaleString('it-IT', { useGrouping: false, maximumFractionDigits: 6 }), date: iso && !Number.isNaN(Date.parse(iso)) ? iso : null, checked };
}
