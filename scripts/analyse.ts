/**
 * Runs the full research desk over the snapshot and saves results to data/results/.
 *   npm run analyse            # all companies
 *   npm run analyse -- TCS INFY  # only these (merged into existing results)
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { analyseCompany, type CompanyAnalysis } from "../src/lib/agents/pipeline";
import { analyseCompanyRules } from "../src/lib/agents/rules";
import { usage, MODEL } from "../src/lib/agents/llm";
import { assessCorpus } from "../src/lib/core/manipulation";
import { buildPortfolio, backtest, maxDrawdown, sharpe, dailyReturns } from "../src/lib/core/portfolio";
import { assetInfo, companies, docs, prices, meta } from "../src/lib/data";

const OUT = "data/results/analysis.json";

async function main() {
  mkdirSync("data/results", { recursive: true });
  const args = process.argv.slice(2);
  const useLLM = args.includes("--llm"); // full Gemini pipeline (5 calls per company); default is the rule engine
  const only = args.filter((a) => !a.startsWith("--")).map((s) => s.toUpperCase());
  const existing: Record<string, CompanyAnalysis> = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")).companies : {};
  const assessments = assessCorpus(docs);
  const targets = companies.filter((c) => !only.length || only.includes(c.symbol));
  const started = Date.now();

  for (const c of targets) {
    process.stdout.write(`${c.symbol.padEnd(11)} `);
    try {
      const a = useLLM ? await analyseCompany(c.symbol, c.name, docs, assessments) : analyseCompanyRules(c.symbol, c.name, c.sector, docs, assessments);
      existing[c.symbol] = a;
      console.log(
        `${a.forecast.direction} ${(a.forecast.probability * 100).toFixed(0)}%  citations ${a.citationStats.verified}/${a.citationStats.total}  blocked ${a.firewall.blocked.length}`,
      );
      writeFileSync(OUT, JSON.stringify({ companies: existing }, null, 1)); // save progress as we go
    } catch (e) {
      console.log(`FAILED: ${String(e).slice(0, 200)}`);
    }
  }

  const analyses = Object.values(existing);
  const assets = assetInfo();
  const portfolio = buildPortfolio(
    analyses.map((a) => a.forecast),
    assets,
  );

  // Look-back check of the chosen weights over the last ~6 months (illustrative only, not a forecast).
  const window = 126;
  const tail = (s: string) => (prices[s] ?? []).slice(-window).map((p) => p.close);
  const weights = Object.fromEntries(portfolio.positions.map((p) => [p.company, p.weight]));
  const equity = backtest(weights, Object.fromEntries(Object.keys(weights).map((k) => [k, tail(k)])));
  const idx = tail(meta.index.symbol);
  const lookback = {
    days: equity.length,
    portfolioReturn: equity[equity.length - 1] - 1,
    indexReturn: idx.length ? idx[idx.length - 1] / idx[0] - 1 : null,
    sharpe: sharpe(dailyReturns(equity)),
    maxDrawdown: maxDrawdown(equity),
  };

  writeFileSync(
    OUT,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        snapshotAsOf: meta.asOf,
        model: useLLM ? MODEL : "rule engine (no model calls)",
        usage: { ...usage, seconds: Math.round((Date.now() - started) / 1000) },
        portfolio,
        lookback,
        companies: existing,
      },
      null,
      1,
    ),
  );
  console.log(`\nPortfolio: ${portfolio.positions.length} positions, cash ${(portfolio.cash * 100).toFixed(0)}%`);
  console.log(`LLM calls ${usage.calls}, tokens in ${usage.inputTokens} out ${usage.outputTokens}`);
}

main();
