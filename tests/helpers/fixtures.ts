/** The page's props, built from the real data snapshot exactly as src/app/page.tsx builds them. */
import { citedSources, forClient, priceHistory } from "../../src/lib/clientData";
import { runBacktest } from "../../src/lib/core/backtest";
import { companies, docs, meta, prices } from "../../src/lib/data";
import { results } from "../../src/lib/results";

export function dashboardProps() {
  const analyses = Object.values(results.companies);
  return {
    results: { ...results, companies: Object.fromEntries(analyses.map((a) => [a.company, forClient(a)])) },
    companies,
    sources: citedSources(analyses, docs),
    meta,
    backtest: runBacktest(prices, meta.index.symbol),
    priceHistory: priceHistory(prices, meta.index.symbol),
  };
}
