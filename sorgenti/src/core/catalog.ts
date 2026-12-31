/**
 * Elenco uguale per chiunque usi l'app. Si scaricano sempre tutti, in ordine di anzianita' del dato: il fornitore dei prezzi riceve le stesse
 * richieste da chiunque. Il confronto con i titoli dell'utente avviene solo nel telefono. E' largo e senza preferenze apposta: un elenco corto
 * farebbe intuire gli interessi di chi lo ha scritto.
 */
export interface Sym { s: string; cur: 'EUR' | 'USD'; same: boolean }
export interface Asset { id: string; name: string; cls: string; match: RegExp; syms: Sym[]; news?: string }
const eu = (s: string): Sym => ({ s, cur: 'EUR', same: true }), us = (s: string): Sym => ({ s, cur: 'USD', same: true }), like = (s: string): Sym => ({ s, cur: 'USD', same: false }), likeEu = (s: string): Sym => ({ s, cur: 'EUR', same: false });
const G = 'Azioni globali', A = 'Azioni di area o settore', E = 'Mercati emergenti', S = 'Azioni singole', B = 'Obbligazioni', M = 'Materie prime';
const etf = (id: string, name: string, cls: string, match: RegExp, ...syms: Sym[]): Asset => ({ id, name, cls, match, syms });
const one = (t: string, name: string, match: RegExp, ...syms: Sym[]): Asset => ({ id: t, name, cls: S, match, syms: syms.length ? syms : [us(t)], news: t });
/** Fondi ampi, uguali per chiunque. */
const BROAD: Asset[] = [
  etf('mondo-em', 'Mondo, FTSE All-World', G, /ftse all-?world/i, eu('VWCE.DEX'), like('VT')), etf('mondo', 'Mondo sviluppato, MSCI World', G, /msci world(?!.*(small|info|health|energy|min|staples|utilities))/i, eu('EUNL.DEX'), like('URTH')),
  etf('piccole-mondo', 'Piccole aziende del mondo', A, /world small cap/i, eu('IUSN.DEX'), like('VSS')), etf('stabile', 'Azioni mondiali a bassa oscillazione', G, /min(imum)? vol/i, eu('IQQ0.DEX'), like('ACWV')),
  etf('obblig-mondo', 'Obbligazioni globali coperte in euro', B, /global agg/i, eu('EUNA.DEX'), like('BNDX')), etf('inflazione', 'Titoli di Stato euro legati all’inflazione', B, /inflation/i, eu('IBCI.DEX')), etf('monetario', 'Mercato monetario in euro', 'Liquidità', /overnight|money market/i, eu('XEON.DEX')),
  etf('emergenti', 'Mercati emergenti, MSCI EM', E, /msci em(erging)?\b/i, eu('IQQE.DEX'), like('EEM')), etf('usa', 'Stati Uniti, S&P 500', A, /s&p ?500(?!.*(tech|health|energy))/i, eu('SXR8.DEX'), like('IVV'))];
/** Un fondo per ogni tema diffuso, in ordine alfabetico. */
const THEMES: Asset[] = [
  etf('consumi', 'Consumi di base nel mondo', A, /consumer staples/i, like('XLP')), etf('servizi', 'Servizi pubblici nel mondo', A, /world utilities/i, like('XLU')), etf('salute', 'Salute nel mondo', A, /world health/i, like('XLV')),
  etf('acqua', 'Acqua', A, /\bwater\b/i, like('PHO')), etf('chip', 'Semiconduttori', A, /semicond/i, like('SOXX')), etf('ciber', 'Sicurezza informatica', A, /cyber/i, like('CIBR')), etf('dividendi', 'Azioni ad alto dividendo', A, /high dividend/i, like('VYM')), etf('pulita', 'Energia pulita', A, /clean energy/i, like('ICLN')), etf('robot', 'Robotica', A, /robot/i, like('BOTZ')),
  etf('nasdaq', 'Nasdaq 100', A, /nasdaq/i, eu('SXRV.DEX'), like('QQQ')), etf('europa', 'Europa, STOXX 600', A, /(stoxx europe 600|msci europe)(?!.*(health|bank|tech|oil|small|energy))/i, eu('EXSA.DEX'), like('VGK')),
  etf('difesa', 'Difesa', A, /defen[cs]e/i, eu('DFEN.DEX'), like('ITA')), etf('quantum', 'Calcolo quantistico', A, /quantum computing ucits/i, like('QTUM')), etf('salute-eu', 'Salute Europa', A, /europe 600 health/i, likeEu('EXV4.DEX'), like('IXJ')),
  etf('digitale', 'Digitalizzazione e tecnologia', A, /digitali[sz]ation/i, like('QQQ')), etf('piccole', 'Piccole aziende USA', A, /russell 2000|small cap/i, like('IWM')), etf('immobili', 'Immobiliare quotato', A, /real estate|property/i, like('VNQ')),
  etf('oro', 'Oro', M, /\bgold\b/i, eu('4GLD.DEX'), like('GLD')), etf('gov-eur', 'Titoli di Stato euro', B, /euro? gov/i, eu('EUNH.DEX'), like('BWX')), etf('gov-usa', 'Titoli di Stato USA 7-10 anni', B, /treasury.*7-10/i, like('IEF')), etf('gov-breve', 'Titoli di Stato USA a breve', B, /treasury.*(0-1|1-3)/i, like('SHY'))];
