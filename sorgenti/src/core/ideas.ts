import { assetFor } from './catalog';
import { sum } from './dates';
import type { Row } from './invest';
import type { Facts } from './market';
import { byWeek } from './quant';
import type { Card } from './radar';

/** Strumenti ampi, grandi ed economici, uguali per chiunque usi l'app. Dati pubblici di emittenti e justETF, letti tra ottobre e dicembre 2026. */
export interface Pick { id: string; name: string; cls: string; isin: string; ticker: string; ter: number; size: number; since: number; what: string; con: string }
export const PICKED = 'ottobre-dicembre 2026';
const pick = (id: string, name: string, cls: string, isin: string, ticker: string, ter: number, size: number, since: number, what: string, con: string): Pick => ({ id, name, cls, isin, ticker, ter, size, since, what, con });
export const PICKS: Pick[] = [
  pick('mondo-em', 'Vanguard FTSE All-World', 'Azioni globali', 'IE00BK5BQT80', 'VWCE, Borsa Italiana', 0.14, 58313, 2019, 'Migliaia di aziende di Paesi sviluppati ed emergenti in un solo fondo.', 'Oltre metà è negli Stati Uniti. In un crollo scende con tutto il mercato.'),
  pick('piccole-mondo', 'iShares MSCI World Small Cap', 'Azioni di area o settore', 'IE00BF4RFH31', 'IUSN, Xetra', 0.35, 7924, 2018, 'Circa 3.500 aziende più piccole, che i fondi mondiali più comuni lasciano fuori.', 'Oscilla più delle grandi aziende e può restare indietro per anni.'),
  pick('emergenti', 'iShares Core MSCI Emerging Markets IMI', 'Mercati emergenti', 'IE00BKM4GZ66', 'EIMI, Borsa Italiana', 0.18, 38385, 2014, 'Cina, Taiwan, India, Corea e altri mercati in crescita.', 'Rischi politici e di valuta più alti, con cali lunghi.'),
  pick('europa', 'iShares Core MSCI Europe', 'Azioni di area o settore', 'IE00B4K48X80', 'SMEA, Borsa Italiana', 0.12, 15829, 2009, 'Quasi 400 aziende europee: bilancia chi ha molti Stati Uniti.', 'Dipende da una sola area, con poca tecnologia.'),
  pick('stabile', 'iShares MSCI World Minimum Volatility', 'Azioni globali', 'IE00B8FHGS14', 'MVOL, Borsa Italiana', 0.3, 2463, 2012, 'Azioni mondiali scelte per oscillare meno del mercato.', 'Quando i mercati corrono resta indietro. Nei crolli scende comunque.'),
  pick('gov-eur', 'iShares Core Euro Government Bond', 'Obbligazioni', 'IE00B4WXJJ64', 'EUNH, Xetra', 0.07, 5705, 2009, 'Titoli di Stato dell’area euro, Italia compresa. Paga cedole.', 'Se i tassi salgono perde valore: non è un conto deposito.'),
  pick('obblig-mondo', 'iShares Core Global Aggregate Bond, coperto in euro', 'Obbligazioni', 'IE00BDBRDM35', 'AGGH, Borsa Italiana', 0.1, 2633, 2017, 'Migliaia di obbligazioni di Stati e aziende di tutto il mondo, senza rischio di cambio.', 'Se i tassi salgono perde valore. Rende meno delle azioni nel lungo periodo.'),
  pick('inflazione', 'iShares Euro Inflation Linked Government Bond', 'Obbligazioni', 'IE00B0M62X26', 'IBCI, Borsa Italiana', 0.09, 1808, 2005, 'Titoli di Stato in euro che seguono l’inflazione.', 'Solo 39 titoli, e quando i tassi reali salgono scende.'),
  pick('oro', 'iShares Physical Gold', 'Materie prime', 'IE00B4ND3602', 'SGLN, Borsa Italiana', 0.12, 31102, 2011, 'Oro fisico: spesso si muove per conto suo rispetto alle azioni.', 'Non paga nulla e può restare fermo o scendere per anni.'),
  pick('monetario', 'Xtrackers EUR Overnight Rate Swap', 'Liquidità', 'LU0290358497', 'XEON, Borsa Italiana', 0.1, 25550, 2007, 'Segue il tasso a un giorno in euro: serve a parcheggiare soldi.', 'Se la BCE taglia i tassi rende meno. Non fa crescere il capitale nel lungo periodo.')];
