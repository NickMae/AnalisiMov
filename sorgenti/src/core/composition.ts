import { colName, detectKind, readWorkbook } from './xlsx';

export interface Piece { n: string; w: number; i?: string; s?: string; c?: string; y?: string }
export interface Composition { id: number; holding: string; file: string; sha: string; at: string; date: string; pieces: Piece[]; total: number }
export type Role = 'name' | 'weight' | 'isin' | 'sector' | 'country' | 'currency';
export type Mapping = { header: number } & Record<Role, number>;
const HEAD: Record<Role, RegExp> = {
  weight: /weight|peso|ponderaz|gewicht|% (of|del)|% (net|fund)/i, name: /^(name|nome|holding|holding name|holdings|issuer|emittente|security|security name|titolo|descrizione|constituent|component)/i,
  isin: /isin/i, sector: /sector|settore/i, country: /location|country|paese|region/i, currency: /^(market )?(currency|valuta|divisa)/i };

export function parseCsv(text: string): string[][] {
  const head = text.slice(0, 20000).split('\n').slice(0, 40).join('\n');
  const sep = ([',', ';', '\t'] as const).map((s) => [s, head.split(s).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = []; let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((c) => c.replace(/[\u00a0\ufeff]/g, ' ').trim()));
}
export function readTable(bytes: Uint8Array): string[][] {
  if (bytes.length > 20 * 1024 * 1024) throw new Error('FILE_TROPPO_GRANDE');
  const k = detectKind(bytes);
  if (k === 'xls' || k === 'html') throw new Error(k === 'xls' ? 'FORMATO_XLS' : 'FORMATO_HTML');
  if (k === 'xlsx') {
    const s = readWorkbook(bytes).sheets.sort((a, b) => b.rows.length - a.rows.length)[0];
    if (!s?.rows.length) throw new Error('FILE_VUOTO');
    return s.rows.map((r) => { const o: string[] = []; for (const c of r.cells) o[c.c] = c.v.trim(); return Array.from(o, (x) => x ?? ''); });
  }
  let t: string; try { t = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { t = new TextDecoder('windows-1252').decode(bytes); }
  return parseCsv(t);
}
export function guess(rows: string[][]): Mapping | null {
  for (let h = 0; h < Math.min(rows.length, 60); h++) {
    const at = (r: Role) => rows[h].findIndex((c) => HEAD[r].test(c));
    if (at('weight') >= 0 && at('name') >= 0) return { header: h, name: at('name'), weight: at('weight'), isin: at('isin'), sector: at('sector'), country: at('country'), currency: at('currency') };
  }
  return null;
}
/** "5.92", "5,92%", "1,234.5": l'ultimo separatore e' quello decimale. */
export function num(s: string): number | null {
  const t = s.replace(/[%\s]/g, ''); if (!/^-?[\d.,]+(e-?\d+)?$/i.test(t)) return null;
  const d = Math.max(t.lastIndexOf('.'), t.lastIndexOf(','));
  const n = Number(d < 0 ? t : t.slice(0, d).replace(/[.,]/g, '') + '.' + t.slice(d + 1)); return Number.isFinite(n) ? n : null;
}
export function build(rows: string[][], m: Mapping): { pieces: Piece[]; total: number; skipped: number } {
  const get = (r: string[], k: number) => (k >= 0 ? (r[k] ?? '').trim() : ''); const real = (s: string) => (s && s !== '-' && s !== '--' ? s : undefined);
  let skipped = 0; const list: Piece[] = [];
  for (const r of rows.slice(m.header + 1)) {
    const n = get(r, m.name), w = num(get(r, m.weight));
    if (!n || w === null) { if (r.some((c) => c)) skipped++; continue; }
    if (w <= 0 || /^(total|totale)/i.test(n)) continue;
    const i = get(r, m.isin).toUpperCase();
    list.push({ n, w, ...(/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(i) ? { i } : {}), ...(real(get(r, m.sector)) ? { s: get(r, m.sector) } : {}), ...(real(get(r, m.country)) ? { c: get(r, m.country) } : {}), ...(real(get(r, m.currency)) ? { y: get(r, m.currency) } : {}) });
  }
  const t = list.reduce((a, p) => a + p.w, 0);
  // Pesi scritti come frazione (0,0571) invece che in percentuale.
  const k = t > 0 && t <= 1.5 ? 100 : 1;
  return { pieces: list.map((p) => ({ ...p, w: p.w * k })), total: t * k, skipped };
}
export const columns = (rows: string[][], header: number) => Array.from({ length: Math.max(...rows.slice(header, header + 5).map((r) => r.length)) }, (_, i) => ({ i, name: rows[header]?.[i] || `Colonna ${colName(i)}` }));

const DROP = new Set(['INC', 'CORP', 'CORPORATION', 'CO', 'COMPANY', 'PLC', 'SA', 'NV', 'AG', 'SE', 'SPA', 'LTD', 'LIMITED', 'HOLDING', 'HOLDINGS', 'GROUP', 'CLASS', 'A', 'B', 'C', 'ADR', 'REIT', 'THE', 'COM', 'REG', 'ORD']);
export const company = (s: string) => s.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z0-9 ]+/g, ' ').split(/\s+/).filter((w) => w && !DROP.has(w)).join(' ');
const keyOf = (p: Piece) => p.i ?? company(p.n);
/** Somma, titolo per titolo, del peso minore tra i due ETF. */
export function overlap(a: Piece[], b: Piece[]): { pct: number; common: { n: string; a: number; b: number }[] } {
  const both = a.some((p) => p.i) && b.some((p) => p.i); const k = (p: Piece) => (both ? keyOf(p) : company(p.n));
  const m = new Map<string, { n: string; w: number }>(); for (const p of a) { const x = m.get(k(p)); m.set(k(p), { n: p.n, w: (x?.w ?? 0) + p.w }); }
  const common = b.filter((p) => m.has(k(p))).map((p) => ({ n: m.get(k(p))!.n, a: m.get(k(p))!.w, b: p.w }));
  return { pct: common.reduce((s, c) => s + Math.min(c.a, c.b), 0), common: common.sort((x, y) => Math.min(y.a, y.b) - Math.min(x.a, x.b)) };
}
/** Emittenti diversi scrivono la stessa voce in lingue diverse: senza questa tabella "United States" e "Stati Uniti" conterebbero separati. */
const SAME: Record<string, string> = Object.fromEntries(([['Stati Uniti', 'united states', 'usa', 'us', 'united states of america'], ['Regno Unito', 'united kingdom', 'uk', 'great britain'], ['Germania', 'germany'], ['Francia', 'france'], ['Italia', 'italy'], ['Spagna', 'spain'], ['Svizzera', 'switzerland'], ['Paesi Bassi', 'netherlands', 'olanda'], ['Svezia', 'sweden'], ['Norvegia', 'norway'], ['Danimarca', 'denmark'], ['Finlandia', 'finland'], ['Belgio', 'belgium'], ['Irlanda', 'ireland'], ['Giappone', 'japan'], ['Cina', 'china'], ['Corea del Sud', 'korea (south)', 'south korea', 'korea', 'corea'], ['Taiwan', 'taiwan', 'taiwan, province of china'], ['India', 'india'], ['Brasile', 'brazil'], ['Messico', 'mexico'], ['Sudafrica', 'south africa'], ['Arabia Saudita', 'saudi arabia'], ['Australia', 'australia'], ['Canada', 'canada'], ['Singapore', 'singapore'], ['Israele', 'israel'], ['Turchia', 'turkey', 'turkiye', 'türkiye'],
  ['Tecnologia', 'information technology', 'technology', 'it', 'informatica', 'tecnologia informatica', "tecnologia dell'informazione", 'information tech'], ['Finanza', 'financials', 'financial services', 'finanziari', 'finanza', 'servizi finanziari'], ['Salute', 'health care', 'healthcare', 'salute', 'assistenza sanitaria', 'sanità', 'pharmaceuticals, biotechnology & life sciences'], ['Industria', 'industrials', 'industriali', 'beni industriali', 'industria'], ['Consumi ciclici', 'consumer discretionary', 'consumer cyclical', 'consumi discrezionali', 'beni voluttuari', 'generi voluttuari'], ['Consumi di base', 'consumer staples', 'consumer defensive', 'beni di prima necessità', 'generi di largo consumo', 'beni di consumo primari'], ['Comunicazioni', 'communication services', 'communication', 'comunicazione', 'servizi di comunicazione', 'telecommunications'], ['Energia', 'energy', 'energia'], ['Materiali', 'materials', 'basic materials', 'materiali', 'materie prime'], ['Servizi pubblici', 'utilities', 'servizi di pubblica utilità', 'servizi pubblici'], ['Immobiliare', 'real estate', 'immobiliare', 'immobili']] as string[][]).flatMap(([to, ...l]) => l.map((x) => [x, to])));