/** Grandi aziende di ogni settore piu' gruppi di aziende piccole per tema (spazio, nucleare, quantistico, genetica, auto elettriche). Nessuna e' trattata in modo speciale. */
const STOCKS: Asset[] = [
  one('ABT', 'Abbott', /abbott/i), one('SNY', 'Sanofi', /sanofi/i, eu('SAN.PAR'), like('SNY')), one('QBTS', 'D-Wave Quantum', /d-?wave/i), one('IONQ', 'IonQ', /ionq/i), one('RGTI', 'Rigetti', /rigetti/i), one('IBM', 'IBM', /^ibm|business mach/i),
  one('AAPL', 'Apple', /^apple/i), one('MSFT', 'Microsoft', /microsoft/i), one('NVDA', 'Nvidia', /nvidia/i), one('GOOGL', 'Alphabet', /alphabet/i), one('AMZN', 'Amazon', /amazon/i), one('META', 'Meta', /meta platf/i), one('TSM', 'TSMC', /taiwan semi|tsmc/i), one('ASML', 'ASML', /asml/i),
  one('JNJ', 'Johnson & Johnson', /johnson/i), one('PFE', 'Pfizer', /pfizer/i), one('MRK', 'Merck USA', /merck/i), one('NVO', 'Novo Nordisk', /novo nord/i), one('LLY', 'Eli Lilly', /lilly/i), one('LMT', 'Lockheed Martin', /lockheed/i), one('RTX', 'RTX', /raytheon|^rtx/i),
  one('JPM', 'JPMorgan', /jpmorgan chase|^jpm/i), one('V', 'Visa', /^visa/i), one('KO', 'Coca-Cola', /coca/i), one('PG', 'Procter & Gamble', /procter/i), one('XOM', 'Exxon Mobil', /exxon/i), one('E', 'Eni', /^eni\b/i, like('E')), one('RACE', 'Ferrari', /ferrari/i, like('RACE')), one('STLA', 'Stellantis', /stellantis/i, like('STLA')),
  one('AVGO', 'Broadcom', /broadcom/i), one('ORCL', 'Oracle', /^oracle/i), one('CRM', 'Salesforce', /salesforce/i), one('AMD', 'AMD', /^amd|advanced micro/i),
  one('ADBE', 'Adobe', /^adobe/i), one('QCOM', 'Qualcomm', /qualcomm/i), one('INTC', 'Intel', /^intel\b/i), one('SAP', 'SAP', /^sap\b/i),
  one('CSCO', 'Cisco', /^cisco/i), one('PLTR', 'Palantir', /palantir/i), one('SOUN', 'SoundHound AI', /soundhound/i), one('QUBT', 'Quantum Computing Inc.', /quantum computing inc/i),
  one('NFLX', 'Netflix', /^netflix/i), one('DIS', 'Walt Disney', /walt disney/i), one('T', 'AT&T', /^at&t/i), one('VZ', 'Verizon', /verizon/i),
  one('BAC', 'Bank of America', /bank of america/i), one('MA', 'Mastercard', /mastercard/i), one('GS', 'Goldman Sachs', /goldman sachs/i), one('BLK', 'BlackRock', /^blackrock/i),
  one('HSBC', 'HSBC', /^hsbc/i), one('COIN', 'Coinbase', /coinbase/i), one('UNH', 'UnitedHealth', /unitedhealth/i), one('ABBV', 'AbbVie', /abbvie/i),
  one('AMGN', 'Amgen', /amgen/i), one('AZN', 'AstraZeneca', /astrazeneca/i), one('NVS', 'Novartis', /novartis/i), one('GSK', 'GSK', /^gsk/i),
  one('CRSP', 'CRISPR Therapeutics', /crispr/i), one('BEAM', 'Beam Therapeutics', /beam thera/i), one('TSLA', 'Tesla', /^tesla/i), one('HD', 'Home Depot', /home depot/i),
  one('MCD', 'McDonald’s', /mcdonald/i), one('NKE', 'Nike', /^nike/i), one('TM', 'Toyota', /^toyota/i), one('RIVN', 'Rivian', /rivian/i),
  one('NIO', 'NIO', /^nio\b/i), one('WMT', 'Walmart', /walmart/i), one('COST', 'Costco', /costco/i), one('PEP', 'PepsiCo', /pepsico/i),
  one('UL', 'Unilever', /unilever/i), one('CVX', 'Chevron', /chevron/i), one('SHEL', 'Shell', /^shell/i), one('TTE', 'TotalEnergies', /totalenergies/i),
  one('CCJ', 'Cameco', /cameco/i), one('OKLO', 'Oklo', /^oklo/i), one('SMR', 'NuScale Power', /nuscale/i), one('NEE', 'NextEra Energy', /nextera/i),
  one('GE', 'GE Aerospace', /^ge aerospace|general electric/i), one('CAT', 'Caterpillar', /caterpillar/i), one('BA', 'Boeing', /^boeing/i), one('HON', 'Honeywell', /honeywell/i),
  one('RKLB', 'Rocket Lab', /rocket lab/i), one('ASTS', 'AST SpaceMobile', /ast spacemobile/i), one('PLUG', 'Plug Power', /plug power/i), one('BE', 'Bloom Energy', /bloom energy/i),
  one('ENPH', 'Enphase Energy', /enphase/i), one('LIN', 'Linde', /^linde/i), one('RIO', 'Rio Tinto', /rio tinto/i)];
