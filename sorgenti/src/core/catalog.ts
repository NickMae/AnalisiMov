/**
 * Elenco uguale per chiunque usi l'app. Si scaricano sempre tutti, in ordine di anzianita' del dato: ne' il fornitore dei prezzi ne' chi legge
 * questo codice possono capire quali titoli possiede l'utente. Il confronto avviene solo nel telefono.
 */
export interface Sym { s: string; cur: 'EUR' | 'USD'; same: boolean }
export interface Asset { id: string; name: string; cls: string; match: RegExp; syms: Sym[]; news?: string }
const eu = (s: string): Sym => ({ s, cur: 'EUR', same: true }), us = (s: string): Sym => ({ s, cur: 'USD', same: true }), like = (s: string): Sym => ({ s, cur: 'USD', same: false }), likeEu = (s: string): Sym => ({ s, cur: 'EUR', same: false });
const G = 'Azioni globali', A = 'Azioni di area o settore', E = 'Mercati emergenti', S = 'Azioni singole', B = 'Obbligazioni', M = 'Materie prime';
const etf = (id: string, name: string, cls: string, match: RegExp, ...syms: Sym[]): Asset => ({ id, name, cls, match, syms });
const one = (t: string, name: string, match: RegExp, ...syms: Sym[]): Asset => ({ id: t, name, cls: S, match, syms: syms.length ? syms : [us(t)], news: t });
export const CATALOG: Asset[] = [
  etf('mondo-em', 'Mondo, FTSE All-World', G, /ftse all-?world/i, eu('VWCE.DEX'), like('VT')), etf('mondo', 'Mondo sviluppato, MSCI World', G, /msci world(?!.*(small|info|health|energy|min))/i, eu('EUNL.DEX'), like('URTH')),
  etf('piccole-mondo', 'Piccole aziende del mondo', A, /world small cap/i, eu('IUSN.DEX'), like('VSS')), etf('stabile', 'Azioni mondiali a bassa oscillazione', G, /min(imum)? vol/i, eu('IQQ0.DEX'), like('ACWV')),
  etf('obblig-mondo', 'Obbligazioni globali coperte in euro', B, /global agg/i, eu('EUNA.DEX'), like('BNDX')), etf('inflazione', 'Titoli di Stato euro legati all’inflazione', B, /inflation/i, eu('IBCI.DEX')), etf('monetario', 'Mercato monetario in euro', 'Liquidità', /overnight|money market/i, eu('XEON.DEX')),
  etf('emergenti', 'Mercati emergenti, MSCI EM', E, /msci em(erging)?\b/i, eu('IQQE.DEX'), like('EEM')), etf('usa', 'Stati Uniti, S&P 500', A, /s&p ?500(?!.*(tech|health|energy))/i, eu('SXR8.DEX'), like('IVV')),
  etf('nasdaq', 'Nasdaq 100', A, /nasdaq/i, eu('SXRV.DEX'), like('QQQ')), etf('europa', 'Europa, STOXX 600', A, /(stoxx europe 600|msci europe)(?!.*(health|bank|tech|oil|small|energy))/i, eu('EXSA.DEX'), like('VGK')),
  etf('difesa', 'Difesa', A, /defen[cs]e/i, eu('DFEN.DEX'), like('ITA')), etf('quantum', 'Calcolo quantistico', A, /quantum computing ucits/i, like('QTUM')), etf('salute-eu', 'Salute Europa', A, /europe 600 health/i, likeEu('EXV4.DEX'), like('IXJ')),
  etf('digitale', 'Digitalizzazione e tecnologia', A, /digitali[sz]ation/i, like('QQQ')), etf('piccole', 'Piccole aziende USA', A, /russell 2000|small cap/i, like('IWM')), etf('immobili', 'Immobiliare quotato', A, /real estate|property/i, like('VNQ')),
  etf('oro', 'Oro', M, /\bgold\b/i, eu('4GLD.DEX'), like('GLD')), etf('gov-eur', 'Titoli di Stato euro', B, /euro? gov/i, eu('EUNH.DEX'), like('BWX')), etf('gov-usa', 'Titoli di Stato USA 7-10 anni', B, /treasury.*7-10/i, like('IEF')), etf('gov-breve', 'Titoli di Stato USA a breve', B, /treasury.*(0-1|1-3)/i, like('SHY')),
  one('ABT', 'Abbott', /abbott/i), one('SNY', 'Sanofi', /sanofi/i, eu('SAN.PAR'), like('SNY')), one('QBTS', 'D-Wave Quantum', /d-?wave/i), one('IONQ', 'IonQ', /ionq/i), one('RGTI', 'Rigetti', /rigetti/i), one('IBM', 'IBM', /^ibm|business mach/i),
  one('AAPL', 'Apple', /^apple/i), one('MSFT', 'Microsoft', /microsoft/i), one('NVDA', 'Nvidia', /nvidia/i), one('GOOGL', 'Alphabet', /alphabet/i), one('AMZN', 'Amazon', /amazon/i), one('META', 'Meta', /meta platf/i), one('TSM', 'TSMC', /taiwan semi|tsmc/i), one('ASML', 'ASML', /asml/i),
  one('JNJ', 'Johnson & Johnson', /johnson/i), one('PFE', 'Pfizer', /pfizer/i), one('MRK', 'Merck USA', /merck/i), one('NVO', 'Novo Nordisk', /novo nord/i), one('LLY', 'Eli Lilly', /lilly/i), one('LMT', 'Lockheed Martin', /lockheed/i), one('RTX', 'RTX', /raytheon|^rtx/i),
  one('JPM', 'JPMorgan', /jpmorgan chase|^jpm/i), one('V', 'Visa', /^visa/i), one('KO', 'Coca-Cola', /coca/i), one('PG', 'Procter & Gamble', /procter/i), one('XOM', 'Exxon Mobil', /exxon/i), one('E', 'Eni', /^eni\b/i, like('E')), one('RACE', 'Ferrari', /ferrari/i, like('RACE')), one('STLA', 'Stellantis', /stellantis/i, like('STLA'))];
