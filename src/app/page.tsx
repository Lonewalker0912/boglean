import Dashboard from "@/components/Dashboard";
import { citedSources, forClient, priceHistory } from "@/lib/clientData";
import { runBacktest } from "@/lib/core/backtest";
import { companies, docs, meta, prices } from "@/lib/data";
import { results } from "@/lib/results";

export default function Home() {
  const analyses = Object.values(results.companies);
  const slim = { ...results, companies: Object.fromEntries(analyses.map((a) => [a.company, forClient(a)])) };
  // Walk-forward check of the price signals over the stored history (pure maths, runs at build time).
  const backtest = runBacktest(prices, meta.index.symbol);
  return (
    <Dashboard
      results={slim}
      companies={companies}
      sources={citedSources(analyses, docs)}
      meta={meta}
      backtest={backtest}
      priceHistory={priceHistory(prices, meta.index.symbol)}
    />
  );
}