const az = (l: Asset[]) => [...l].sort((a, b) => (a.id < b.id ? -1 : 1));
export const CATALOG: Asset[] = [...BROAD, ...az(THEMES), ...az(STOCKS)];
/** Prima corrispondenza nell'elenco: le voci piu' specifiche hanno espressioni che escludono le altre. */
export const assetFor = (name: string) => CATALOG.find((a) => a.match.test(name)) ?? null;
/** Settore, Paese della sede e valuta di quotazione principale: fatti pubblici, solo per le azioni dell'elenco. */
export interface Facts { s: string; c: string; y: string }
const F = 'Finanza', K = 'Consumi ciclici', S1 = 'Consumi di base', N = 'Energia', P = 'Servizi pubblici', M1 = 'Materiali'; const U = 'Stati Uniti', T = 'Tecnologia', H = 'Salute', D = 'Industria', C = 'Comunicazioni'; const us1 = (s: string): Facts => ({ s, c: U, y: 'USD' }); const eu1 = (s: string, c: string): Facts => ({ s, c, y: 'EUR' });
const FACTS: Record<string, Facts> = { ABT: us1(H), SNY: eu1(H, 'Francia'), QBTS: us1(T), IONQ: us1(T), RGTI: us1(T), IBM: us1(T), AAPL: us1(T), MSFT: us1(T), NVDA: us1(T), GOOGL: us1(C), AMZN: us1('Consumi ciclici'), META: us1(C), TSM: { s: T, c: 'Taiwan', y: 'TWD' }, ASML: eu1(T, 'Paesi Bassi'), JNJ: us1(H), PFE: us1(H), MRK: us1(H), NVO: { s: H, c: 'Danimarca', y: 'DKK' }, LLY: us1(H), LMT: us1(D), RTX: us1(D), JPM: us1('Finanza'), V: us1('Finanza'), KO: us1('Consumi di base'), PG: us1('Consumi di base'), XOM: us1('Energia'), E: eu1('Energia', 'Italia'), RACE: eu1('Consumi ciclici', 'Italia'), STLA: eu1('Consumi ciclici', 'Paesi Bassi'),
  AVGO: { s: T, c: U, y: 'USD' }, ORCL: { s: T, c: U, y: 'USD' }, CRM: { s: T, c: U, y: 'USD' }, AMD: { s: T, c: U, y: 'USD' }, ADBE: { s: T, c: U, y: 'USD' }, QCOM: { s: T, c: U, y: 'USD' }, INTC: { s: T, c: U, y: 'USD' }, SAP: { s: T, c: 'Germania', y: 'EUR' }, CSCO: { s: T, c: U, y: 'USD' }, PLTR: { s: T, c: U, y: 'USD' }, SOUN: { s: T, c: U, y: 'USD' }, QUBT: { s: T, c: U, y: 'USD' }, NFLX: { s: C, c: U, y: 'USD' }, DIS: { s: C, c: U, y: 'USD' }, T: { s: C, c: U, y: 'USD' }, VZ: { s: C, c: U, y: 'USD' }, BAC: { s: F, c: U, y: 'USD' }, MA: { s: F, c: U, y: 'USD' }, GS: { s: F, c: U, y: 'USD' }, BLK: { s: F, c: U, y: 'USD' }, HSBC: { s: F, c: 'Regno Unito', y: 'GBP' }, COIN: { s: F, c: U, y: 'USD' }, UNH: { s: H, c: U, y: 'USD' }, ABBV: { s: H, c: U, y: 'USD' }, AMGN: { s: H, c: U, y: 'USD' }, AZN: { s: H, c: 'Regno Unito', y: 'GBP' }, NVS: { s: H, c: 'Svizzera', y: 'CHF' }, GSK: { s: H, c: 'Regno Unito', y: 'GBP' }, CRSP: { s: H, c: 'Svizzera', y: 'USD' }, BEAM: { s: H, c: U, y: 'USD' }, TSLA: { s: K, c: U, y: 'USD' }, HD: { s: K, c: U, y: 'USD' }, MCD: { s: K, c: U, y: 'USD' }, NKE: { s: K, c: U, y: 'USD' }, TM: { s: K, c: 'Giappone', y: 'JPY' }, RIVN: { s: K, c: U, y: 'USD' }, NIO: { s: K, c: 'Cina', y: 'HKD' }, WMT: { s: S1, c: U, y: 'USD' }, COST: { s: S1, c: U, y: 'USD' }, PEP: { s: S1, c: U, y: 'USD' }, UL: { s: S1, c: 'Regno Unito', y: 'GBP' }, CVX: { s: N, c: U, y: 'USD' }, SHEL: { s: N, c: 'Regno Unito', y: 'GBP' }, TTE: { s: N, c: 'Francia', y: 'EUR' }, CCJ: { s: N, c: 'Canada', y: 'CAD' }, OKLO: { s: P, c: U, y: 'USD' }, SMR: { s: D, c: U, y: 'USD' }, NEE: { s: P, c: U, y: 'USD' }, GE: { s: D, c: U, y: 'USD' }, CAT: { s: D, c: U, y: 'USD' }, BA: { s: D, c: U, y: 'USD' }, HON: { s: D, c: U, y: 'USD' }, RKLB: { s: D, c: U, y: 'USD' }, ASTS: { s: C, c: U, y: 'USD' }, PLUG: { s: D, c: U, y: 'USD' }, BE: { s: D, c: U, y: 'USD' }, ENPH: { s: T, c: U, y: 'USD' }, LIN: { s: M1, c: U, y: 'USD' }, RIO: { s: M1, c: 'Regno Unito', y: 'GBP' } };
/** Null per ETF e titoli fuori elenco: nessuna classificazione inventata. */
export const factsFor = (name: string): Facts | null => { const a = assetFor(name); return a && a.news ? FACTS[a.id] ?? null : null; };
