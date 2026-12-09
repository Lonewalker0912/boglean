import { test } from "node:test";
import assert from "node:assert/strict";
import { analyseCompanyRules, evidenceStrength } from "../src/lib/agents/rules";
import { assessCorpus } from "../src/lib/core/manipulation";
import { buildPortfolio, DEFAULT_SCENARIOS, type AssetInfo } from "../src/lib/core/portfolio";
import type { Forecast } from "../src/lib/core/types";
import { PORTFOLIO_RULES, PROBABILITY_FLOOR } from "../src/lib/config";
import { companies, docs } from "../src/lib/data";
import { results } from "../src/lib/results";

const assessments = assessCorpus(docs);
const runs = companies.map((c) => analyseCompanyRules(c.symbol, c.name, c.sector, docs, assessments));

test("engine on the real snapshot: every forecast is bounded and has three debaters", () => {
  assert.equal(runs.length, 16);
  for (const a of runs) {
    assert.ok(a.judge.probability >= PROBABILITY_FLOOR && a.judge.probability <= 1 - PROBABILITY_FLOOR, a.company);
    assert.deepEqual(
      a.debate.map((d) => d.role),
      ["bull", "bear", "skeptic"],
    );
    assert.ok(a.judge.explainEnglish.length > 50 && a.judge.explainHindi.length > 50);
    assert.match(a.judge.explainEnglish, /not investment advice/);
  }
});

test("engine on the real snapshot: every citation is verified against its source", () => {
  for (const a of runs) {
    assert.ok(a.citationStats.total > 0, a.company);
    assert.equal(a.citationStats.verified, a.citationStats.total, a.company);
  }
});

test("engine is deterministic and matches the published results", () => {
  for (const a of runs) {
    const again = analyseCompanyRules(a.company, a.name, companies.find((c) => c.symbol === a.company)!.sector, docs, assessments);
    assert.equal(again.judge.probability, a.judge.probability);
    const stored = results.companies[a.company];
    if (stored?.engine === "rules") assert.ok(Math.abs(stored.judge.probability - a.judge.probability) < 1e-9, a.company);
  }
});

test("evidence strength grows with signals and verified claims, and is capped", () => {
  assert.ok(evidenceStrength(2, 1) < evidenceStrength(6, 1));
  assert.ok(evidenceStrength(6, 0.5) < evidenceStrength(6, 1));
  assert.equal(evidenceStrength(99, 1), 0.6);
});

// Small deterministic PRNG so property tests are reproducible.
function rng(seed: number) {
  return () => (seed = (seed * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32;
}

test("portfolio property: for 300 random desks the risk rules always hold", () => {
  const rand = rng(42);
  const sectors = ["Financial Services", "Technology", "Energy", "Healthcare"];
  for (let trial = 0; trial < 300; trial++) {
    const n = 3 + Math.floor(rand() * 15);
    const assets: Record<string, AssetInfo> = {};
    const forecasts: Forecast[] = [];
    for (let i = 0; i < n; i++) {
      const id = `S${i}`;
      assets[id] = { sector: sectors[Math.floor(rand() * sectors.length)], vol: 0.1 + rand() * 0.5, beta: 0.5 + rand() };
      const p = 0.1 + rand() * 0.8;
      forecasts.push({
        company: id,
        direction: p >= 0.5 ? "outperform" : "underperform",
        probability: Math.max(p, 1 - p),
        horizonWeeks: 4,
        thesis: "",
        claims: [],
      });
    }
    const pf = buildPortfolio(forecasts, assets);
    const total = pf.positions.reduce((s, x) => s + x.weight, 0) + pf.cash;
    assert.ok(Math.abs(total - 1) < 1e-6, "weights and cash add up to 100%");
    assert.ok(pf.cash >= PORTFOLIO_RULES.minCash - 1e-9, "minimum cash");
    const bySector = new Map<string, number>();
    for (const x of pf.positions) {
      assert.ok(x.weight <= PORTFOLIO_RULES.maxPosition + 1e-9, "position cap");
      assert.ok(x.weight > 0, "long only");
      assert.ok(x.probability - 0.5 >= PORTFOLIO_RULES.minEdge - 1e-9, "only clear edges are bought");
      bySector.set(x.sector, (bySector.get(x.sector) ?? 0) + x.weight);
    }
    for (const w of bySector.values()) assert.ok(w <= PORTFOLIO_RULES.maxSector + 1e-9, "sector cap");
    assert.equal(pf.stress.length, DEFAULT_SCENARIOS.length);
    for (const s of pf.stress) assert.ok(s.loss <= PORTFOLIO_RULES.maxStressLoss + 1e-6, `stress limit: ${s.scenario}`);
  }
});

import { priceOnlyForecast, runBacktest } from "../src/lib/core/backtest";
import { meta, prices } from "../src/lib/data";

test("backtest: walk-forward forecasts are bounded, use only past prices, and are scored", () => {
  const r = runBacktest(prices, meta.index.symbol);
  assert.ok(r.forecasts > 100);
  assert.equal(
    r.bins.reduce((s, b) => s + b.count, 0),
    r.forecasts,
    "every forecast lands in exactly one bin",
  );
  assert.ok(Math.abs(r.brierCoinFlip - 0.25) < 1e-12);
  assert.ok(r.brier > 0 && r.brier < 0.3);
  // No look-ahead: changing prices after day t must not change the forecast made on day t.
  const idx = prices[meta.index.symbol];
  const stock = prices.TCS.slice(0, idx.length);
  const t = 100;
  const future = stock.map((x, i) => (i > t ? { ...x, close: x.close * 10 } : x));
  assert.equal(priceOnlyForecast(stock, idx, t), priceOnlyForecast(future, idx, t));
  assert.equal(priceOnlyForecast(stock, idx, 10), null, "needs 3 months of history");
});
