import { existsSync, readFileSync, writeFileSync } from "node:fs";
// scripts/pagine.ts
const plain = (s) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, " ").replace(/&lt;[^&]*&gt;/g, " ").replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&quot;/g, "\"").replace(/&apos;/g, "'").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const M$1 = [
	"jan",
	"feb",
	"mar",
	"apr",
	"may",
	"jun",
	"jul",
	"aug",
	"sep",
	"oct",
	"nov",
	"dec"
];
/** "December 8, 2026" o "Dec 11, 2026, 08:00 ET" senza dipendere dal fuso del computer. */
function day(s) {
	const m = /([A-Za-z]{3})[a-z]*\.? (\d{1,2}), (\d{4})/.exec(s);
	const k = m ? M$1.indexOf(m[1].toLowerCase()) : -1;
	return m && k >= 0 ? `${m[3]}-${String(k + 1).padStart(2, "0")}-${m[2].padStart(2, "0")}` : null;
}
/** Divide la pagina a ogni collegamento cercato: ogni pezzo arriva fino al successivo, cosi' titolo e data non si mescolano. */
const parts = (h, link) => {
	const at = [...h.matchAll(link)];
	return at.map((m, i) => ({
		u: m[1],
		x: h.slice(m.index, Math.min(at[i + 1]?.index ?? h.length, m.index + 6e3))
	}));
};
const once = (l) => [...new Map(l.map((v) => [v.u, v])).values()];
const PAGES = {
	dwave: (h) => once(parts(h, /href="(?:https:\/\/www\.dwavequantum\.com)?(\/news\/[a-z0-9-]+)"/g).flatMap(({ u, x }) => {
		const t = plain(/<h[2-4][^>]*>([\s\S]*?)<\/h[2-4]>/.exec(x)?.[1] ?? ""), d = day(x);
		return t && d ? [{
			t,
			u: "https://www.dwavequantum.com" + u,
			d,
			body: ""
		}] : [];
	})),
	sanofi: (h) => once([...h.matchAll(/title="([^"]+)"[^>]*?href="(\/en\/media-room\/press-releases\/\d{4}\/(\d{4}-\d{2}-\d{2})[^"]*)"/g)].map((m) => ({
		t: plain(m[1]).replace(/^Press Release:\s*/i, ""),
		u: "https://www.sanofi.com" + m[2],
		d: m[3],
		body: ""
	}))),
	prn: (h) => once(parts(h, /href="(\/news-releases\/[a-z0-9-]+-\d{9}\.html)"/g).flatMap(({ u, x }) => {
		const m = /<small[^>]*>([^<]*\d{4}[^<]*)<\/small>\s*([^<]{8,})</.exec(x);
		const d = m && day(m[1]);
		return m && d ? [{
			t: plain(m[2]),
			u: "https://www.prnewswire.com" + u,
			d,
			body: ""
		}] : [];
	}))
};
// src/core/catalog.ts
const eu = (s) => ({
	s,
	cur: "EUR",
	same: true
}), us = (s) => ({
	s,
	cur: "USD",
	same: true
}), like = (s) => ({
	s,
	cur: "USD",
	same: false
}), likeEu = (s) => ({
	s,
	cur: "EUR",
	same: false
});
const G = "Azioni globali", A = "Azioni di area o settore", E = "Mercati emergenti", S = "Azioni singole", B = "Obbligazioni", M = "Materie prime";
const etf = (id, name, cls, match, ...syms) => ({
	id,
	name,
	cls,
	match,
	syms
});
const one = (t, name, match, ...syms) => ({
	id: t,
	name,
	cls: S,
	match,
	syms: syms.length ? syms : [us(t)],
	news: t
});
const CATALOG = [
	etf("mondo-em", "Mondo, FTSE All-World", G, /ftse all-?world/i, eu("VWCE.DEX"), like("VT")),
	etf("mondo", "Mondo sviluppato, MSCI World", G, /msci world(?!.*(small|info|health|energy))/i, eu("EUNL.DEX"), like("URTH")),
	etf("emergenti", "Mercati emergenti, MSCI EM", E, /msci em(erging)?\b/i, eu("IQQE.DEX"), like("EEM")),
	etf("usa", "Stati Uniti, S&P 500", A, /s&p ?500(?!.*(tech|health|energy))/i, eu("SXR8.DEX"), like("IVV")),
	etf("nasdaq", "Nasdaq 100", A, /nasdaq/i, eu("SXRV.DEX"), like("QQQ")),
	etf("europa", "Europa, STOXX 600", A, /stoxx europe 600(?!.*(health|bank|tech|oil))/i, eu("EXSA.DEX"), like("VGK")),
	etf("difesa", "Difesa", A, /defen[cs]e/i, eu("DFEN.DEX"), like("ITA")),
	etf("quantum", "Calcolo quantistico", A, /quantum computing ucits/i, like("QTUM")),
	etf("salute-eu", "Salute Europa", A, /europe 600 health/i, likeEu("EXV4.DEX"), like("IXJ")),
	etf("digitale", "Digitalizzazione e tecnologia", A, /digitali[sz]ation/i, like("QQQ")),
	etf("piccole", "Piccole aziende USA", A, /russell 2000|small cap/i, like("IWM")),
	etf("immobili", "Immobiliare quotato", A, /real estate|property/i, like("VNQ")),
	etf("oro", "Oro", M, /\bgold\b/i, eu("4GLD.DEX"), like("GLD")),
	etf("gov-eur", "Titoli di Stato euro", B, /euro? gov/i, eu("EUNH.DEX"), like("BWX")),
	etf("gov-usa", "Titoli di Stato USA 7-10 anni", B, /treasury.*7-10/i, like("IEF")),
	etf("gov-breve", "Titoli di Stato USA a breve", B, /treasury.*(0-1|1-3)/i, like("SHY")),
	one("ABT", "Abbott", /abbott/i),
	one("SNY", "Sanofi", /sanofi/i, eu("SAN.PAR"), like("SNY")),
	one("QBTS", "D-Wave Quantum", /d-?wave/i),
	one("IONQ", "IonQ", /ionq/i),
	one("RGTI", "Rigetti", /rigetti/i),
	one("IBM", "IBM", /^ibm|business mach/i),
	one("AAPL", "Apple", /^apple/i),
	one("MSFT", "Microsoft", /microsoft/i),
	one("NVDA", "Nvidia", /nvidia/i),
	one("GOOGL", "Alphabet", /alphabet/i),
	one("AMZN", "Amazon", /amazon/i),
	one("META", "Meta", /meta platf/i),
	one("TSM", "TSMC", /taiwan semi|tsmc/i),
	one("ASML", "ASML", /asml/i),
	one("JNJ", "Johnson & Johnson", /johnson/i),
	one("PFE", "Pfizer", /pfizer/i),
	one("MRK", "Merck USA", /merck/i),
	one("NVO", "Novo Nordisk", /novo nord/i),
	one("LLY", "Eli Lilly", /lilly/i),
	one("LMT", "Lockheed Martin", /lockheed/i),
	one("RTX", "RTX", /raytheon|^rtx/i),
	one("JPM", "JPMorgan", /jpmorgan chase|^jpm/i),
	one("V", "Visa", /^visa/i),
	one("KO", "Coca-Cola", /coca/i),
	one("PG", "Procter & Gamble", /procter/i),
	one("XOM", "Exxon Mobil", /exxon/i),
	one("E", "Eni", /^eni\b/i, like("E")),
	one("RACE", "Ferrari", /ferrari/i, like("RACE")),
	one("STLA", "Stellantis", /stellantis/i, like("STLA"))
];
// src/core/feed.ts
/** Nomi cercati nei titoli. Prudenti: "Visa" da sola indicherebbe anche i visti d'ingresso. */
const WORDS = {
	ABT: /\bAbbott\b(?! Elementary)/,
	SNY: /\bSanofi\b/,
	QBTS: /\bD-Wave\b|\bQBTS\b/,
	IONQ: /\bIonQ\b/,
	RGTI: /\bRigetti\b|\bRGTI\b/,
	IBM: /\bIBM\b/,
	AAPL: /\bApple (Inc|reports|announces|introduces|unveils)\b|\bAAPL\b/,
	MSFT: /\bMicrosoft\b/,
	NVDA: /\bNVIDIA\b|\bNvidia\b/,
	GOOGL: /\bAlphabet\b|\bGoogle\b/,
	AMZN: /\bAmazon(\.com| Web| announces|\b(?= to\b))/,
	META: /\bMeta Platforms\b/,
	TSM: /\bTSMC\b/,
	ASML: /\bASML\b/,
	JNJ: /\bJohnson & Johnson\b/,
	PFE: /\bPfizer\b/,
	MRK: /\bMerck\b(?!,? KGaA)/,
	NVO: /\bNovo Nordisk\b/,
	LLY: /\bEli Lilly\b|\bLilly('s|’s)?\b/,
	LMT: /\bLockheed Martin\b/,
	RTX: /\bRTX\b|\bRaytheon\b|\bPratt & Whitney\b/,
	JPM: /\bJPMorgan\b/,
	V: /\bVisa Inc\b/,
	KO: /\bCoca-Cola\b/,
	PG: /\bProcter & Gamble\b|\bP&G\b/,
	XOM: /\bExxon ?Mobil\b/i,
	E: /\bEni\b/,
	RACE: /\bFerrari\b/,
	STLA: /\bStellantis\b/
};
const mentions = (t) => CATALOG.filter((a) => WORDS[a.id]?.test(t)).map((a) => a.id);
// scripts/fonti.ts
const UA = "AnalisiMov/1.0 (+https://github.com/NickMae/AnalisiMov)";
const KEEP = 60, MAX = 40;
const out = process.argv[2] ?? "radar.json";
const now = /* @__PURE__ */ new Date();
const co = (own, name, url) => ({
	id: "az-" + own,
	name: `${name}, sito ufficiale`,
	kind: "azienda",
	url,
	own
});
const au = (id, name, url) => ({
	id,
	name,
	kind: "autorita",
	url
});
const pr = ["news-releases-list.rss", ...[
	"automotive-transportation",
	"business-technology",
	"consumer-products-retail",
	"consumer-technology",
	"energy",
	"financial-services",
	"general-business",
	"health",
	"heavy-industry-manufacturing",
	"policy-public-interest",
	"telecommunications"
].map((k) => `${k}-latest-news/${k}-latest-news-list.rss`)];
const LIST = [
	{
		...co("ABT", "Abbott", "https://www.prnewswire.com/news/abbott/"),
		name: "Abbott, comunicati ufficiali su PR Newswire",
		page: "prn"
	},
	{
		...co("SNY", "Sanofi", "https://www.sanofi.com/en/media-room/press-releases"),
		page: "sanofi"
	},
	{
		...co("QBTS", "D-Wave", "https://www.dwavequantum.com/company/newsroom/"),
		page: "dwave"
	},
	{
		...co("LLY", "Eli Lilly", "https://www.prnewswire.com/news/eli-lilly-and-company/"),
		name: "Eli Lilly, comunicati ufficiali su PR Newswire",
		page: "prn"
	},
	co("IONQ", "IonQ", "https://investors.ionq.com/rss/pressrelease.aspx"),
	co("IBM", "IBM", "https://newsroom.ibm.com/announcements?pagetemplate=rss"),
	co("AAPL", "Apple", "https://www.apple.com/newsroom/rss-feed.rss"),
	co("MSFT", "Microsoft", "https://news.microsoft.com/source/feed/"),
	co("NVDA", "Nvidia", "https://nvidianews.nvidia.com/releases.xml"),
	co("GOOGL", "Google", "https://blog.google/rss/"),
	co("META", "Meta", "https://investor.atmeta.com/rss/pressrelease.aspx"),
	co("JNJ", "Johnson & Johnson", "https://www.investor.jnj.com/rss/pressrelease.aspx"),
	co("PFE", "Pfizer", "https://investors.pfizer.com/rss/pressrelease.aspx"),
	co("LMT", "Lockheed Martin", "https://news.lockheedmartin.com/news-releases?pagetemplate=rss"),
	co("V", "Visa", "https://investor.visa.com/rss/pressrelease.aspx"),
	co("KO", "Coca-Cola", "https://investors.coca-colacompany.com/news-events/press-releases/rss"),
	au("ema", "EMA, Agenzia europea dei medicinali", "https://www.ema.europa.eu/en/news.xml"),
	au("esma", "ESMA, autorità europea dei mercati", "https://www.esma.europa.eu/rss.xml"),
	au("bce", "Banca centrale europea", "https://www.ecb.europa.eu/rss/press.html"),
	au("ue", "Commissione europea", "https://ec.europa.eu/commission/presscorner/api/rss?language=en"),
	au("fda", "FDA, autorità USA dei medicinali", "https://www.fda.gov/about-fda/contact-fda/stay-informed/rss-feeds/press-releases/rss.xml"),
	au("sec", "SEC, comunicati", "https://www.sec.gov/news/pressreleases.rss"),
	au("difesa", "Dipartimento della Difesa USA, contratti", "https://www.defense.gov/DesktopModules/ArticleCS/RSS.ashx?ContentType=400&Site=945&max=10")
];
const DENIED = [
	[
		"no-sec",
		"SEC, documenti delle società (8-K)",
		"autorita"
	],
	[
		"no-gnw",
		"GlobeNewswire",
		"comunicati"
	],
	[
		"no-rgti",
		"Rigetti, sito per gli investitori",
		"azienda"
	]
].map(([id, name, kind]) => ({
	id,
	name,
	kind,
	state: "negato",
	code: 403,
	n: 0
}));
const tag = (x, n) => {
	const m = new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, "i").exec(x);
	return m ? plain(m[1]) : "";
};
function read(xml) {
	return (xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi) ?? []).flatMap((x) => {
		const u = tag(x, "link") || (/<link[^>]*rel="alternate"[^>]*href="([^"]+)"/i.exec(x) ?? /<link[^>]*href="([^"]+)"/i.exec(x))?.[1] || "";
		const stamp = /<(?:pubDate|published|updated)[^>]*>[\s\S]{0,200}?datetime=(?:"|&quot;)([^"&]+)/i.exec(x)?.[1];
		const when = Date.parse(stamp || tag(x, "pubDate") || tag(x, "published") || tag(x, "updated") || tag(x, "dc:date"));
		const t = tag(x, "title");
		return t && u && Number.isFinite(when) ? [{
			t,
			u: u.replace(/^http:/, "https:").replace(/&amp;/g, "&"),
			d: new Date(when).toISOString().slice(0, 10),
			body: tag(x, "description") || tag(x, "summary")
		}] : [];
	});
}
async function get(url) {
	try {
		const r = await fetch(url, {
			headers: {
				"user-agent": UA,
				accept: "application/rss+xml, application/atom+xml, application/xml, text/csv, */*"
			},
			signal: AbortSignal.timeout(2e4)
		});
		return {
			code: r.status,
			text: r.ok ? await r.text() : ""
		};
	} catch {
		return {
			code: 0,
			text: ""
		};
	}
}
const state = (code, n) => code === 401 || code === 403 || code === 429 ? "negato" : code !== 200 ? "errore" : n ? "ok" : "vuota";
async function main() {
	let old = null;
	try {
		if (existsSync(out)) old = JSON.parse(readFileSync(out, "utf8"));
	} catch {}
	const items = [];
	const sources = [];
	for (const s of LIST) {
		const r = await get(s.url);
		const l = (s.page ? PAGES[s.page](r.text) : read(r.text)).slice(0, MAX);
		for (const x of l) items.push({
			t: x.t.slice(0, 240),
			u: x.u,
			s: s.id,
			d: x.d,
			a: s.own ? [s.own] : mentions(`${x.t} ${x.body}`)
		});
		sources.push({
			id: s.id,
			name: s.name,
			kind: s.kind,
			state: state(r.code, l.length),
			code: r.code,
			n: l.length
		});
	}
	let n = 0, code = 0;
	for (const p of pr) {
		const r = await get("https://www.prnewswire.com/rss/" + p);
		code = r.code === 200 ? 200 : code || r.code;
		for (const x of read(r.text)) {
			n++;
			const a = mentions(x.t);
			if (a.length) items.push({
				t: x.t.slice(0, 240),
				u: x.u,
				s: "prn",
				d: x.d,
				a
			});
		}
		await new Promise((z) => setTimeout(z, 700));
	}
	sources.push({
		id: "prn",
		name: "PR Newswire, comunicati delle società",
		kind: "comunicati",
		state: state(code, n),
		code,
		n
	});
	const fx = await get("https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A?startPeriod=2012-01-01&format=csvdata");
	const rows = fx.text.split(/\r?\n/);
	const h = (rows[0] ?? "").split(",");
	const di = h.indexOf("TIME_PERIOD"), vi = h.indexOf("OBS_VALUE");
	const recent = `${now.getUTCFullYear() - 3}-01-01`;
	const usd = di < 0 || vi < 0 ? [] : rows.slice(1).map((r) => r.split(",")).filter((r) => /^\d{4}-\d\d-\d\d$/.test(r[di]) && Number(r[vi]) > 0).map((r) => [r[di], Number(r[vi])]).filter(([d], i, a) => d >= recent || !a[i + 1] || new Date(d).getUTCDay() === 5);
	sources.push({
		id: "cambi",
		name: "BCE, cambio euro dollaro",
		kind: "autorita",
		state: state(fx.code, usd.length),
		code: fx.code,
		n: usd.length
	});
	sources.push(...DENIED);
	if (!sources.some((s) => s.state === "ok")) throw new Error("Nessuna fonte leggibile: tengo il file precedente");
	const ids = new Set(sources.map((s) => s.id));
	const min = (/* @__PURE__ */ new Date(now.getTime() - KEEP * 864e5)).toISOString().slice(0, 10), max = now.toISOString().slice(0, 10);
	const all = /* @__PURE__ */ new Map();
	for (const x of [...items, ...old?.items ?? []]) if (!all.has(x.u) && x.d >= min && x.d <= max && ids.has(x.s) && /^https:\/\//.test(x.u)) all.set(x.u, x);
	const f = {
		v: 1,
		at: now.toISOString(),
		sources,
		items: [...all.values()].sort((a, b) => b.d.localeCompare(a.d)).slice(0, 2500),
		usd: usd.length ? usd : old?.usd ?? []
	};
	writeFileSync(out, JSON.stringify(f));
	console.log(`${f.items.length} notizie, ${f.usd.length} cambi`);
	for (const s of sources) console.log(`${s.state.padEnd(7)} ${s.code} ${String(s.n).padStart(4)}  ${s.name}`);
}
if (process.argv[1]?.includes("fonti")) await main();
export { read };
