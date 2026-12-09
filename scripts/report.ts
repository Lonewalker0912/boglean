/** Renders data/results/analysis.json into the README between the RESULTS markers. */
import { readFileSync, writeFileSync } from "node:fs";

const r = JSON.parse(readFileSync("data/results/analysis.json", "utf8"));
const companies = JSON.parse(readFileSync("data/snapshot/companies.json", "utf8")) as { symbol: string; name: string; sector: string }[];
const pct = (x: number | null | undefined, d = 0) => (x == null ? "–" : `${(x * 100).toFixed(d)}%`);
const name = (s: string) => companies.find((c) => c.symbol === s);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const list = Object.values(r.companies) as any[];
list.sort(
  (a, b) =>
    b.forecast.probability * (b.forecast.direction === "outperform" ? 1 : -1) - a.forecast.probability * (a.forecast.direction === "outperform" ? 1 : -1),
);
const cites = list.reduce((s, a) => [s[0] + a.citationStats.verified, s[1] + a.citationStats.total], [0, 0]);
const blocked = list.reduce((s, a) => s + a.firewall.blocked.length, 0);

const lines = [
  `_Generated ${r.generatedAt?.slice(0, 16).replace("T", " ")} UTC from the data snapshot of ${r.snapshotAsOf?.slice(0, 10)} · model \`${r.model}\` · ${r.usage?.calls} model calls · ${r.usage?.inputTokens?.toLocaleString()} input / ${r.usage?.outputTokens?.toLocaleString()} output tokens._`,
  "",
  `**Citations verified in code:** ${cites[0]} / ${cites[1]} · **Documents blocked by the firewall:** ${blocked}`,
  "",
  "### Forecasts (probability of beating the NIFTY 50 over the next 4 weeks)",
  "",
  "| Company | Sector | Call | Probability | Evidence strength | Citations verified |",
  "|---|---|---|---|---|---|",
  ...list.map(
    (a) =>
      `| ${a.company} (${name(a.company)?.name ?? ""}) | ${name(a.company)?.sector ?? ""} | ${a.forecast.direction} | ${pct(a.forecast.probability)} | ${pct(a.forecast.evidenceStrength)} | ${a.citationStats.verified}/${a.citationStats.total} |`,
  ),
  "",
  "### Paper portfolio",
  "",
  "| Stock | Sector | P(beat index) | Weight |",
  "|---|---|---|---|",
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ...r.portfolio.positions.map((p: any) => `| ${p.company} | ${p.sector} | ${pct(p.probability)} | ${pct(p.weight, 1)} |`),
  `| Cash | | | ${pct(r.portfolio.cash, 1)} |`,
  "",
  "**Stress tests** (limit: worst case loses at most 15%):",
  "",
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ...r.portfolio.stress.map((s: any) => `- ${s.scenario}: −${pct(s.loss, 1)}`),
  "",
  r.lookback
    ? `**Look-back check (illustrative, not a track record):** holding these weights over the last ${r.lookback.days} trading days returned ${pct(r.lookback.portfolioReturn, 1)} vs NIFTY 50 ${pct(r.lookback.indexReturn, 1)}, Sharpe ${r.lookback.sharpe.toFixed(2)}, max drawdown ${pct(r.lookback.maxDrawdown, 1)}.`
    : "",
];

const readme = readFileSync("README.md", "utf8");
const start = "<!-- RESULTS:START -->";
const end = "<!-- RESULTS:END -->";
const out = readme.replace(new RegExp(`${start}[\\s\\S]*${end}`), `${start}\n${lines.join("\n")}\n${end}`);
writeFileSync("README.md", out);
console.log("README results updated");
