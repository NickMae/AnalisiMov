// Lettori per le aziende che pubblicano i comunicati solo come pagina web. Se la pagina cambia struttura il risultato e' vuoto, mai inventato.
export interface Voice { t: string; u: string; d: string; body: string }
export const plain = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ').replace(/&lt;[^&]*&gt;/g, ' ').replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const M = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** "December 8, 2026" o "Dec 11, 2026, 08:00 ET" senza dipendere dal fuso del computer. */
export function day(s: string): string | null { const m = /([A-Za-z]{3})[a-z]*\.? (\d{1,2}), (\d{4})/.exec(s); const k = m ? M.indexOf(m[1].toLowerCase()) : -1; return m && k >= 0 ? `${m[3]}-${String(k + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}` : null; }
/** Divide la pagina a ogni collegamento cercato: ogni pezzo arriva fino al successivo, cosi' titolo e data non si mescolano. */
const parts = (h: string, link: RegExp) => { const at = [...h.matchAll(link)]; return at.map((m, i) => ({ u: m[1], x: h.slice(m.index, Math.min(at[i + 1]?.index ?? h.length, m.index + 6000)) })); };
const once = (l: Voice[]) => [...new Map(l.map((v) => [v.u, v])).values()];
export const PAGES: Record<string, (h: string) => Voice[]> = {
  dwave: (h) => once(parts(h, /href="(?:https:\/\/www\.dwavequantum\.com)?(\/news\/[a-z0-9-]+)"/g).flatMap(({ u, x }) => { const t = plain(/<h[2-4][^>]*>([\s\S]*?)<\/h[2-4]>/.exec(x)?.[1] ?? ''), d = day(x); return t && d ? [{ t, u: 'https://www.dwavequantum.com' + u, d, body: '' }] : []; })),
  sanofi: (h) => once([...h.matchAll(/title="([^"]+)"[^>]*?href="(\/en\/media-room\/press-releases\/\d{4}\/(\d{4}-\d{2}-\d{2})[^"]*)"/g)].map((m) => ({ t: plain(m[1]).replace(/^Press Release:\s*/i, ''), u: 'https://www.sanofi.com' + m[2], d: m[3], body: '' }))),
  prn: (h) => once(parts(h, /href="(\/news-releases\/[a-z0-9-]+-\d{9}\.html)"/g).flatMap(({ u, x }) => { const m = /<small[^>]*>([^<]*\d{4}[^<]*)<\/small>\s*([^<]{8,})</.exec(x); const d = m && day(m[1]); return m && d ? [{ t: plain(m[2]), u: 'https://www.prnewswire.com' + u, d, body: '' }] : []; })),
};
