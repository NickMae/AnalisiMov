import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import Dexie from 'dexie';
import { merge, parseFineco } from '../src/core/fineco';
import { parseIntesa } from '../src/core/intesa';
import { numberToCents, parseCents } from '../src/core/money';
import { ownKey, pairKey, reconcile } from '../src/core/reconcile';
import { accounts, covered, estimate, month, portfolio, withFineco } from '../src/core/wealth';
import { beforeEach, describe, expect, it } from 'vitest';
import { createBackup, open, restore, seal } from '../src/core/backup';
import { ProvaDB } from '../src/core/db';
import { archive, decide, integrity, removeImport, saveSnapshot, setBalance, wipe } from '../src/core/store';
import { guessHeader, shape, structureReport } from '../src/core/structure';
import { colIndex, colName, detectKind, readWorkbook, serialToISO } from '../src/core/xlsx';

const file = (n: string) => new Uint8Array(readFileSync('test/tmp/' + n));
const PW = 'password lunga 1';
let n = 0, db: ProvaDB;
beforeEach(() => { db = new ProvaDB('t' + n++, 3); });
const load = async (f = 'a.xlsx') => archive(db, 'intesa-conto', f, file(f), readWorkbook(file(f)));

describe('lettura Excel', () => {
  it('conserva valori originali, date, caratteri speciali', () => {
    const s = readWorkbook(file('a.xlsx')).sheets[0];
    expect(s.rows.length).toBe(403);
    const r = s.rows.find((x) => x.row === 5)!;
    expect(r.cells[0]).toMatchObject({ c: 0, t: 'd', v: '46023' });
    expect(serialToISO(r.cells[0].v)).toBe('2026-01-01');
    expect(r.cells[1].v).toBe('SEGRETO voce 0 & <è>');
    expect(r.cells[2]).toMatchObject({ t: 'n', v: '-12.34' });
  });
  it('riconosce i formati dal contenuto e li rifiuta con chiarezza', () => {
    expect(detectKind(file('vecchio.xls'))).toBe('xls');
    expect(() => readWorkbook(file('vecchio.xls'))).toThrow('FORMATO_XLS');
    expect(() => readWorkbook(file('finto.xls'))).toThrow('FORMATO_HTML');
    expect(() => readWorkbook(file('a.xlsx').slice(0, 900))).toThrow('FILE_DANNEGGIATO');
  });
  it('colonne e date', () => {
    expect([colIndex('A1'), colIndex('AA10'), colName(27)]).toEqual([0, 26, 'AB']);
    expect(serialToISO('0', true)).toBe('1904-01-01');
  });
});
describe('referto della struttura', () => {
  it('non contiene dati, solo intestazioni e forme', () => {
    const s = readWorkbook(file('a.xlsx')).sheets[0];
    expect(guessHeader(s)).toBe(4);
    const r = structureReport('Prova', s, 2, 4);
    expect(r).toContain('Colonna importo');
    for (const x of ['SEGRETO', 'voce', '12.34', '46023', '1.234', '1.000', '2026']) expect(r).not.toContain(x);
    expect(r).toContain('NUMERO testo, segno - davanti, migliaia ".", decimali "," x2');
  });
  it('descrive ISIN e testi senza rivelarli', () => {
    expect(shape({ c: 0, t: 's', v: 'XX0000000001' })).toBe('ISIN');
    expect(shape({ c: 0, t: 's', v: 'Mario Rossi' })).toBe('TESTO');
    expect(shape({ c: 0, t: 's', v: '31/12/2026' })).toBe('DATA testo 99/99/9999');
  });
});
describe('archivio', () => {
  it('rifiuta lo stesso file due volte e resta integro', async () => {
    await load(); await expect(load()).rejects.toThrow('GIA_IMPORTATO');
    expect(await integrity(db)).toMatchObject({ imports: 1, rows: 403, intact: true });
  });
  it('si accorge di una riga modificata o sparita', async () => {
    const id = await load();
    await db.rawRows.update([id, 'Prova', 5], { cells: [{ c: 0, t: 'n', v: '9' }] });
    expect((await integrity(db)).intact).toBe(false);
    await removeImport(db, id); await load(); await db.rawRows.where('importId').above(0).limit(1).delete();
    expect((await integrity(db)).intact).toBe(false);
  });
});
describe('backup', () => {
  it('andata e ritorno identici, senza testo in chiaro', async () => {
    await load(); await load('b.xlsx');
    const before = await db.rawRows.toArray();
    const b = await createBackup(db, PW, 't');
    expect(b.text).not.toContain('SEGRETO'); expect(b.text).not.toContain('a.xlsx');
    await wipe(db); expect(await db.rawRows.count()).toBe(0);
    await restore(db, await open(b.text, PW, 3));
    expect(await db.rawRows.toArray()).toEqual(before);
    expect((await integrity(db)).intact).toBe(true);
  });
  it('rifiuta password errata, file alterato, troncato, intestazione modificata, password corta', async () => {
    await load();
    const { text } = await createBackup(db, PW, 't');
    await expect(open(text, PW + 'x', 3)).rejects.toThrow('PASSWORD_O_FILE');
    const j = JSON.parse(text);
    const flip = { ...j, data: (j.data[0] === 'A' ? 'B' : 'A') + j.data.slice(1) };
    await expect(open(JSON.stringify(flip), PW, 3)).rejects.toThrow('PASSWORD_O_FILE');
    await expect(open(JSON.stringify({ ...j, createdAt: '2020-01-01' }), PW, 3)).rejects.toThrow('PASSWORD_O_FILE');
    await expect(open(text.slice(0, -50), PW, 3)).rejects.toThrow('NON_E_UN_BACKUP');
    await expect(createBackup(db, 'corta', 't')).rejects.toThrow('PASSWORD_CORTA');
  });
  it('rifiuta contenuti incoerenti e versioni future', async () => {
    await load();
    const p = { schema: 1, createdAt: 'x', imports: await db.imports.toArray(), rawRows: (await db.rawRows.toArray()).slice(1) };
    await expect(open(await seal(p, PW, 't'), PW, 3)).rejects.toThrow('BACKUP_INCOERENTE');
    await expect(open(await seal({ ...p, schema: 9 }, PW, 't'), PW, 3)).rejects.toThrow('BACKUP_PIU_RECENTE');
  });
  it('se il ripristino fallisce a metà, i dati attuali restano', async () => {
    await load(); const before = await db.rawRows.toArray();
    const imports = await db.imports.toArray();
    await expect(restore(db, { schema: 1, createdAt: '', imports, rawRows: [before[0], before[0]] })).rejects.toThrow();
    expect(await db.rawRows.toArray()).toEqual(before); expect((await integrity(db)).intact).toBe(true);
  });
});
describe('aggiornamento dello schema', () => {
  it('v1 -> v3 -> v4 conserva dati vecchi e nuovi', async () => {
    db = new ProvaDB('m' + n++, 1); await load(); const name = db.name; db.close();
    const v3 = new ProvaDB(name, 3); expect(await integrity(v3)).toMatchObject({ rows: 403, intact: true });
    await setBalance(v3, 'x', 100, '2026-01-01'); await saveSnapshot(v3, '2026-01-01', ['i'], [{ name: 'A', qty: '1', gainCents: 100, pct: '1,00', edited: false }]); v3.close();
    const v4 = new ProvaDB(name, 4); expect(await integrity(v4)).toMatchObject({ rows: 404, intact: true }); expect(await v4.balances.count()).toBe(1); v4.close();
  });
  it('v1 -> v2 conserva ogni riga', async () => {
    db = new ProvaDB('m' + n++, 1); await load(); const before = await db.rawRows.toArray(); const name = db.name; db.close();
    const v2 = new ProvaDB(name, 2);
    expect(await v2.rawRows.toArray()).toEqual(before); expect(v2.verno).toBe(2);
    expect((await integrity(v2)).intact).toBe(true); expect(await v2.imports.orderBy('importedAt').count()).toBe(1); v2.close();
  });
  it('una migrazione che fallisce non perde i dati', async () => {
    db = new ProvaDB('m' + n++, 1); await load(); const name = db.name; db.close();
    const broken = new Dexie(name);
    broken.version(1).stores({ meta: 'key', imports: '++id, &sha256, slot', rawRows: '[importId+sheet+row], importId', launches: '++id' });
    broken.version(2).stores({}).upgrade(async (tx) => { await tx.table('rawRows').clear(); throw new Error('guasto'); });
    await expect(broken.open()).rejects.toThrow(); broken.close();
    const again = new ProvaDB(name, 1);
    expect(await integrity(again)).toMatchObject({ rows: 403, intact: true }); again.close();
  });
});

