/**
 * Fetches a dated snapshot of public Indian market data into data/snapshot/.
 * Sources: Yahoo Finance (prices, profile), NSE corporate announcements (filings),
 * Google News RSS (news headlines). Run locally: `npm run ingest`.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import YahooFinance from "yahoo-finance2";
import type { Doc } from "../src/lib/core/types";
import { INDEX, MACRO_QUERIES, UNIVERSE } from "./universe";

const yf = new YahooFinance({ suppressNotices: ["yahooSurvey"] });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const OUT = "data/snapshot";
const UA = { "user-agent": "Mozilla/5.0 (X11; Linux x86_64)", accept: "application/json,text/xml,*/*" };

const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[|\]\]>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const iso = (d: string | number | Date) => new Date(d).toISOString().slice(0, 10);
/** Daily closes, skipping days without a close. */
const toCloses = (quotes: { date: Date; close?: number | null }[]) =>
  quotes.filter((q): q is { date: Date; close: number } => q.close != null).map((q) => ({ date: iso(q.date), close: q.close }));
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

async function googleNews(query: string, company: string | undefined, prefix: string, days = 30, max = 15): Promise<Doc[]> {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(`${query} when:${days}d`)}&hl=en-IN&gl=IN&ceid=IN:en`;
  const res = await fetch(url, { headers: UA });
  if (!res.ok) return [];
  const xml = await res.text();
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, max);
  return items.map((m, i) => {
    const get = (tag: string) => decode(m[1].match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`))?.[1] ?? "");
    const source = get("source") || "Google News";
    const title = get("title").replace(new RegExp(`\\s+-\\s+${source.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`), "");
    return {
      id: `${prefix}-N${i + 1}`,
      type: "news" as const,
      company,
      source,
      date: iso(get("pubDate") || Date.now()),
      title,
      text: title,
      url: get("link"),
    };
  });
}

/** The fields we use from Yahoo's financialData and earnings modules (read without schema validation). */
interface FinancialSummary {
  financialData?: Record<string, unknown>;
  earnings?: {
    financialsChart?: { quarterly?: { date: string; fiscalQuarter?: string; revenue: number; earnings: number }[] };
    earningsChart?: { quarterly?: { date: string; actual?: number | null; estimate?: number | null; surprisePct?: number | string }[] };
  };
}

/** The fields we use from NSE's corporate-announcements API. */
interface NseAnnouncement {
  an_dt?: string;
  desc?: string;
  attchmntText?: string;
  attchmntFile?: string;
}