export type Span = 'breve' | 'medio' | 'lungo';
export const SPANS: Record<Span, string> = { breve: 'Meno di 3 anni', medio: '3-7 anni', lungo: 'Più di 7 anni' };
/** Quanto un tipo di strumento e' adatto alla durata. Zero: escluso. */
const FIT: Record<Span, Record<string, number>> = {
  breve: { 'Liquidità': 100, Obbligazioni: 50 }, medio: { 'Liquidità': 50, Obbligazioni: 100, 'Materie prime': 50, 'Azioni globali': 60, 'Azioni di area o settore': 30, 'Mercati emergenti': 20 },
  lungo: { 'Liquidità': 10, Obbligazioni: 50, 'Materie prime': 50, 'Azioni globali': 100, 'Azioni di area o settore': 80, 'Mercati emergenti': 80 } };

const scale = (v: number, good: number, bad: number) => Math.round(Math.max(0, Math.min(1, (v - bad) / (good - bad))) * 100);
/** `score` null: non misurabile. Non viene mai sostituito con un valore di comodo. */
export interface Part { name: string; weight: number; score: number | null; why: string }
/** Peso oltre il quale un tipo di strumento non manca piu': alto per la base, basso per cio' che di solito fa da contorno. */
const FULL: Record<string, number> = { 'Azioni globali': 0.6, 'Azioni di area o settore': 0.2, 'Mercati emergenti': 0.1, Obbligazioni: 0.3, 'Materie prime': 0.1, 'Liquidità': 0.3 };
/** Sotto questa copertura un voto sarebbe retto piu' da cio' che manca che da cio' che si sa. */
export const COVER = 60;
/** Voto sulle sole parti misurate, con gli estremi che avrebbe se le parti mancanti valessero 0 o 100. */
export function mark(p: Part[], bend: (i: number) => number = () => 1): { score: number | null; cover: number; low: number; high: number } {
  const w = p.map((x, i) => x.weight * bend(i)); const all = sum(w); const known = sum(p.map((x, i) => (x.score === null ? 0 : w[i]))); const got = sum(p.map((x, i) => (x.score === null ? 0 : w[i] * x.score))); const cover = all ? Math.round((known / all) * 100) : 0;
  return { score: known && cover >= COVER ? got / known : null, cover, low: all ? Math.round(got / all) : 0, high: all ? Math.round((got + (all - known) * 100) / all) : 0 };
}
const by = (a: { score: number | null; name: string }, b: { score: number | null; name: string }) => (b.score ?? -1) - (a.score ?? -1) || a.name.localeCompare(b.name);
export interface Board { top: Idea[]; rest: Idea[]; peers: Map<string, string[]>; ranked: boolean }
/** Migliori per tipo. `ranked` e' vero solo se l'ordine resta lo stesso aumentando o riducendo di un quarto ogni peso: altrimenti non e' una classifica. */
export function board(l: Idea[], perClass = true, n = 3): Board {
  const pick = (bend?: (i: number) => number) => { const seen = new Set<string>(); return l.map((i) => ({ i, name: i.name, score: bend ? mark(i.parts, bend).score : mark(i.parts).score })).filter((x) => x.score !== null && x.score >= PASS).sort(by).filter((x) => !perClass || (!seen.has(x.i.cls) && !!seen.add(x.i.cls))).slice(0, n); };
  const now = pick(); const top = now.map((x) => x.i); const code = (x: ReturnType<typeof pick>) => x.map((k) => (perClass ? k.i.cls : k.i.id)).join('|'); const parts = Math.max(0, ...l.map((i) => i.parts.length)); let ranked = now.every((x, k) => !k || now[k - 1].score! - x.score! >= 1);
  for (let k = 0; k < parts && ranked; k++) for (const f of [0.75, 1.25]) if (code(pick((i) => (i === k ? f : 1))) !== code(now)) ranked = false;
  const peers = new Map(top.map((t) => [t.id, perClass ? l.filter((x) => x !== t && x.cls === t.cls && x.score !== null && Math.abs(x.score - t.score!) <= 2).map((x) => x.name) : []])); if (!ranked) top.sort((a, b) => a.name.localeCompare(b.name));
  return { top, rest: l.filter((i) => !top.includes(i)), peers, ranked };
}
export interface Effect { corr: number; before: number; after: number; weeks: number }
const SHARE = 0.1, WEEKS = 156;
/** Misura sulle settimane passate cosa sarebbe cambiato con un 10% nel nuovo titolo. Null se i prezzi coprono meno di meta' del portafoglio. */
export function effect(mine: Card[], whole: number, cand: { d: string[]; c: number[] } | undefined): Effect | null {
  const own = mine.filter((c) => c.row?.value); const W = sum(own.map((c) => c.row!.value!)); if (!cand || !whole || W / whole < 0.5) return null;
  const maps = [...own.map((c) => byWeek(c.s.d, c.s.c)), byWeek(cand.d, cand.c)]; const keys = [...maps[0].keys()].filter((k) => maps.every((m) => m.has(k))).sort((a, b) => a - b).slice(-WEEKS - 1); const steps = keys.slice(1).map((k, i) => [keys[i], k]).filter(([a, b]) => b - a <= 2); if (steps.length < 60) return null;
  const r = maps.map((m) => steps.map(([a, b]) => m.get(b)! / m.get(a)! - 1)); const x = r.at(-1)!; const p = steps.map((_, i) => sum(own.map((c, k) => (c.row!.value! / W) * r[k][i]))); const mix = p.map((v, i) => v * (1 - SHARE) + x[i] * SHARE);
  const mean = (l: number[]) => sum(l) / l.length; const sd = (l: number[]) => { const m = mean(l); return Math.sqrt(sum(l.map((v) => (v - m) ** 2)) / (l.length - 1)); }; const sp = sd(p), sx = sd(x); if (!sp || !sx) return null; const mp = mean(p), mx = mean(x);
  return { corr: sum(p.map((v, i) => (v - mp) * (x[i] - mx))) / (p.length - 1) / (sp * sx), before: sp * Math.sqrt(52), after: sd(mix) * Math.sqrt(52), weeks: steps.length };
}
/** `score` null: troppo poco misurato per dare un voto. `cover`: percentuale del voto retta da dati. */
export interface Idea { id: string; name: string; cls: string; score: number | null; cover: number; low: number; high: number; parts: Part[]; why: string[]; con: string; pick?: Pick; card?: Card; facts?: Facts; effect: Effect | null }
export interface Out { name: string; why: string }
const round = <T extends { score: number | null }>(m: T): T => ({ ...m, score: m.score === null ? null : Math.round(m.score) });
const pc = (n: number, d = 0) => (n * 100).toFixed(d).replace('.', ',') + '%';
const moves = (e: Effect) => { const d = e.after / e.before - 1; const k = Math.abs(d) < 0.005 ? 'Non cambierebbe quanto oscilla il tuo portafoglio' : d < 0 ? `Con un 10% qui il tuo portafoglio avrebbe oscillato il ${pc(-d)} in meno` : `Con un 10% qui il tuo portafoglio avrebbe oscillato il ${pc(d)} in più`; return `${k}, negli ultimi ${Math.max(1, Math.round(e.weeks / 52))} anni.`.replace('ultimi 1 anni', 'ultimo anno').replace('negli ultimo', 'nell’ultimo'); };
export interface World { rows: Row[]; total: number; cash: number; mine: Card[]; free: Card[]; facts: Facts[]; span: Span }
/** Fondi ampi per un PAC. Il momento d'ingresso non entra nel voto: con rate mensili conta poco e nessuno lo sa prevedere. */
export function funds(w: World): { list: Idea[]; out: Out[] } {
  const own = new Set(w.rows.map((r) => assetFor(r.name)?.id)); const world = w.rows.some((r) => /all-?world|acwi|all country/i.test(r.name)); const out: Out[] = []; const base1 = own.has('mondo') || own.has('mondo-em') || w.rows.some((r) => r.cls === 'Azioni globali'); const S = new Map(w.free.map((c) => [c.asset.id, c])); const list: Idea[] = [];
  for (const p of PICKS) {
    if (own.has(p.id)) { out.push({ name: p.name, why: 'hai già un fondo di questo tipo' }); continue; } if (p.id === 'mondo-em' && own.has('mondo')) { out.push({ name: p.name, why: 'quasi uguale al fondo mondiale che hai' }); continue; }
    const fit = FIT[w.span][p.cls] ?? 0; if (!fit) { out.push({ name: p.name, why: 'oscilla troppo per questa durata' }); continue; }
    const money = p.cls === 'Liquidità'; const base = w.total + (money ? w.cash : 0); const have = base ? ((money ? w.cash : 0) + sum(w.rows.filter((r) => r.cls === p.cls).map((r) => r.value ?? 0))) / base : 0; const inside = world && ['emergenti', 'europa'].includes(p.id);
    const card = S.get(p.id); const e = effect(w.mine, w.total, card?.s); const full = FULL[p.cls]; const early = !base1 && ['emergenti', 'europa', 'piccole-mondo'].includes(p.id); const gap = Math.round(scale(have, 0, full) * (inside || early ? 0.5 : 1));
    const g = money ? `La liquidità è già il ${pc(have)} di quello che hai.` : have < 0.005 ? `Non hai nulla in ${p.cls.toLowerCase()}.` : `Hai già il ${pc(have)} in ${p.cls.toLowerCase()}.`;
    const parts: Part[] = [{ name: 'Cosa ti manca', weight: 35, score: gap, why: `${g}${inside ? ' In parte è già nel tuo fondo mondiale: voto dimezzato.' : early ? ' Prima serve un fondo mondiale: voto dimezzato.' : ''} 100 se manca, 0 dal ${pc(full)}.` }, { name: 'Effetto sulle oscillazioni', weight: 25, score: e ? scale(e.after / e.before - 1, -0.08, 0.02) : null, why: e ? moves(e) + ' 100 se le riduce dell’8%, 0 se le aumenta del 2%.' : 'Non misurabile: mancano i prezzi.' },
      { name: 'Adatto alla durata', weight: 20, score: fit, why: `Per ${SPANS[w.span].toLowerCase()}.` }, { name: 'Costo', weight: 10, score: scale(p.ter, 0.1, 0.6), why: `Costa ${p.ter.toFixed(2).replace('.', ',')}% all'anno. 100 fino a 0,10%, 0 da 0,60%.` }, { name: 'Solidità', weight: 10, score: Math.round((scale(p.size, 1000, 100) + scale(2026 - p.since, 5, 1)) / 2), why: `${(p.size / 1000).toFixed(1).replace('.', ',')} miliardi, dal ${p.since}. 100 con almeno 1 miliardo e 5 anni.` }];
    list.push({ id: p.id, name: p.name, cls: p.cls, ...round(mark(parts)), parts, why: [p.what, g + (inside ? ' Una parte è già nel tuo fondo mondiale.' : ''), ...(e ? [moves(e)] : [])], con: p.con, pick: p, card, effect: e });
  }
  return { list: list.sort(by), out };
}
export const PASS = 60;
/** Singole aziende: servono bilancio, prezzo pagato e andamento insieme. Chi non guadagna, scende o ha cause recenti resta fuori. */
export function stocks(w: World): { list: Idea[]; out: Out[]; ready: number; all: number; passed: string[]; failed: number } {
  const F = new Map(w.facts.map((f) => [f.id, f])); const out: Out[] = []; const list: Idea[] = []; const cand = w.free.filter((c) => c.asset.news); let ready = 0;
  for (const c of cand) {
    const f = F.get(c.asset.id); const no = (why: string) => out.push({ name: c.asset.name, why }); if (c.call === 'vendi') { ready++; no('il prezzo scende da mesi'); continue; } if (!f) continue; ready++;
    const pe = f.fpe && f.fpe > 0 ? f.fpe : f.pe; if (f.margin === null || f.roe === null) { no('bilancio incompleto nella fonte'); continue; } if (f.margin <= 0 || !pe || pe <= 0) { no('non guadagna, o non abbastanza da misurare il prezzo'); continue; } if (c.news.some((n) => n.tag === 'causa legale')) { no('una notizia recente parla di cause legali'); continue; }
    const n1 = (x: number) => x.toFixed(0); const q = Math.round((scale(f.roe, 0.25, 0.05) + scale(f.margin, 0.2, 0)) / 2);
    const parts: Part[] = [{ name: 'Qualità del bilancio', weight: 30, score: q, why: `Su 100 € di vendite ne restano ${n1(f.margin * 100)}, rendimento del capitale ${pc(f.roe)}. 100 dal 20% e dal 25%.` }, { name: 'Prezzo pagato', weight: 25, score: scale(pe, 15, 40), why: `Costa ${n1(pe)} volte gli utili${f.fpe ? ' previsti' : ''}. 100 fino a 15 volte, 0 da 40.` },
      { name: 'Crescita', weight: 20, score: f.growth === null ? null : scale(f.growth, 0.15, 0), why: f.growth === null ? 'Non misurabile: manca nella fonte.' : `Vendite ${f.growth >= 0 ? '+' : ''}${pc(f.growth)} in un anno. 100 da +15%.` }, { name: 'Andamento del prezzo', weight: 15, score: c.sig.hot ? 25 : c.call === 'compra' ? 100 : 50, why: c.sig.hot ? 'Già salito molto: voto basso.' : c.call === 'compra' ? 'Sale da mesi.' : 'Senza una direzione chiara.' }, { name: 'Oscillazioni', weight: 10, score: scale(c.sig.vol, 0.2, 0.6), why: `Oscilla del ${pc(c.sig.vol)} all'anno. 100 fino al 20%, 0 dal 60%.` }];
    const s = round(mark(parts)); if (s.score === null) { no(`dati per il ${s.cover}% del voto: troppo pochi`); continue; } if (s.score < PASS) { no(`voto ${s.score}, sotto ${PASS}`); continue; } const best = [...parts].filter((x) => x.score !== null).sort((a, b) => b.score! * b.weight - a.score! * a.weight), worst = [...parts].filter((x) => x.score !== null).sort((a, b) => a.score! - b.score!)[0]; const clean = (t: string) => t.replace(/ 100 (fino|dal|da|con|se).*$/, '');
    list.push({ id: c.asset.id, name: c.asset.name, cls: c.asset.cls, ...s, parts, why: best.slice(0, 2).map((x) => clean(x.why)), con: `${worst.score! < 60 ? clean(worst.why) + ' ' : ''}È una sola azienda: può perdere molto anche se il mercato sale.`, card: c, facts: f, effect: effect(w.mine, w.total, c.s) });
  }
  const good = cand.filter((c) => c.sig.call === 'compra'); return { list: list.sort(by), out, ready, all: cand.length, passed: good.sort((a, b) => a.sig.vol - b.sig.vol).map((c) => c.asset.name), failed: cand.length - good.length };
}
