import Dashboard from "@/components/Dashboard";
import { companies, docs, meta, prices } from "@/lib/data";
import { runBacktest } from "@/lib/core/backtest";
import { results } from "@/lib/results";

export default function Home() {
  const sources = Object.fromEntries(docs.map((d) => [d.id, { source: d.source, url: d.url, title: d.title, date: d.date, type: d.type }]));
  // Walk-forward check of the price signals over the stored history (pure maths, runs at build time).
  const backtest = runBacktest(prices, meta.index.symbol);
  return <Dashboard results={results} companies={companies} sources={sources} meta={meta} backtest={backtest} />;
}
