import { cardOf, topUps, type Card, type TopUps } from '../core/cards';
import { pays, withPays, type PayAsk, type PaySaid } from '../core/pay';
import { asReadings, NOTICE, noticeBalances, type NoticeStore } from '../core/notices';
import { asFinMove, asMovement, rowKey, settle, spanOf, type Reading } from '../core/readings';
import { alerts, fullMonths, monthsOf, recurring, refunds, type Alert, type Recurring } from '../core/analysis';
import { adopt, classify, type Category, type Item, type Rule } from '../core/categories';
import { maybeSubs, withSubs, type SaidMap } from '../core/subs';
import type { Composition } from '../core/composition';
import type { Decision, Goal, ImportRec, ProvaDB, Snapshot } from '../core/db';
import { positions, type Op, type Position } from '../core/engine';
import { accountHistory, combine, finecoHistory, finecoTogether, type FinPoint, type Point, type Statement } from '../core/history';
import { mergeMoves, parseFinecoMoves, type FinImport, type FinMove, type FinParsed } from '../core/finmov';
import { rowsOf, type Instrument, type Row } from '../core/invest';
import { isCard, parseIntesa, type Movement } from '../core/intesa';
import { reconcile, type Outcome } from '../core/reconcile';
import { accounts, covered, FINECO, isFineco, latest, order, portfolioAll, withFineco, type AccountLine, type Fineco, type Period } from '../core/wealth';