async function nseAnnouncements(symbol: string, max = 20): Promise<Doc[]> {
  const url = `https://www.nseindia.com/api/corporate-announcements?index=equities&symbol=${encodeURIComponent(symbol)}`;
  try {
    const res = await fetch(url, { headers: UA });
    if (!res.ok) return [];
    const rows = (await res.json()) as NseAnnouncement[];
    return rows.slice(0, max).map((r, i) => ({
      id: `${symbol}-F${i + 1}`,
      type: "filing" as const,
      company: symbol,
      source: "NSE corporate announcement",
      date: iso(Date.parse(r.an_dt?.replace(/-/g, " ") ?? "") || Date.now()),
      title: r.desc ?? "Announcement",
      text: [r.desc, r.attchmntText].filter(Boolean).join("\n\n"),
      url: r.attchmntFile || `https://www.nseindia.com/get-quotes/equity?symbol=${symbol}`,
    }));
  } catch {
    return [];
  }
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const asOf = new Date().toISOString();
  const period1 = new Date(Date.now() - 400 * 864e5);
  const prices: Record<string, { date: string; close: number }[]> = {};
  const companies: Record<string, unknown>[] = [];
  const docs: Doc[] = [];

  const idx = await yf.chart(INDEX.symbol, { period1, interval: "1d" });
  prices[INDEX.symbol] = toCloses(idx.quotes);
  const idxCloses = prices[INDEX.symbol].map((p) => p.close);

  for (const c of UNIVERSE) {
    const t = `${c.symbol}.NS`;
    process.stdout.write(`${c.symbol}: `);
    try {
      const [chart, quote, summary] = await Promise.all([
        yf.chart(t, { period1, interval: "1d" }),
        yf.quote(t),
        yf.quoteSummary(t, { modules: ["assetProfile"] }).catch(() => null),
      ]);
      const series = toCloses(chart.quotes);
      prices[c.symbol] = series;
      const closes = series.map((p) => p.close);
      const ret = (arr: number[], n: number) => (arr.length > n ? arr[arr.length - 1] / arr[arr.length - 1 - n] - 1 : NaN);
      const sector = summary?.assetProfile?.sector ?? "Other";
      const info = {
        symbol: c.symbol,
        name: c.name,
        sector,
        industry: summary?.assetProfile?.industry ?? "",
        price: quote.regularMarketPrice,
        currency: quote.currency,
        marketCap: quote.marketCap,
        pe: quote.trailingPE ?? null,
        high52: quote.fiftyTwoWeekHigh,
        low52: quote.fiftyTwoWeekLow,
        ret1m: ret(closes, 21),
        ret3m: ret(closes, 63),
        ret12m: ret(closes, 250),
        idxRet1m: ret(idxCloses, 21),
        idxRet3m: ret(idxCloses, 63),
      };
      companies.push(info);

      // A generated, citable fact sheet built only from the price data above.
      const last = series[series.length - 1];
      docs.push({
        id: `${c.symbol}-P1`,
        type: "price",
        company: c.symbol,
        source: "Yahoo Finance (computed)",
        date: last.date,
        title: `${c.name} price and valuation snapshot`,
        url: `https://finance.yahoo.com/quote/${t}`,
        text: [
          `${c.name} (NSE: ${c.symbol}) closed at ₹${last.close.toFixed(2)} on ${last.date}.`,
          `1-month return ${pct(info.ret1m)} versus NIFTY 50 ${pct(info.idxRet1m)}.`,
          `3-month return ${pct(info.ret3m)} versus NIFTY 50 ${pct(info.idxRet3m)}.`,
          `12-month return ${pct(info.ret12m)}.`,
          `52-week range ₹${info.low52?.toFixed?.(2)} to ₹${info.high52?.toFixed?.(2)}.`,
          info.pe ? `Trailing P/E ${info.pe.toFixed(1)}.` : "",
          `Sector ${sector}${info.industry ? `, industry ${info.industry}` : ""}.`,
        ]
          .filter(Boolean)
          .join("\n\n"),
      });

      // Quarterly results and ratios as a citable "results" document (₹ crore = 1e7).
      try {
        const fin = (await yf.quoteSummary(t, { modules: ["financialData", "earnings"] }, { validateResult: false })) as FinancialSummary;
        const f: Record<string, unknown> = fin.financialData ?? {};
        const cr = (x: number) => `₹${Math.round(x / 1e7).toLocaleString("en-IN")} crore`;
        const lines: string[] = [];
        for (const q of fin.earnings?.financialsChart?.quarterly?.slice(-4) ?? []) {
          lines.push(
            `Quarter ${q.date} (fiscal ${q.fiscalQuarter}): revenue ${cr(q.revenue)}, net profit ${cr(q.earnings)}, net margin ${pct(q.earnings / q.revenue)}.`,
          );
        }
        for (const q of fin.earnings?.earningsChart?.quarterly?.slice(-4) ?? []) {
          if (q.actual != null && q.estimate != null)
            lines.push(
              `Quarter ${q.date}: EPS ₹${Number(q.actual).toFixed(2)} versus analyst estimate ₹${Number(q.estimate).toFixed(2)} (surprise ${q.surprisePct}%).`,
            );
        }
        const ratio = (label: string, v: unknown, asPct = true) => (typeof v === "number" ? `${label} ${asPct ? pct(v) : v.toFixed(1)}.` : "");
        lines.push(
          [
            ratio("Revenue growth (year on year)", f.revenueGrowth),
            ratio("Earnings growth (year on year)", f.earningsGrowth),
            ratio("Profit margin", f.profitMargins),
            ratio("Return on equity", f.returnOnEquity),
            ratio("Debt to equity", f.debtToEquity, false),
          ]
            .filter(Boolean)
            .join(" "),
        );
        if (lines.some(Boolean)) {
          docs.push({
            id: `${c.symbol}-R1`,
            type: "results",
            company: c.symbol,
            source: "Yahoo Finance (reported financials)",
            date: last.date,
            title: `${c.name} recent quarterly results and ratios`,
            url: `https://finance.yahoo.com/quote/${t}/financials`,
            text: lines.filter(Boolean).join("\n\n"),
          });
        }
      } catch {
        /* fundamentals are optional */
      }

      const filings = await nseAnnouncements(c.symbol);
      await sleep(800);
      const news = await googleNews(`"${c.query}" stock`, c.symbol, c.symbol);
      docs.push(...filings, ...news);
      console.log(`${series.length} prices, ${filings.length} filings, ${news.length} news`);
    } catch (e) {
      console.log(`FAILED ${String(e).slice(0, 120)}`);
    }
    await sleep(600);
  }

  for (const [i, q] of MACRO_QUERIES.entries()) {
    const m = await googleNews(q, undefined, `MACRO${i + 1}`, 30, 8);
    docs.push(...m.map((d) => ({ ...d, type: "macro" as const })));
    await sleep(500);
  }

  writeFileSync(
    `${OUT}/meta.json`,
    JSON.stringify(
      {
        asOf,
        index: INDEX,
        sources: [
          "Yahoo Finance via yahoo-finance2 (prices, profile, valuation)",
          "NSE corporate announcements (nseindia.com)",
          "Google News RSS (headlines; each links to the original publisher)",
        ],
      },
      null,
      2,
    ),
  );
  writeFileSync(`${OUT}/companies.json`, JSON.stringify(companies, null, 2));
  writeFileSync(`${OUT}/prices.json`, JSON.stringify(prices));
  writeFileSync(`${OUT}/docs.json`, JSON.stringify(docs, null, 1));
  console.log(`\n${companies.length} companies, ${docs.length} documents → ${OUT}`);
}

main();