const movs = (f: string, id: number) => { const wb = readWorkbook(file(f)); return parseIntesa(wb.sheets.flatMap((x) => x.rows.map((r) => ({ importId: id, sheet: x.name, ...r }))), { id, sha256: String(id).repeat(64), date1904: false }); };
describe('importi', () => {
  it('legge i formati italiani e rifiuta quelli ambigui', () => {
    expect(['1.234,56', '1234,5', '-7,10', '1.000', '12.34', '0'].map(parseCents)).toEqual([123456, 123450, -710, 100000, 1234, 0]);
    expect(['', 'abc', '1,234,5', '1.23.4', '12,345'].map(parseCents)).toEqual([null, null, null, null, null]);
    expect([numberToCents('-41.369999999999997'), numberToCents('1.005'), numberToCents('')]).toEqual([-4137, null, null]);
  });
});
describe('importatore Intesa', () => {
  it('legge periodo, conteggio, tipi e riferimenti', () => {
    const p = movs('intesa1.xlsx', 1);
    expect([p.from, p.to, p.declared, p.movements.length, p.problems.length]).toEqual(['2026-11-10', '2026-11-12', 6, 6, 0]);
    expect(p.movements.map((m) => m.kind)).toEqual(['altro', 'salvadanaio', 'bonifico', 'commissione', 'altro', 'altro']);
    expect(p.movements[0].ident).toBe('POS 10/111130 1111111/00001'); expect(p.movements[1].ident).toBeNull();
  });
  it('rifiuta un file con colonne diverse e isola le righe sbagliate', () => {
    expect(() => movs('a.xlsx', 1)).toThrow('INTESA_COLONNE');
    const wb = readWorkbook(file('intesa1.xlsx')); const rows = wb.sheets[0].rows.map((r) => ({ importId: 1, sheet: 's', row: r.row, cells: r.cells.map((c) => (r.row === 21 && c.c === 7 ? { ...c, t: 's' as const, v: 'boh' } : c)) }));
    const p = parseIntesa(rows, { id: 1, sha256: 'x'.repeat(64), date1904: false });
    expect(p.movements.length).toBe(5); expect(p.problems).toEqual([{ row: 21, why: 'importo' }]);
  });
});
describe('riconciliazione', () => {
  const both = () => [...movs('intesa1.xlsx', 1).movements, ...movs('intesa2.xlsx', 2).movements];
  it('unisce da sola le righe ripetute e quelle contabilizzate, chiede solo il dubbio', () => {
    const o = reconcile(both(), []);
    expect(o.joined.map((p) => [p.level, p.keep.title])).toEqual([['certa', 'Libreria Inventata'], ['probabile', 'Arrotondamento operazioni'], ['probabile', 'Fornaio Fantasia Srl']]);
    expect(o.open.map((p) => [p.type, p.level, p.keep.title])).toEqual([['contabilizzato', 'dubbia', 'Merceria Blu']]);
    expect(o.active.length).toBe(8); expect(o.fees.size).toBe(1);
  });
  it('applica conferme, rifiuti e separazioni', () => {
    const o = reconcile(both(), []); const at = '';
    const all = reconcile(both(), o.open.map((p) => ({ key: p.key, yes: p.type === 'duplicato' || p.level === 'probabile', at })));
    expect([all.open.length, all.joined.length, all.active.length]).toEqual([0, 3, 8]);
    expect(all.active.filter((m) => m.cents === -3300).length).toBe(2);
    expect(reconcile(both(), [{ key: o.joined[0].key, yes: false, at }]).active.length).toBe(9);
  });
  it('due pagamenti uguali nello stesso file restano due', () => {
    const l = movs('intesa1.xlsx', 1).movements; const twin = { ...l[0], row: 99, key: 'k:99' };
    expect(reconcile([...l, twin], []).active.length).toBe(7);
  });
  it('gli stessi movimenti in due o tre file contano una volta, anche senza riferimento della banca', () => {
    const l = movs('intesa1.xlsx', 1).movements; const plain = [...l, { ...l[0], row: 98, key: 'k:98' }].map((m) => ({ ...m, ident: null })); const again = (n: number) => plain.map((m) => ({ ...m, importId: n, key: n + m.key }));
    for (const x of [[...plain, ...again(2)], [...plain, ...again(2), ...again(3)]]) { const o = reconcile(x, []); expect([o.active.length, o.open.length]).toEqual([7, 0]); expect(o.active.reduce((a, m) => a + m.cents, 0)).toBe(plain.reduce((a, m) => a + m.cents, 0)); }
    // Il secondo file ha un pagamento uguale in piu': resta il numero piu' alto. "Separa" riporta la riga.
    const more = [...again(2), { ...again(2)[0], row: 97, key: 'z:97' }]; expect(reconcile([...plain, ...more], []).active.length).toBe(8); const o = reconcile([l[1], { ...l[1], importId: 2, key: 'q' }], []); expect(reconcile([l[1], { ...l[1], importId: 2, key: 'q' }], [{ key: o.joined[0].key, yes: false, at: '' }]).active.length).toBe(2);
    // Testo ritoccato dalla banca: una sola operazione. Se un file contiene tutte e due le versioni, sono due.
    const a = { ...l[0], ident: null, details: 'Libreria inventata Roma' }, b = { ...a, importId: 2, key: 'b', details: 'Libreria inventata Roma centro' }; expect(reconcile([a, b], []).active.length).toBe(1); expect(reconcile([a, b, { ...a, importId: 2, key: 'c', row: 50 }], []).active.length).toBe(2);
  });
  it('importo e data uguali con testo diverso non bastano', () => {
    const [m] = movs('intesa1.xlsx', 1).movements; const o = reconcile([m, { ...m, key: 'z:1', importId: 2, title: 'Altro negozio', details: 'diverso' }], []);
    expect([o.active.length, o.joined.length]).toEqual([2, 0]);
  });
  it('eliminare il primo file non raddoppia i movimenti degli altri due', () => {
    const m2 = movs('intesa1.xlsx', 2).movements, m3 = movs('intesa1.xlsx', 3).movements;
    expect(reconcile([...m2, ...m3], []).active.filter((m) => m.title === 'Libreria Inventata').length).toBe(1);
  });
});
describe('saldi e titoli', () => {
  const P = (f: string, id: number) => { const p = movs(f, id); return { from: p.from, to: p.to }; };
  it('senza saldo dichiarato non mostra un saldo', () => {
    const o = reconcile(movs('intesa1.xlsx', 1).movements, []);
    expect(accounts(o, [], [P('intesa1.xlsx', 1)]).map((l) => l.cents)).toEqual([null, null, null]);
  });
  it('somma solo i movimenti successivi e passa al Salvadanaio', () => {
    const o = reconcile(movs('intesa1.xlsx', 1).movements, []);
    const b = [{ account: 'Conto 9999/00001111', cents: 100000, date: '2026-11-10', at: '' }, { account: 'Salvadanaio Intesa', cents: 1000, date: '2026-11-09', at: '' }];
    const l = accounts(o, b, [P('intesa1.xlsx', 1)]);
    expect(l[0]).toMatchObject({ cents: 100000 - 50000 - 50 - 2010 - 3300, asOf: '2026-11-12', gap: false }); expect(l[1].cents).toBe(1250);
    expect(accounts(o, [{ ...b[0], date: '2026-11-01' }], [P('intesa1.xlsx', 1)])[0].gap).toBe(true);
  });
  it('un pagamento gia nel saldo disponibile non viene tolto due volte quando la banca lo contabilizza', () => {
    const a = movs('intesa1.xlsx', 1).movements.filter((m) => m.details === 'Fornaio Fantasia'), c = movs('intesa2.xlsx', 2).movements.filter((m) => m.title.startsWith('Fornaio')).map((m) => ({ ...m, date: '2026-11-13' }));
    const o = reconcile([...a, ...c], [{ key: pairKey(a[0], c[0]), yes: true, at: '' }]);
    expect(accounts(o, [{ account: a[0].account, cents: 5000, date: '2026-11-12', at: '' }], [P('intesa2.xlsx', 2)])[0].cents).toBe(5000);
  });
  it('riconosce i buchi tra i periodi', () => {
    expect(covered('2026-01-01', '2026-01-31', [{ from: '2026-01-15', to: '2026-01-31' }, { from: '2025-12-01', to: '2026-01-14' }])).toBe(true);
    expect(covered('2026-01-01', '2026-01-31', [{ from: '2026-01-16', to: '2026-01-31' }, { from: '2025-12-01', to: '2026-01-14' }])).toBe(false);
  });
  it('Salvadanaio e trasferimenti indicati non sono spese', () => {
    const l = movs('intesa1.xlsx', 1).movements;
    expect(month(reconcile(l, []), '2026-11').out).toBe(750 + 50000 + 50 + 2010 + 3300);
    expect(month(reconcile(l, [{ key: ownKey(l[2]), yes: true, at: '' }]), '2026-11')).toMatchObject({ out: 6110, moved: 50250 });
  });
  it('stima il valore con intervallo e si ferma se non puo', () => {
    expect(estimate({ gainCents: 10000, pct: '10,00' })).toEqual({ cost: 100000, value: 110000, low: 109950, high: 110050, exact: false });
    expect(estimate({ gainCents: -5000, pct: '-5,00' })).toMatchObject({ cost: 100000, value: 95000 });
    expect(estimate({ gainCents: 100, pct: '0,00' })).toBeNull(); expect(estimate({ gainCents: 100, pct: '-1,00' })).toBeNull();
  });
});
describe('lettura Fineco', () => {
  const HEAD = 'Dossier 1\nSintesi | Azioni\nVALORIZZAZIONE €   VAR €   VAR %\n2.150,00   150,00 7,50%\n';
  it('legge totale, righe e dettagli di un titolo aperto', () => {
    const r = parseFineco(HEAD + 'ALFA SPA *\nQ.ta 12   +100,00 €   10,00%\nPMC   83,33333\nP.MERCATO   91,6\nVAL. CARICO EUR   1000,00\nVAL. MERCATO EUR   1100,00\nTIPO   Azione\n© Proteggi posizione >\nChiudi posizione\nBETA ETF\nQ.ta 4  +50,00 €  5,00%');
    expect(r.total).toEqual({ value: '2.150,00', gain: '150,00', pct: '7,50' });
    expect(r.rows[0]).toEqual({ name: 'ALFA SPA', qty: '12', gain: '100,00', pct: '10,00', pmc: '83,33333', cost: '1000,00', value: '1100,00', type: 'Azione', doubts: [] });
    expect(r.rows[1]).toMatchObject({ name: 'BETA ETF', value: '', doubts: [] });
  });
  it('scarta un totale che non torna e segnala dettagli incoerenti', () => {
    expect(parseFineco(HEAD.replace('150,00 7', '180,00 7')).total).toBeNull();
    const r = parseFineco('ALFA\nQ.ta 12 +100,00 € 10,00%\nVAL. CARICO EUR 1000,00\nVAL. MERCATO EUR 1700,00').rows[0];
    expect(r.doubts).toEqual(['carico più guadagno non dà il valore di mercato']);
  });
  it('lascia vuoto cio che non e chiaro', () => {
    const r = parseFineco('GAMMA\nQ.ta 5  +1?,30 €  19.45%\nDELTA\nQ.ta 5  +1,00 €  -2,00%').rows;
    expect(r[0].gain).toBe(''); expect(r[0].doubts.length).toBeGreaterThan(0); expect(r[1].doubts).toContain('guadagno e percentuale hanno segno opposto');
  });
  it('unisce le schermate: ripetizioni, righe tagliate, dettagli da completare, valori diversi', () => {
    const l = (t: string) => parseFineco(t);
    const m = merge([l('ALFA\nQ.ta 1 +1,00 € 1,00%'), l('Sintesi | x\nQ.ta 1 +1,00 € 1,00%\nVAL. MERCATO EUR 101,00\nBETA\nQ.ta 2 +2,00 € 1,00%')]);
    expect([m.rows.length, m.repeated, m.rows[0].name, m.rows[0].value]).toEqual([2, 1, 'ALFA', '101,00']);
    expect(merge([l('ALFA\nQ.ta 1 +1,00 € 1,00%'), l('ALFA\nQ.ta 1 +2,00 € 1,00%')]).rows[1].doubts).toContain('titolo già presente con valori diversi');
  });
  it('il saldo Fineco comprende i titoli: non si sommano due volte', () => {
    const snap = (date: string, v: number) => ({ id: 1, date, at: date, images: [], hash: '', holdings: [], total: { valueCents: v, gainCents: 0 } });
    const line = (cents: number | null, date = '2026-01-10') => accounts(reconcile([], []), cents === null ? [] : [{ account: 'Conto Fineco', cents, date, at: '' }], []);
    const f = (l: ReturnType<typeof line>, s: ReturnType<typeof snap>[]) => withFineco(l, s);
    expect(f(line(1000000), [snap('2026-01-10', 900000)])).toMatchObject({ total: 1000000, fineco: { cash: 100000, titles: 900000, low: false } });
    // Titoli aggiornati dopo: la liquidita' resta quella, cambia solo il valore dei titoli.
    expect(f(line(1000000), [snap('2026-01-10', 900000), snap('2026-02-01', 950000)])).toMatchObject({ total: 1050000, fineco: { cash: 100000, titles: 950000 } });
    // Senza saldo Fineco contano i soli titoli; senza titoli conta il saldo.
    expect(f(line(null), [snap('2026-01-10', 900000)])).toMatchObject({ total: 900000, fineco: { cash: null } });
    expect(f(line(1000000), [])).toMatchObject({ total: 1000000, fineco: { cash: null, titles: null } });
    // Un saldo piu' basso dei titoli viene segnalato.
    expect(f(line(50000), [snap('2026-01-10', 900000)]).fineco.low).toBe(true);
  });
  it('usa il totale di Fineco e dichiara quanto manca', () => {
    const h = { name: 'A', qty: '1', gainCents: 10000, pct: '10,00', edited: false };
    const s = { id: 1, date: '', at: '', images: [], hash: '', holdings: [h] };
    expect(portfolio({ ...s, total: { valueCents: 215000, gainCents: 15000 } })).toMatchObject({ value: 215000, exact: true, gap: 5000, missing: 0 });
    expect(portfolio(s)).toMatchObject({ value: 110000, exact: false, gap: null }); expect(portfolio({ ...s, holdings: [{ ...h, valueCents: 110000 }] })).toMatchObject({ exact: true });
  });
});
describe('backup dei nuovi dati', () => {
  it('riporta saldi, conferme e titoli, e accetta un backup della versione 1', async () => {
    await load(); await setBalance(db, 'x', 5, '2026-01-01'); await decide(db, 'k', true); await saveSnapshot(db, '2026-01-01', [], [{ name: 'A', qty: '1', gainCents: 1, pct: '1,00', edited: true }]);
    const dump = async () => JSON.stringify([await db.balances.toArray(), await db.decisions.toArray(), await db.snapshots.toArray(), await db.rawRows.toArray()]);
    const before = await dump(); const b = await createBackup(db, PW, 't'); await wipe(db); await restore(db, await open(b.text, PW, 3)); expect(await dump()).toBe(before);
    const old = { schema: 1, createdAt: 'x', imports: await db.imports.toArray(), rawRows: await db.rawRows.toArray() };
    await restore(db, await open(await seal(old, PW, 't'), PW, 3)); expect(await db.snapshots.count()).toBe(0); expect((await integrity(db)).intact).toBe(true);
  });
  it('si accorge di un titolo modificato', async () => {
    const id = await saveSnapshot(db, '2026-01-01', [], [{ name: 'A', qty: '1', gainCents: 1, pct: '1,00', edited: false }]);
    await db.snapshots.update(id as number, { holdings: [] }); expect((await integrity(db)).intact).toBe(false);
  });
});
