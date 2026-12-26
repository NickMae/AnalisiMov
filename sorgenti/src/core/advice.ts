import { between, inMonth, totals, type Alert, type Recurring } from './analysis';
import type { Category, Item } from './categories';
import { addDays, median, sum } from './dates';
import type { Point } from './history';
import type { Row } from './invest';
import { reviewMonths, usual, type Choice } from './simulate';
import { status, upcoming, type Pac } from './pac';

export type Area = 'subito' | 'risparmio' | 'portafoglio' | 'sicurezza';
/** `year`: euro recuperabili in un anno. `sure`: calcolato sui movimenti; altrimenti dipende da un'ipotesi dichiarata. */
export interface Tip { id: string; area: Area; title: string; why: string; todo: string; year: number; once?: number; sure: boolean }
export interface Rates { net: number; label: string }
/** Rendimento netto di un deposito vincolato a 12 mesi rilevato a dicembre 2026 (4% lordo, dopo ritenuta e bollo). Modificabile nell'app. */
export const RATES: Rates = { net: 2.76, label: 'dicembre 2026' };
export const PENSION_MAX = 530000;
export interface Input { items: Item[]; cats: Category[]; rec: Recurring[]; alerts: Alert[]; full: string[]; asOf: string; now: string; account: Point[]; jar: number; finCash: number; hasFineco: boolean; rows: Row[]; total: number; months: number; rates: Rates; verdict: Record<string, 'tengo' | 'taglio'>; euro: (c: number) => string; pacs: Pac[]; cashOf: (account: string) => number | null; nameOf: (account: string) => string; choice?: Choice;
  /** Soglia minima scritta dall'utente, spese previste nei prossimi 12 mesi, somme gia' destinate a obiettivi. */
  floor?: number; planned?: number; goals?: number; cashOut?: { name: string; why: string }[]; stress?: Record<string, number> }

const avg = (x: number[]) => (x.length ? sum(x) / x.length : 0);
/** Uscite di un mese normale: i mesi straordinari non contano. */
export const monthlyOut = (i: Pick<Input, 'items' | 'cats' | 'full' | 'choice'>) => usual(i)?.out ?? avg(i.full.slice(-6).map((m) => totals(inMonth(i.items, m), i.cats).out));
/** Liquidita' prudente: il minimo degli ultimi 60 giorni sui conti, piu' salvadanaio e liquidita' Fineco. */
export function reserve(x: Pick<Input, 'items' | 'cats' | 'full' | 'choice' | 'account' | 'asOf' | 'jar' | 'finCash' | 'months' | 'floor' | 'planned' | 'goals'>) {
  const recent = x.account.filter((p) => p.d >= addDays(x.asOf, -60)); const floor = recent.length ? Math.max(0, Math.min(...recent.map((p) => p.v))) : 0; const out = monthlyOut(x);
  const liquid = floor + Math.max(0, x.jar) + Math.max(0, x.finCash); const cushion = Math.max(out * x.months, x.floor ?? 0); const booked = Math.max(0, x.planned ?? 0) + Math.max(0, x.goals ?? 0);
  // Superare i mesi di riserva non basta: spese previste e obiettivi hanno gia' un uso.
  return { known: recent.length > 0 && out > 0, liquid, cushion, out, booked, free: liquid - cushion - booked, parts: { account: floor, jar: Math.max(0, x.jar), fineco: Math.max(0, x.finCash) } };
}
/** Quanto resta in media ogni mese, negli ultimi mesi completi. Null con meno di tre mesi. */
export const monthlyLeft = (x: Pick<Input, 'items' | 'cats' | 'full' | 'choice'>) => { const u = x.full.length >= 3 ? usual(x) : null; if (u) return { left: u.net, in: u.in }; const t = x.full.slice(-6).map((m) => totals(inMonth(x.items, m), x.cats)); return t.length < 3 ? null : { left: avg(t.map((k) => k.in - k.out)), in: avg(t.map((k) => k.in)) }; };
const isStamp = (i: Item) => /bollo/i.test(i.label + ' ' + i.details);
const isFee = (i: Item) => i.cents < 0 && !isStamp(i) && (i.kind === 'commissione' || /canone (mensile|conto|xme|carta)|spese (di )?tenuta|commission/i.test(i.label));
/** Importo annuo dai mesi completi: con meno di 12 mesi si riporta all'anno. */
const yearly = (list: Item[], full: string[]) => { const f = full.slice(-12); return f.length ? Math.round((sum(list.filter((x) => f.includes(x.date.slice(0, 7))).map((x) => -x.cents)) / f.length) * 12) : 0; };

