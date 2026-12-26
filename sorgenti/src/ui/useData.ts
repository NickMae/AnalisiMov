import { alerts, fullMonths, monthsOf, recurring, refunds, type Alert, type Recurring } from '../core/analysis';
import { adopt, classify, type Category, type Item, type Rule } from '../core/categories';
import type { Composition } from '../core/composition';
import type { Decision, Goal, ImportRec, ProvaDB, Snapshot } from '../core/db';
import { positions, type Op, type Position } from '../core/engine';
import { accountHistory, combine, finecoHistory, finecoTogether, type FinPoint, type Point, type Statement } from '../core/history';
import { mergeMoves, parseFinecoMoves, type FinImport, type FinMove, type FinParsed } from '../core/finmov';
import { rowsOf, type Instrument, type Row } from '../core/invest';
import { isCard, parseIntesa, type Movement } from '../core/intesa';
import { reconcile, type Outcome } from '../core/reconcile';
import { accounts, covered, FINECO, isFineco, latest, order, portfolioAll, withFineco, type AccountLine, type Fineco, type Period } from '../core/wealth';

export interface ImportInfo extends ImportRec { period: Period; read: number; cards: number; problems: number; failed: boolean }
export interface Data {
  imports: ImportInfo[]; outcome: Outcome; decisions: Decision[]; snapshots: Snapshot[]; statements: Statement[]; lines: AccountLine[]; folio: ReturnType<typeof portfolioAll>; fineco: Fineco; each: Map<string, Fineco>; names: Map<string, string>; finIds: string[]; withPension: boolean; total: number; rows: number;
  cats: Category[]; rules: Rule[]; items: Item[]; months: string[]; full: string[]; asOf: string | null; rec: Recurring[]; alerts: Alert[]; refunds: ReturnType<typeof refunds>;
  worth: Point[]; bank: Point[]; cc: Point[]; finecoSeries: FinPoint[]; current: Snapshot[]; holdings: { rows: Row[]; total: number; other: number }; meta: Instrument[]; ops: Op[]; positions: Map<string, Position>; comps: Map<string, Composition>; goals: Goal[]; settings: Map<string, unknown>;
  finImports: FinImport[]; moves: FinMove[];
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
  const all: Movement[] = [];
  // I movimenti Fineco seguono una strada separata: nessun calcolo sotto li riceve.
  const finFiles: { account: string; parsed: FinParsed }[] = [];
  const finImports = imports.filter((i) => i.slot === 'fineco-conto').map((i): FinImport => { try { const p = parseFinecoMoves(byImport.get(i.id) ?? [], i.date1904); finFiles.push({ account: i.account ?? FINECO, parsed: p }); return { ...i, from: p.from, to: p.to, number: p.number, read: p.moves.length, problems: p.problems.length, failed: false }; } catch { return { ...i, from: null, to: null, number: null, read: 0, problems: 0, failed: true }; } });
  const info = imports.filter((i) => i.slot === 'intesa-conto').map((i): ImportInfo => {
    try {
      const p = parseIntesa(byImport.get(i.id) ?? [], i);
      const kept = p.movements.filter((m) => !isCard(m)); for (const m of kept) all.push(m);
      return { ...i, period: { from: p.from, to: p.to }, read: kept.length, cards: p.movements.length - kept.length, problems: p.problems.length, failed: false };
    } catch { return { ...i, period: { from: null, to: null }, read: 0, cards: 0, problems: 0, failed: true }; }
  });
  const periods = info.map((i) => i.period); const covers = (a: string, b: string) => covered(a, b, periods);
  const outcome = reconcile(all, decisions);
  const first = classify(outcome, cats, rules, overrides);
  const lines = accounts(outcome, balances, periods, finIds);
  const { total: all_, fineco, each } = withFineco(lines, snaps, balances); const total = all_ - (withPension ? 0 : fineco.pension ?? 0);
  const asOf = periods.map((p) => p.to).filter((x): x is string => !!x).sort().at(-1) ?? null;
  const items = asOf ? adopt(first, new Set(recurring(first, asOf).filter((r) => r.fixed && r.cadence === 'mensile').flatMap((r) => r.keys)), cats) : first;
  const rec = asOf ? recurring(items, asOf) : [];
  const months = monthsOf(items);
  const hist = lines.filter((l) => !isFineco(l.id)).map((l) => accountHistory(l, outcome, periods));
  const finecoSeries = finecoTogether(finIds.map((id) => finecoHistory(statements, snaps, id))); const current = latest(snaps); const forWorth = finecoSeries.map((p) => ({ d: p.d, v: p.v - (withPension ? 0 : p.pension) }));
  return {
    backupAt, finImports, moves: mergeMoves(finFiles), imports: info, outcome, decisions, snapshots: snaps, statements, lines, folio: portfolioAll(current), fineco, each, names, finIds, withPension, current, total, rows: raw.length + snapshots.reduce((a, s) => a + s.holdings.length, 0),
    cats, rules, items, months, full: fullMonths(months, covers), asOf, rec, alerts: asOf ? alerts(items, rec, asOf) : [], refunds: refunds(items),
    worth: finecoSeries.length ? combine([...hist, forWorth]) : combine(hist), bank: combine(hist), cc: combine(lines.filter((l) => l.id.startsWith('Conto ') && !isFineco(l.id)).map((l) => accountHistory(l, outcome, periods))), finecoSeries, holdings: rowsOf(current, meta), meta, ops, positions: positions(ops), comps: new Map(comps.map((c) => [c.holding, c])), goals, settings: new Map(settings.map((s) => [s.key, s.value])), covers,
  };
}