export interface ImportInfo extends ImportRec { period: Period; read: number; cards: number; plastic: number; owner: string | null; problems: number; failed: boolean }
export interface Data {
  imports: ImportInfo[]; outcome: Outcome; decisions: Decision[]; snapshots: Snapshot[]; statements: Statement[]; lines: AccountLine[]; folio: ReturnType<typeof portfolioAll>; fineco: Fineco; each: Map<string, Fineco>; names: Map<string, string>; finIds: string[]; withPension: boolean; total: number; rows: number;
  cats: Category[]; rules: Rule[]; items: Item[]; months: string[]; full: string[]; payAsk: PayAsk[]; asOf: string | null; /** Ultimo giorno con almeno un pagamento noto, notifiche comprese. `asOf` resta il giorno fino a cui non manca nulla. */ seen: string | null; /** Somma dei pagamenti da notifica dopo `asOf`. */ ahead: number; noticeOf: (card: string) => string | null; rec: Recurring[]; said: SaidMap; maybe: Item[]; alerts: Alert[]; refunds: ReturnType<typeof refunds>;
  worth: Point[]; bank: Point[]; cc: Point[]; finecoSeries: FinPoint[]; current: Snapshot[]; holdings: { rows: Row[]; total: number; other: number }; meta: Instrument[]; ops: Op[]; positions: Map<string, Position>; comps: Map<string, Composition>; goals: Goal[]; settings: Map<string, unknown>;
  finImports: FinImport[]; moves: FinMove[]; cards: Card[]; topups: TopUps; readings: Reading[]; seenCards: Map<string, number>; readLive: Set<string>;
  covers: (a: string, b: string) => boolean; backupAt: string | null;
}
/** Movimenti, saldi e analisi si ricalcolano sempre dalle righe originali e dalle scelte dell'utente. */
export async function load(db: ProvaDB): Promise<Data> {
  const t = [db.imports, db.rawRows, db.balances, db.decisions, db.snapshots, db.categories, db.rules, db.overrides, db.statements, db.instruments, db.ops, db.compositions, db.goals, db.settings, db.finAccounts];
  const [imports, raw, balances, decisions, snapshots, cats, rules, overrides, statements, meta, ops, comps, goals, settings, fin] = await db.transaction('r', t, () => Promise.all([db.imports.toArray(), db.rawRows.toArray(), db.balances.toArray(), db.decisions.toArray(), db.snapshots.toArray(), db.categories.toArray(), db.rules.toArray(), db.overrides.toArray(), db.statements.toArray(), db.instruments.toArray(), db.ops.toArray(), db.compositions.toArray(), db.goals.toArray(), db.settings.toArray(), db.finAccounts.toArray()]));
  const backupAt = ((await db.meta.get('ultimoBackup'))?.value as { at?: string } | undefined)?.at ?? null;
  const snaps = order(snapshots); const names = new Map([[FINECO, 'Fineco'], ...fin.map((f) => [f.id, f.name] as const)]); const finIds = [...names.keys()]; const withPension = settings.find((s) => s.key === 'pensione')?.value !== false;
  cats.sort((a, b) => a.order - b.order);
  const byImport = new Map<number, typeof raw>(); for (const r of raw) { const l = byImport.get(r.importId); if (l) l.push(r); else byImport.set(r.importId, [r]); }
  const conf = new Map(settings.map((s) => [s.key, s.value])); const saved = (conf.get('carte') as Card[] | undefined) ?? []; const cards = saved.map((c) => ({ ...c })); const readings = (conf.get('letture') as Reading[] | undefined) ?? []; const chosen = (conf.get('ricariche') as Record<string, string> | undefined) ?? {};
  const all: Movement[] = [], plastic: Movement[] = []; const seen = new Map<string, number>(); const note = (a: string, n = 1) => seen.set(a, (seen.get(a) ?? 0) + n);
  // I movimenti Fineco seguono una strada separata: nessun calcolo sotto li riceve.
  const finFiles: { account: string; parsed: FinParsed }[] = [];
  const finImports = imports.filter((i) => i.slot === 'fineco-conto').map((i): FinImport => { try { const p = parseFinecoMoves(byImport.get(i.id) ?? [], i.date1904); finFiles.push({ account: i.account ?? FINECO, parsed: p }); return { ...i, from: p.from, to: p.to, number: p.number, read: p.moves.length, problems: p.problems.length, failed: false }; } catch { return { ...i, from: null, to: null, number: null, read: 0, problems: 0, failed: true }; } });
  // Un Excel della sola carta dice da quando seguirla: dal suo periodo, anche se la data scritta e' piu' recente.
  for (const i of imports.filter((x) => x.slot === 'intesa-conto')) try { const p = parseIntesa(byImport.get(i.id) ?? [], i); const names1 = [...new Set(p.movements.map((m) => m.account))]; const c = i.account ? cards.find((x) => x.id === i.account) : names1.length === 1 ? cardOf(names1[0], cards) : null; const first = p.movements.map((m) => m.date).sort()[0]; const from = p.from && p.from < first ? p.from : first; if (c && from && from < c.from) c.from = from; } catch { /* segnalato sotto */ }
  const info = imports.filter((i) => i.slot === 'intesa-conto').map((i): ImportInfo => {
    try {
      const p = parseIntesa(byImport.get(i.id) ?? [], i);
      // File assegnato dall'utente a una carta: comanda la sua scelta, anche se la banca ci scrive il numero del conto. Tolta la carta, il file non torna mai tra le spese del conto.
      if (i.account) { const c = cards.find((x) => x.id === i.account); const own = c ? p.movements.filter((m) => m.date >= c.from).map((m) => ({ ...m, account: c.id })) : []; plastic.push(...own); return { ...i, period: { from: p.from, to: p.to }, read: 0, cards: p.movements.length - own.length, plastic: own.length, owner: i.account, problems: p.problems.length, failed: false }; }
      const kept = p.movements.filter((m) => !isCard(m) && !cardOf(m.account, cards)); for (const m of kept) all.push(m); const own = p.movements.filter((m) => isCard(m) || !!cardOf(m.account, cards)).flatMap((m) => { const c = cardOf(m.account, cards); if (!c) note(m.account); return c && m.date >= c.from ? [{ ...m, account: c.id }] : []; }); plastic.push(...own);
      return { ...i, period: { from: p.from, to: p.to }, read: kept.length, cards: p.movements.length - kept.length - own.length, plastic: own.length, owner: !kept.length && own.length ? own[0].account : null, problems: p.problems.length, failed: false };
    } catch { return { ...i, period: { from: null, to: null }, read: 0, cards: 0, plastic: 0, owner: null, problems: 0, failed: true }; }
  });
  // Righe lette dallo schermo o scritte a mano: valgono finche' non arriva il file della banca.
  const main = info.filter((i) => i.read > 0 || !(i.plastic + i.cards)); /* un file della sola carta non dice nulla sui giorni del conto */ const spans = main.filter((i) => !i.failed).map((i) => ({ ...i.period, at: i.importedAt }));
  const pairs = (conf.get('avvisicarte') as Record<string, string> | undefined) ?? {}; const noticeOf = (d: string) => pairs[d] ?? cardOf('Carta ' + d, cards)?.id ?? null; const notices = asReadings(conf.get('avvisi') as NoticeStore | undefined, noticeOf);
  const bankReads = [...readings, ...notices].filter((l) => l.bank !== 'fineco').flatMap((l): Reading[] => { if (!/^carta\b/i.test(l.account)) return [l]; const c = cardOf(l.account, cards); if (!c) { note(l.account, l.rows.length); return []; } return [{ ...l, account: c.id, rows: l.rows.filter((r) => r.date >= c.from) }]; });
  const base = reconcile(all, decisions), cardBase = reconcile(plastic, decisions); const { live, swap } = settle(bankReads, [...base.active, ...cardBase.active], spans); const read = live.map(({ l, r }) => asMovement(l, r)); const onCard = (m: Movement) => cards.some((c) => c.id === m.account);
  const top = topUps([...base.active, ...read.filter((m) => !onCard(m))], [...cardBase.active, ...read.filter(onCard)], cards, Object.fromEntries(Object.entries(chosen).map(([k, v]) => [swap.get(k) ?? k, v])));
  const outcome: Outcome = { ...base, active: [...base.active, ...cardBase.active, ...[...read, ...top.extra].map((m) => ({ ...m, eff: m.date }))], joined: [...base.joined, ...cardBase.joined], open: [...base.open, ...cardBase.open], fees: new Map([...base.fees, ...cardBase.fees]), own: new Set([...base.own, ...cardBase.own, ...top.inner]) };
  const mine = new Map(overrides.map((o) => [o.key, o])); for (const [from, to] of swap) { const o = mine.get(from); if (o && !mine.has(to)) mine.set(to, { ...o, key: to }); }
  const readSpans = bankReads.filter((l) => !onCard({ account: l.account } as Movement)).map(spanOf).filter((x): x is Period => !!x);
  const periods = [...main.map((i) => i.period), ...readSpans]; const covers = (a: string, b: string) => covered(a, b, periods);
  const first = classify(outcome, cats, rules, [...mine.values()]);
  const lines = accounts(outcome, noticeBalances(balances, conf.get('avvisi') as NoticeStore | undefined, noticeOf, cards.map((c) => c.id)), periods, finIds, cards.map((c) => c.id));
  const { total: all_, fineco, each } = withFineco(lines, snaps, balances); const total = all_ - (withPension ? 0 : fineco.pension ?? 0);
  const asOf = [...periods.map((p) => p.to), ...live.filter((x) => x.l.bank === 'intesa' && !x.l.id.startsWith(NOTICE) && !onCard({ account: x.l.account } as Movement)).map((x) => x.r.date)].filter((x): x is string => !!x).sort().at(-1) ?? null; for (const c of cards) names.set(c.id, c.name);
  const told = live.filter((x) => x.l.id.startsWith(NOTICE)); const seen1 = [asOf, ...told.map((x) => x.r.date)].filter((x): x is string => !!x).sort().at(-1) ?? null; const ahead = told.filter((x) => !asOf || x.r.date > asOf).reduce((a, x) => a + x.r.cents, 0);
  const finOfficial = mergeMoves(finFiles); const finRead = settle(readings.filter((l) => l.bank === 'fineco'), finOfficial, finImports.map((i) => ({ from: i.from, to: i.to, at: i.importedAt }))).live.map(({ l, r }) => asFinMove(l, r, finOfficial));
  const items = asOf ? adopt(first, new Set(recurring(first, asOf).filter((r) => r.fixed && r.cadence === 'mensile').flatMap((r) => r.keys)), cats) : first;
  const said = (conf.get('abbonamenti') as SaidMap | undefined) ?? {}; const born = items.map((i) => i.date).sort()[0]; const full1 = fullMonths(monthsOf(items), covers).filter((m) => !born?.startsWith(m) || Number(born.slice(8)) <= 5); /* Il mese in cui nasce il conto non e' un mese intero. */ const paid = asOf ? pays(items, full1, asOf, (conf.get('accrediti') as PaySaid | undefined) ?? {}) : null; const rec = asOf && paid ? withSubs(withPays(recurring(items, asOf), paid), items, said, asOf) : [];
  const months = monthsOf(items);
  // L'andamento parte dai file della banca: una lettura dallo schermo aggiunge giorni in fondo, ma un suo buco non deve cancellare la storia.
  const solid = main.map((i) => i.period).some((p) => p.from && p.to) ? main.map((i) => i.period) : periods;
  const hist = lines.filter((l) => !isFineco(l.id)).map((l) => accountHistory(l, outcome, solid));
  const finecoSeries = finecoTogether(finIds.map((id) => finecoHistory(statements, snaps, id))); const current = latest(snaps); const forWorth = finecoSeries.map((p) => ({ d: p.d, v: p.v - (withPension ? 0 : p.pension) }));
  return {
    backupAt, finImports, moves: [...finOfficial, ...finRead].sort((a, b) => b.date.localeCompare(a.date) || a.key.localeCompare(b.key)), cards, readings, topups: top, seenCards: seen, readLive: new Set([...live.map(({ l, r }) => rowKey(l, r)), ...finRead.map((m) => m.key)]), imports: info, outcome, decisions, snapshots: snaps, statements, lines, folio: portfolioAll(current), fineco, each, names, finIds, withPension, current, total, rows: raw.length + snapshots.reduce((a, s) => a + s.holdings.length, 0),
    cats, rules, items, months, full: full1, payAsk: paid?.ask ?? [], asOf, seen: seen1, ahead, noticeOf, rec, said, maybe: asOf ? maybeSubs(rec, items, said, asOf) : [], alerts: asOf ? alerts(items, rec, asOf) : [], refunds: refunds(items),
    worth: finecoSeries.length ? combine([...hist, forWorth]) : combine(hist), bank: combine(hist), cc: combine(lines.filter((l) => l.id.startsWith('Conto ') && !isFineco(l.id)).map((l) => accountHistory(l, outcome, solid))), finecoSeries, holdings: rowsOf(current, meta), meta, ops, positions: positions(ops), comps: new Map(comps.map((c) => [c.holding, c])), goals, settings: new Map(settings.map((s) => [s.key, s.value])), covers,
  };
}