export const tidy = (s: string) => SAME[s.trim().toLowerCase()] ?? s.trim();
export interface XRay { covered: number; names: { n: string; w: number; via: number; direct: number }[]; sectors: [string, number][]; countries: [string, number][]; currencies: [string, number][]; sectorCover: number; countryCover: number; currencyCover: number }
/** Guarda dentro gli ETF. `weights` in percentuale del portafoglio; le azioni dirette contano come se stesse. */
export function xray(weights: { name: string; w: number; stock: boolean; facts?: { s?: string; c?: string; y?: string } | null }[], comps: Map<string, Composition>): XRay {
  const names = new Map<string, { n: string; w: number; via: Set<string>; direct: number }>(); const sec = new Map<string, number>(), cou = new Map<string, number>(), cur = new Map<string, number>();
  let covered = 0, sc = 0, cc = 0, yc = 0; const put = (p: { s?: string; c?: string; y?: string }, w: number) => { if (p.s) { const k = tidy(p.s); sec.set(k, (sec.get(k) ?? 0) + w); sc += w; } if (p.c) { const k = tidy(p.c); cou.set(k, (cou.get(k) ?? 0) + w); cc += w; } if (p.y) { const k = tidy(p.y); cur.set(k, (cur.get(k) ?? 0) + w); yc += w; } };
  const add = (k: string, n: string, w: number, via: string, own = false) => { const x = names.get(k) ?? { n, w: 0, via: new Set<string>(), direct: 0 }; x.w += w; x.via.add(via); if (own) x.direct += w; names.set(k, x); };
  for (const h of weights) {
    const c = comps.get(h.name); if (!c) continue;
    const f = h.w / Math.max(100, c.total); covered += Math.min(h.w, f * c.total);
    for (const p of c.pieces) { const w = f * p.w; add(company(p.n), p.n, w, h.name); put(p, w); }
  }
  for (const h of weights) if (h.stock && !comps.has(h.name)) { const k = company(h.name); const hit = [...names.keys()].find((x) => x === k || (k.length >= 5 && x.startsWith(k))); add(hit ?? k, hit ? names.get(hit)!.n : h.name, h.w, h.name, true); covered += h.w; if (h.facts) put(h.facts, h.w); }
  const top = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1]);
  return { covered, names: [...names.values()].map((x) => ({ n: x.n, w: x.w, via: x.via.size, direct: x.direct })).sort((a, b) => b.w - a.w), sectors: top(sec), countries: top(cou), currencies: top(cur), sectorCover: sc, countryCover: cc, currencyCover: yc };
}