const THEMES: [string, RegExp][] = [['quantistico', /quant(um)?\b/i], ['difesa', /defen[cs]e|difesa|aerospace/i], ['salute', /health|pharma|biotech|medical/i], ['tecnologia', /digital|\btech|semicond|robot|artificial|cloud|cyber/i], ['energia pulita', /clean|solar|renewable|hydrogen/i], ['banche', /\bbank/i], ['acqua', /\bwater\b/i], ['oro', /\bgold\b/i]];

export function tips(x: Input): Tip[] {
  const out: Tip[] = []; const { items, euro } = x; const out1 = monthlyOut(x);
  // Costi del conto
  const fees = items.filter(isFee); const fy = yearly(fees, x.full); const n = fees.filter((i) => x.full.slice(-12).includes(i.date.slice(0, 7))).length;
  if (fy >= 600) { const plan = fees.filter((i) => /canone|tenuta/i.test(i.label)); const py = yearly(plan, x.full); out.push({ id: 'commissioni', area: 'risparmio', title: 'Smetti di pagare la banca per i pagamenti', why: `${n} addebiti tra commissioni e canoni nei mesi completi più recenti, pari a ${euro(fy)} all'anno${py ? `, di cui ${euro(py)} di canone` : ''}.`, todo: x.hasFineco ? 'Hai già un conto Fineco: verifica nel suo foglio informativo se bonifici e addebiti diretti sono gratuiti, poi sposta lì utenze e bonifici. Se resta solo il canone Intesa, chiedi un piano più leggero.' : 'Chiedi un piano più leggero o confronta i conti a canone zero con bonifici e addebiti diretti gratuiti.', year: fy, sure: true }); }
  // Liquidita' ferma
  const { liquid, cushion, booked, free } = reserve(x);
  if (out1 > 0 && x.account.length) {
    const idle = Math.floor(free / 10000) * 10000; const have = liquid / out1;
    if (idle >= 100000) out.push({ id: 'liquidita', area: 'risparmio', title: `${euro(idle)} fermi che potrebbero rendere`, why: `Negli ultimi 60 giorni la liquidità non è mai scesa sotto ${euro(Math.round(liquid))}. Tolta la riserva (${euro(Math.round(cushion))})${booked ? ` e ${euro(booked)} già destinati a spese previste e obiettivi` : ''}, resta questa parte.`, todo: `Se nei prossimi mesi non prevedi altre spese, confronta conti deposito, BOT e BTP brevi. Con il ${x.rates.net.toLocaleString('it-IT')}% netto (${x.rates.label}) renderebbero circa ${euro(Math.round((idle * x.rates.net) / 100))} all'anno. Controlla vincolo, svincolo e garanzia fino a 100.000 €.`, year: Math.round((idle * x.rates.net) / 100), sure: false });
    else if (have < x.months) out.push({ id: 'riserva', area: 'sicurezza', title: 'Riserva sotto il tuo livello', why: `La liquidità copre ${have.toFixed(1).replace('.', ',')} mesi di spese, tu ne vuoi ${x.months}.`, todo: `Prima di investire altro, porta la riserva a ${euro(Math.round(cushion))}: mancano ${euro(Math.round(cushion - liquid))}.`, year: 0, sure: true });
  }
  // Bollo
  const q = x.account.filter((p) => p.d > addDays(x.asOf, -90)); const mean = avg(q.map((p) => p.v));
  if (q.length >= 80 && mean > 500000 && mean < 900000) out.push({ id: 'bollo', area: 'risparmio', title: 'Puoi evitare il bollo sul conto', why: `La giacenza media degli ultimi 90 giorni è ${euro(Math.round(mean))}. Sopra 5.000 € si pagano 34,20 € all'anno.`, todo: `Tenere in media circa ${euro(Math.round(mean - 500000))} in meno su questo conto lo azzera. Contano tutti i conti con la stessa intestazione nella stessa banca.`, year: 3420, sure: false });
  // Pagamenti fissi giudicati da tagliare
  const cut = x.rec.filter((r) => r.active && r.cents < 0 && x.verdict[r.id] === 'taglio');
  if (cut.length) out.push({ id: 'tagli', area: 'risparmio', title: `Disdici ${cut.length === 1 ? cut[0].label : `${cut.length} pagamenti`}`, why: `Hai detto che non ti servono più: ${cut.map((r) => r.label).join(', ')}.`, todo: 'Controlla preavviso e modalità di disdetta. Quando smettono gli addebiti, il consiglio sparisce da solo.', year: -sum(cut.map((r) => r.monthly)) * 12, sure: true });
  // Rincari
  for (const r of x.rec) if (r.active && r.cents < 0 && r.before !== null && -r.cents > r.before && x.verdict[r.id] !== 'taglio') out.push({ id: 'rincaro:' + r.id, area: 'subito', title: `${r.label} è aumentato`, why: `Da ${euro(r.before)} a ${euro(-r.cents)}: ${euro(Math.round((-r.cents - r.before) * (r.monthly / r.cents) * 12))} in più all'anno.`, todo: 'Chiedi il prezzo dei nuovi clienti o valuta un’alternativa: spesso basta avviare la disdetta per ricevere un’offerta.', year: Math.round((-r.cents - r.before) * (r.monthly / r.cents) * 12), sure: false });
  // Doppi addebiti
  for (const a of x.alerts.filter((a) => a.kind === 'doppio')) out.push({ id: 'doppio:' + a.key, area: 'subito', title: `Controlla un doppio addebito da ${a.item!.label}`, why: `Due pagamenti da ${euro(-a.item!.cents)} nello stesso giorno.`, todo: 'Se è un errore, chiedi il rimborso all’esercente. Se rifiuta, contesta alla banca.', year: 0, once: -a.item!.cents, sure: false });
  // Categorie in crescita
  const strange = new Set(reviewMonths(items, x.cats, x.full, x.choice ?? {}).filter((r) => r.oddOut).map((r) => r.ym)); const f = x.full.filter((m) => !strange.has(m)); if (f.length >= 6) {
    const a = f.slice(-3), b = f.slice(-9, -3); const by = (m: string, c: string) => totals(inMonth(items, m).filter((i) => i.cat === c), x.cats).out;
    x.cats.filter((c) => c.group === 'spesa' && !['casa', 'tasse', 'salute'].includes(c.id)).map((c) => ({ c, now: avg(a.map((m) => by(m, c.id))), was: median(b.map((m) => by(m, c.id))) })).filter((k) => k.was > 3000 && k.now > k.was * 1.2 && k.now - k.was > 3000).sort((p, k) => k.now - k.was - (p.now - p.was)).slice(0, 2)
      .forEach(({ c, now, was }) => out.push({ id: 'cresce:' + c.id, area: 'risparmio', title: `${c.name}: spendi più del tuo solito`, why: `Negli ultimi tre mesi completi ${euro(Math.round(now))} al mese, prima ${euro(Math.round(was))}.`, todo: `Imposta un budget di ${euro(Math.round(was / 1000) * 1000)}: tornare al tuo livello vale la differenza.`, year: Math.round((now - was) * 12), sure: false }));
  }
  // Utenze
  const bills = x.rec.filter((r) => r.active && !r.fixed && r.cents < 0); const by = -sum(bills.map((r) => r.monthly)) * 12;
  if (by > 30000) out.push({ id: 'utenze', area: 'risparmio', title: 'Confronta luce e gas', why: `Le utenze a importo variabile ti costano circa ${euro(by)} all'anno: ${bills.map((r) => r.label).join(', ')}.`, todo: 'Usa il Portale Offerte di ARERA, gratuito e ufficiale, con i consumi annui scritti in bolletta. Guarda la spesa annua, non solo il prezzo al kWh.', year: 0, sure: false });
  // Piani di accumulo
  const live = x.pacs.map((p) => ({ p, s: status(p, x.now) })).filter((k) => k.s.live); const month = sum(live.map((k) => k.s.monthly));
  const heavy = live.filter((k) => k.s.feePct >= 0.5); if (heavy.length) { const y = Math.round(sum(heavy.map((k) => k.s.feeYear))); out.push({ id: 'pac-costi', area: 'risparmio', title: 'Le commissioni pesano sui tuoi PAC', why: `${heavy.map((k) => `${k.p.name}: ${euro(k.p.fee)} su ${euro(k.s.cents)}, il ${k.s.feePct.toFixed(1).replace('.', ',')}%`).join('. ')}. In un anno ${euro(y)}.`, todo: 'Verifica se la banca offre quel titolo nel PAC senza commissioni. Altrimenti rate più grandi e meno frequenti costano meno: passando a una ogni tre mesi con lo stesso totale paghi un terzo.', year: Math.round(sum(heavy.map((k) => (k.p.every < 3 ? k.s.feeYear * (1 - k.p.every / 3) : 0)))), sure: false }); }
  for (const a of new Set(live.map((k) => k.p.account))) { const cash = x.cashOf(a); const due = sum(upcoming(live.filter((k) => k.p.account === a).map((k) => k.p), x.now, addDays(x.now, 30)).map((r) => r.cents + r.pac.fee)); if (cash !== null && due > cash) out.push({ id: 'pac-saldo:' + a, area: 'subito', title: `${x.nameOf(a)}: liquidità sotto le prossime rate`, why: `Nei prossimi 30 giorni servono ${euro(due)}, sul conto ne risultano ${euro(cash)} all'ultimo saldo scritto.`, todo: 'Controlla il saldo e, se serve, sposta la differenza prima della rata.', year: 0, sure: false }); }
  if (month > 0 && x.full.length >= 3) { const keep = monthlyLeft(x)?.left ?? 0; if (month > keep) out.push({ id: 'pac-ritmo', area: 'sicurezza', title: 'I PAC superano quanto ti resta', why: `Investi in media ${euro(Math.round(month))} al mese, te ne restano ${euro(Math.round(keep))} dopo le spese.`, todo: 'Così la riserva cala ogni mese. Se è una scelta temporanea va bene, altrimenti abbassa le rate o taglia una spesa.', year: 0, sure: true }); }
  // Piccole spese frequenti
  const win = between(items, addDays(x.asOf, -89), x.asOf).filter((i) => i.cents < 0 && !i.inner && i.kind === 'altro' && -i.cents <= 1000); const small = -sum(win.map((i) => i.cents));
  if (win.length >= 25 && small > 9000) out.push({ id: 'piccole', area: 'risparmio', title: 'Le piccole spese sommano', why: `${win.length} pagamenti sotto 10 € negli ultimi 90 giorni: ${euro(small)}, circa ${euro(small * 4)} all'anno.`, todo: 'Non sono un errore. Decidi solo se è una cifra che vuoi spendere così.', year: 0, sure: true });
  return [...out, ...folioTips(x.rows, euro)].sort((a, b) => ['subito', 'risparmio', 'sicurezza', 'portafoglio'].indexOf(a.area) - ['subito', 'risparmio', 'sicurezza', 'portafoglio'].indexOf(b.area) || b.year - a.year);
}
/** Osservazioni verificabili sul portafoglio: mai "compra" o "vendi". */
export function folioTips(rows: Row[], euro: (c: number) => string): Tip[] {
  const out: Tip[] = []; const p = (n: number) => n.toFixed(0) + '%'; const add = (id: string, title: string, why: string, todo: string, year = 0) => out.push({ id, area: 'portafoglio', title, why, todo, year, sure: true });
  const world = rows.find((r) => /all-?world|acwi|all country/i.test(r.name)), em = rows.find((r) => r !== world && /emerging/i.test(r.name));
  if (world && em) add('emergenti', 'Hai due volte i mercati emergenti', `${world.name} li contiene già. ${em.name} ne aggiunge altri, per il ${p(em.w)} del portafoglio.`, 'Va bene se vuoi dare loro più peso del mercato. Se non era una scelta, è un doppione.');
  for (const [t, r] of THEMES) { const l = rows.filter((x) => r.test(x.name)); const w = sum(l.map((x) => x.w)); if (l.length > 1) add('tema:' + t, `Doppia scommessa sul tema ${t}`, `${l.map((x) => x.name).join(' e ')} tendono a muoversi per le stesse ragioni. Insieme pesano il ${p(w)}.`, 'Contali come una posizione sola e decidi quanto sei disposto a perdere su quella.'); }
  const bets = rows.filter((r) => ['Azioni singole', 'Azioni di area o settore'].includes(r.cls)); const bw = sum(bets.map((r) => r.w));
  if (bets.length > 1 && bw >= 25) add('satelliti', `Il ${p(bw)} è in scommesse mirate`, `${bets.length} posizioni su singole aziende, aree o settori. Il resto è nella parte diversificata.`, 'Fissa un tetto che ti fa dormire tranquillo e scrivilo in Analisi, Equilibrio: l’app ti avvisa quando lo superi.');
  const big = rows.find((r) => r.stock && r.w >= 10); if (big) add('grande', `${big.name} pesa il ${p(big.w)}`, 'È una sola azienda: una sua brutta notizia si sente su tutto il portafoglio.', 'Chiediti se oggi, partendo da zero, le daresti lo stesso peso.');
  const tiny = rows.filter((r) => r.w > 0 && r.w < 3); if (tiny.length >= 3) add('briciole', `${tiny.length} posizioni sotto il 3%`, `${tiny.map((r) => r.name).join(', ')}. Anche se raddoppiassero cambierebbero poco, ma ognuna costa commissioni e attenzione.`, 'O credi abbastanza nell’idea da darle un peso, o semplifichi.');
  const dist = rows.filter((r) => /\bdist\b|distribut/i.test(r.name)); if (dist.length) add('dividendi', dist.length === 1 ? 'Un ETF ti versa i dividendi' : `${dist.length} ETF ti versano i dividendi`, `${dist.map((r) => r.name).join(', ')}. Ogni dividendo viene tassato quando arriva; la versione ad accumulazione li reinveste e rimanda la tassazione.`, 'Se non ti serve quella rendita, per i prossimi acquisti valuta la versione ad accumulazione. Vendere apposta può far pagare tasse subito.');
  const ter = rows.filter((r) => r.ter !== undefined && r.value); const base = ter.length ? Math.min(...ter.map((r) => r.ter!)) : 0; const dear = ter.filter((r) => r.ter! >= base + 0.25); const extra = Math.round(sum(dear.map((r) => (r.value! * (r.ter! - base)) / 100)));
  if (dear.length && extra >= 200) add('costi', 'I tuoi ETF più cari', `${dear.map((r) => `${r.name} (${r.ter!.toString().replace('.', ',')}%)`).join(', ')}: costano ${euro(extra)} all'anno in più del tuo ETF più economico.`, 'Il costo è certo, il rendimento in più no. Tienili solo se il tema ti convince davvero.');
  return out;
}
/** Risparmio fiscale stimato sul versamento aggiuntivo, entro il tetto di deducibilita'. */
export const pension = (paid: number, add: number, rate: number) => { const room = Math.max(0, PENSION_MAX - paid); const used = Math.min(room, Math.max(0, add)); return { room, used, saving: Math.round((used * rate) / 100), over: Math.max(0, add - room) }; };