/** Prima corrispondenza nell'elenco: le voci piu' specifiche hanno espressioni che escludono le altre. */
export const assetFor = (name: string) => CATALOG.find((a) => a.match.test(name)) ?? null;
/** Settore, Paese della sede e valuta di quotazione principale: fatti pubblici, solo per le azioni dell'elenco. */
export interface Facts { s: string; c: string; y: string }
const U = 'Stati Uniti', T = 'Tecnologia', H = 'Salute', D = 'Industria', C = 'Comunicazioni'; const us1 = (s: string): Facts => ({ s, c: U, y: 'USD' }); const eu1 = (s: string, c: string): Facts => ({ s, c, y: 'EUR' });
const FACTS: Record<string, Facts> = { ABT: us1(H), SNY: eu1(H, 'Francia'), QBTS: us1(T), IONQ: us1(T), RGTI: us1(T), IBM: us1(T), AAPL: us1(T), MSFT: us1(T), NVDA: us1(T), GOOGL: us1(C), AMZN: us1('Consumi ciclici'), META: us1(C), TSM: { s: T, c: 'Taiwan', y: 'TWD' }, ASML: eu1(T, 'Paesi Bassi'), JNJ: us1(H), PFE: us1(H), MRK: us1(H), NVO: { s: H, c: 'Danimarca', y: 'DKK' }, LLY: us1(H), LMT: us1(D), RTX: us1(D), JPM: us1('Finanza'), V: us1('Finanza'), KO: us1('Consumi di base'), PG: us1('Consumi di base'), XOM: us1('Energia'), E: eu1('Energia', 'Italia'), RACE: eu1('Consumi ciclici', 'Italia'), STLA: eu1('Consumi ciclici', 'Paesi Bassi') };
/** Null per ETF e titoli fuori elenco: nessuna classificazione inventata. */
export const factsFor = (name: string): Facts | null => { const a = assetFor(name); return a && a.news ? FACTS[a.id] ?? null : null; };
