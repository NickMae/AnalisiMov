import { CATALOG } from './catalog';
import { isLong, type Long } from './long';
import type { Candle } from './candles';
import { parseBtc } from './paper';

/**
 * Notizie raccolte ogni sei ore da fonti ufficiali e pubblicate in un unico file, uguale per chiunque apra l'app. Il telefono scarica sempre il file
 * intero e cerca i propri titoli da solo: nessuna fonte riceve nomi, ticker o ISIN dell'utente.
 */
export type Kind = 'azienda' | 'autorita' | 'comunicati';
export interface Source { id: string; name: string; kind: Kind; state: 'ok' | 'negato' | 'errore' | 'vuota'; code: number; n: number }
export interface Item1 { t: string; u: string; s: string; d: string; a: string[] }
export interface Feed { v: 1; at: string; sources: Source[]; items: Item1[]; usd: [string, number][]; long?: Long; /** Candele giornaliere di Bitcoin in dollari. */ btc?: Candle[] }

/** Nomi cercati nei titoli. Prudenti: "Visa" da sola indicherebbe anche i visti d'ingresso. */
const WORDS: Record<string, RegExp> = { ABT: /\bAbbott\b(?! Elementary)/, SNY: /\bSanofi\b/, QBTS: /\bD-Wave\b|\bQBTS\b/, IONQ: /\bIonQ\b/, RGTI: /\bRigetti\b|\bRGTI\b/, IBM: /\bIBM\b/, AAPL: /\bApple (Inc|reports|announces|introduces|unveils)\b|\bAAPL\b/, MSFT: /\bMicrosoft\b/, NVDA: /\bNVIDIA\b|\bNvidia\b/, GOOGL: /\bAlphabet\b|\bGoogle\b/, AMZN: /\bAmazon(\.com| Web| announces|\b(?= to\b))/, META: /\bMeta Platforms\b/, TSM: /\bTSMC\b/, ASML: /\bASML\b/, JNJ: /\bJohnson & Johnson\b/, PFE: /\bPfizer\b/, MRK: /\bMerck\b(?!,? KGaA)/, NVO: /\bNovo Nordisk\b/, LLY: /\bEli Lilly\b|\bLilly('s|’s)?\b/, LMT: /\bLockheed Martin\b/, RTX: /\bRTX\b|\bRaytheon\b|\bPratt & Whitney\b/, JPM: /\bJPMorgan\b/, V: /\bVisa Inc\b/, KO: /\bCoca-Cola\b/, PG: /\bProcter & Gamble\b|\bP&G\b/, XOM: /\bExxon ?Mobil\b/i, E: /\bEni\b/, RACE: /\bFerrari\b/, STLA: /\bStellantis\b/,
  AVGO: /\bBroadcom\b/, ORCL: /\bOracle (announces|reports|Corp|to)\b/, CRM: /\bSalesforce\b/, AMD: /\bAMD\b/, ADBE: /\bAdobe\b/, QCOM: /\bQualcomm\b/, INTC: /\bIntel (Corp|announces|reports|to)\b/, SAP: /\bSAP SE\b/, CSCO: /\bCisco\b/, PLTR: /\bPalantir\b/, SOUN: /\bSoundHound AI\b/, QUBT: /\bQuantum Computing Inc\b/, NFLX: /\bNetflix\b/, DIS: /\bWalt Disney Company\b/, T: /\bAT&T\b/, VZ: /\bVerizon\b/, BAC: /\bBank of America\b/, MA: /\bMastercard\b/, GS: /\bGoldman Sachs\b/, BLK: /\bBlackRock\b/, HSBC: /\bHSBC\b/, COIN: /\bCoinbase\b/, UNH: /\bUnitedHealth\b/, ABBV: /\bAbbVie\b/, AMGN: /\bAmgen\b/, AZN: /\bAstraZeneca\b/, NVS: /\bNovartis\b/, GSK: /\bGSK\b/, CRSP: /\bCRISPR Therapeutics\b/, BEAM: /\bBeam Therapeutics\b/, TSLA: /\bTesla\b/, HD: /\bHome Depot\b/, MCD: /\bMcDonald['’]s\b/, NKE: /\bNIKE, Inc\b/, TM: /\bToyota Motor\b/, RIVN: /\bRivian\b/, NIO: /\bNIO Inc\b/, WMT: /\bWalmart\b/, COST: /\bCostco Wholesale\b/, PEP: /\bPepsiCo\b/, UL: /\bUnilever\b/, CVX: /\bChevron\b/, SHEL: /\bShell plc\b/, TTE: /\bTotalEnergies\b/, CCJ: /\bCameco\b/, OKLO: /\bOklo\b/, SMR: /\bNuScale Power\b/, NEE: /\bNextEra Energy\b/, GE: /\bGE Aerospace\b/, CAT: /\bCaterpillar\b/, BA: /\bBoeing\b/, HON: /\bHoneywell\b/, RKLB: /\bRocket Lab\b/, ASTS: /\bAST SpaceMobile\b/, PLUG: /\bPlug Power\b/, BE: /\bBloom Energy\b/, ENPH: /\bEnphase Energy\b/, LIN: /\bLinde plc\b/, RIO: /\bRio Tinto\b/ };
export const mentions = (t: string): string[] => CATALOG.filter((a) => WORDS[a.id]?.test(t)).map((a) => a.id);
const LEGAL = /\b(LLP|LLC|law (firm|offices?)|class action|securities (fraud|litigation|class)|shareholder alert|investor(s)? (alert|notice|deadline)|lead plaintiff|lawsuit|sued|settle(s|ment)|investigat)/i;
export const TOPICS: [string, RegExp][] = [['causa o controversia', LEGAL], ['aumento di capitale o debito', /public offering|registered direct|private placement|at-the-market|convertible|notes offering|capital increase|rights issue|share (issue|issuance)|prices? .*offering|senior notes/i], ['acquisizione o fusione', /\bacqui(re|res|red|sition)|\bmerger|\btakeover|to buy\b|combination|divest|spin-?off/i], ['dividendo', /dividend|share (buyback|repurchase)|repurchase program/i], ['risultati', /\b(earnings|results|quarter|revenue|guidance|outlook|sales figures|half-year|full-year|fiscal|Q[1-4] 20\d\d)\b/i], ['autorità sanitarie', /\bFDA\b|\bEMA\b|\bCHMP\b|approv|recall|clearance|phase (1|2|3|I|II|III)\b|clinical/i], ['ordine o contratto', /\b(contract|order|awarded?|agreement|partnership|selected|sells?|sale of|deliver)/i], ['vertici', /\b(appoints?|names|CEO|CFO|resign|steps down|board of directors|chair)/i]];
export const topic = (t: string): string => TOPICS.find(([, r]) => r.test(t))?.[0] ?? 'altra comunicazione';
/** Uno studio legale che cerca clienti non e' una causa avviata da un tribunale: va detto. */
export const solicitation = (t: string) => /\b(LLP|LLC|law (firm|offices?)|investor(s)? (alert|notice|deadline)|shareholder alert|lead plaintiff|encourages|reminds)\b/i.test(t) && LEGAL.test(t);
const iso = /^\d{4}-\d{2}-\d{2}$/;
/** Accetta solo voci con titolo, data, fonte e collegamento https: senza origine rintracciabile non si mostra nulla. */
export function parseFeed(o: unknown): Feed {
  const f = o as Partial<Feed>; if (!f || f.v !== 1 || typeof f.at !== 'string' || !Array.isArray(f.items) || !Array.isArray(f.sources)) throw new Error('formato'); const ids = new Set(CATALOG.map((a) => a.id)); const known = new Set(f.sources.map((s) => s.id));
  const items = f.items.slice(0, 5000).filter((x) => x && typeof x.t === 'string' && x.t.length > 5 && typeof x.u === 'string' && /^https:\/\//.test(x.u) && iso.test(x.d) && known.has(x.s) && Array.isArray(x.a)).map((x) => ({ t: x.t.slice(0, 240), u: x.u.slice(0, 600), s: x.s, d: x.d, a: x.a.filter((k) => ids.has(k)) }));
  return { v: 1, at: f.at, items, sources: f.sources.map((s) => ({ id: String(s.id), name: String(s.name).slice(0, 80), kind: s.kind, state: s.state, code: Number(s.code) || 0, n: Number(s.n) || 0 })), usd: (Array.isArray(f.usd) ? f.usd : []).filter((x) => Array.isArray(x) && iso.test(x[0]) && x[1] > 0.3 && x[1] < 3) as [string, number][], ...(isLong(f.long) ? { long: f.long } : {}), ...(parseBtc(f.btc).length ? { btc: parseBtc(f.btc) } : {}) };
}
export interface Hit extends Item1 { source: Source; topic: string; law: boolean; names: string[] }
const words = (n: string) => n.toUpperCase().replace(/[^A-Z0-9 ]+/g, ' ').split(' ').filter((w) => w.length >= 5 && !['UCITS', 'WORLD', 'CORP', 'GROUP', 'HOLDING', 'CLASS', 'SHARES'].includes(w));
/** Confronto fatto sul telefono. Per le azioni fuori elenco si cerca la prima parola distintiva del nome. */
export function hits(f: Feed, held: { name: string; id: string | null; stock: boolean }[], now: string, days = 45): Hit[] {
  const S = new Map(f.sources.map((s) => [s.id, s])); const by = new Map(held.filter((h) => h.id).map((h) => [h.id!, h.name])); const loose = held.filter((h) => !h.id && h.stock).map((h) => ({ name: h.name, w: words(h.name)[0] })).filter((x) => x.w); const seen = new Set<string>();
  return f.items.filter((x) => (Date.parse(now) - Date.parse(x.d)) / 86400000 <= days && x.d <= now).map((x): Hit => ({ ...x, source: S.get(x.s)!, topic: topic(x.t), law: solicitation(x.t), names: [...new Set([...x.a.map((k) => by.get(k)).filter((k): k is string => !!k), ...loose.filter((l) => new RegExp(`\\b${l.w}\\b`, 'i').test(x.t)).map((l) => l.name)])] })).filter((x) => x.names.length && !seen.has(x.t.toLowerCase()) && !!seen.add(x.t.toLowerCase())).sort((a, b) => b.d.localeCompare(a.d));
}
/** Cambio BCE del giorno o dell'ultimo precedente entro 7 giorni. */
export const fxOf = (f: Feed | null) => (date: string): number | null => { const x = f?.usd.filter(([d]) => d <= date).at(-1); return x && (Date.parse(date) - Date.parse(x[0])) / 86400000 <= 7 ? x[1] : null; };
