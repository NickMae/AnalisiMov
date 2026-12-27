import Dexie, { type DexieOptions, type EntityTable, type Table } from 'dexie';
import { DEFAULTS, type Category, type Override, type Rule } from './categories';
import type { Composition } from './composition';
import type { Op } from './engine';
import type { Statement } from './history';
import type { Instrument } from './invest';
import type { Cell } from './xlsx';

export type Slot = 'intesa-conto' | 'fineco-conto' | 'fineco-titoli';
export const SLOTS: { id: Slot; name: string }[] = [
  { id: 'intesa-conto', name: 'Movimenti Intesa' },
];
export interface ImportRec { id: number; slot: Slot; fileName: string; sha256: string; importedAt: string; rowCount: number; rowsHash: string; date1904: boolean; account?: string }
export interface RawRow { importId: number; sheet: string; row: number; cells: Cell[] }
export interface Launch { id: number; at: string; version: string; schema: number; standalone: boolean; offline: boolean; persisted: boolean; imports: number; rows: number; expected: number; intact: boolean; restartConfirmed?: boolean }
/** Saldo scritto dall'utente: disponibile, a fine giornata. */
export interface Balance { account: string; cents: number; date: string; at: string }
/** Decisione dell'utente su una coppia di movimenti o su un singolo movimento. */
export interface Decision { key: string; yes: boolean; at: string }
export interface Holding { name: string; qty: string; gainCents: number; pct: string; edited: boolean; pmc?: string; costCents?: number; valueCents?: number; type?: string }
/** Fotografia del portafoglio a una data, confermata dall'utente. */
export interface Snapshot { id: number; date: string; at: string; images: string[]; holdings: Holding[]; hash: string; total?: { valueCents: number; gainCents: number }; account?: string }
/** Conto Fineco aggiunto o rinominato dall'utente. */
export interface FinAccount { id: string; name: string }
export interface Goal { id: number; name: string; target: number; date: string; have: number }
export interface Setting { key: string; value: unknown }
export interface Meta { key: string; value: unknown }

export class ProvaDB extends Dexie {
  meta!: EntityTable<Meta, 'key'>;
  imports!: EntityTable<ImportRec, 'id'>;
  rawRows!: Table<RawRow, [number, string, number]>;
  launches!: EntityTable<Launch, 'id'>;
  balances!: EntityTable<Balance, 'account'>;
  decisions!: EntityTable<Decision, 'key'>;
  snapshots!: EntityTable<Snapshot, 'id'>;
  categories!: EntityTable<Category, 'id'>;
  rules!: EntityTable<Rule, 'key'>;
  overrides!: EntityTable<Override, 'key'>;
  statements!: EntityTable<Statement, 'id'>;
  instruments!: EntityTable<Instrument, 'name'>;
  ops!: EntityTable<Op, 'id'>;
  compositions!: EntityTable<Composition, 'id'>;
  goals!: EntityTable<Goal, 'id'>;
  finAccounts!: EntityTable<FinAccount, 'id'>;
  settings!: EntityTable<Setting, 'key'>;
  constructor(name = 'finanze-prova', schema: number = __SCHEMA__, where?: DexieOptions) {
    super(name, where);
    // Regola: una versione pubblicata non si modifica mai, se ne aggiunge un'altra.
    this.version(1).stores({ meta: 'key', imports: '++id, &sha256, slot', rawRows: '[importId+sheet+row], importId', launches: '++id' });
    if (schema >= 2) {
      this.version(2).stores({ imports: '++id, &sha256, slot, importedAt' })
        .upgrade((tx) => tx.table('meta').put({ key: 'migrazione', value: { da: 1, a: 2, il: new Date().toISOString() } }));
    }
    if (schema >= 3) this.version(3).stores({ balances: 'account', decisions: 'key', snapshots: '++id, date' });
    // La 4 serve solo a provare un aggiornamento con dati veri: aggiunge un indice.
    if (schema >= 4) this.version(4).stores({ snapshots: '++id, date, at' });
    if (schema >= 5) {
      this.version(5).stores({ categories: 'id', rules: 'key', overrides: 'key', statements: '++id, account, date', instruments: 'name', ops: '++id, name, date', compositions: '++id, holding', goals: '++id', finAccounts: 'id', settings: 'key' })
        .upgrade(async (tx) => {
          // I saldi gia' scritti diventano il primo punto dello storico.
          const old: Balance[] = await tx.table('balances').toArray();
          await tx.table('statements').bulkAdd(old.map((b) => ({ ...b, computed: null })));
          await tx.table('categories').bulkPut(DEFAULTS);
        });
      this.on('populate', (tx) => tx.table('categories').bulkPut(DEFAULTS));
    }
  }
}
