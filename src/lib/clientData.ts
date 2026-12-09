/**
 * Slims server data down to what the page actually renders, so the first load stays small on
 * mobile networks. Claim lists inside the debate and judge duplicate the company's verified
 * facts, and the source map only needs documents that some claim cites.
 */
import type { CompanyAnalysis } from "./agents/pipeline";
import type { Doc } from "./core/types";

export type SourceMap = Record<string, { source: string; url?: string; title?: string; date: string; type: string }>;

/** The analysis without fields the UI never reads. */
export function forClient(a: CompanyAnalysis): CompanyAnalysis {
  return {
    ...a,
    forecast: { ...a.forecast, claims: [] },
    debate: a.debate.map((d) => ({ ...d, claims: [] })),
    judge: { ...a.judge, claims: [] },
    signals: undefined,
  };
}

/** Source details for every document cited by the given analyses (and nothing else). */
export function citedSources(analyses: CompanyAnalysis[], docs: Doc[]): SourceMap {
  const ids = new Set(analyses.flatMap((a) => a.facts.flatMap((f) => f.citations.map((c) => c.passageId.split("#")[0]))));
  return Object.fromEntries(docs.filter((d) => ids.has(d.id)).map((d) => [d.id, { source: d.source, url: d.url, title: d.title, date: d.date, type: d.type }]));
}

export interface PriceHistory {
  dates: string[];
  /** NIFTY 50, rebased to 100 at the first date. */
  index: number[];
  /** Each company, rebased to 100 at the first date and aligned to the index dates. */
  stocks: Record<string, number[]>;
}

/** The last `days` trading days of every series, rebased to 100 so a stock and the index share one axis. */
export function priceHistory(prices: Record<string, { date: string; close: number }[]>, indexSymbol: string, days = 126): PriceHistory {
  const idx = prices[indexSymbol].slice(-days);
  const rebase = (xs: number[]) => xs.map((x) => Math.round((x / xs[0]) * 10000) / 100);
  const stocks: Record<string, number[]> = {};
  for (const [symbol, series] of Object.entries(prices)) {
    if (symbol === indexSymbol) continue;
    const byDate = new Map(series.map((p) => [p.date, p.close]));
    let last = NaN;
    // Carry the last close over the odd date a stock did not trade, so lines stay continuous.
    const aligned = idx.map((p) => (last = byDate.get(p.date) ?? last));
    if (aligned.every(Number.isFinite)) stocks[symbol] = rebase(aligned);
  }
  return { dates: idx.map((p) => p.date), index: rebase(idx.map((p) => p.close)), stocks };
}
