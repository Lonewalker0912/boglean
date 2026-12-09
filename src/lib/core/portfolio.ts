import type { Forecast } from "./types";

export interface Constraints {
  maxPosition: number; // max weight per stock
  maxSector: number; // max weight per sector
  minCash: number; // always keep this much cash
  minEdge: number; // only invest when P(outperform) - 0.5 >= minEdge
  maxStressLoss: number; // worst stress scenario may lose at most this
}

export const DEFAULT_CONSTRAINTS: Constraints = {
  maxPosition: 0.1,
  maxSector: 0.3,
  minCash: 0.1,
  minEdge: 0.05,
  maxStressLoss: 0.15,
};

export interface AssetInfo {
  sector: string;
  vol: number; // annualised volatility, e.g. 0.3
  beta?: number; // vs index, default 1
}

export interface Position {
  company: string;
  sector: string;
  weight: number;
  probability: number;
  rationale: string;
}

export interface StressResult {
  scenario: string;
  loss: number; // positive number = loss fraction of portfolio
}

export interface Portfolio {
  positions: Position[];
  cash: number;
  stress: StressResult[];
  scaledBy: number; // 1 = no de-risking needed
}

export interface Scenario {
  name: string;
  market: number; // index move, e.g. -0.10
  sectors?: Record<string, number>; // extra sector-specific move
}

export const DEFAULT_SCENARIOS: Scenario[] = [
  { name: "Market falls 10%", market: -0.1 },
  { name: "Market crash 20%", market: -0.2 },
  // Sector names follow Yahoo Finance's classification used in the snapshot.
  {
    name: "RBI surprise rate hike (+50 bps)",
    market: -0.05,
    sectors: { "Financial Services": -0.04, "Real Estate": -0.08, "Consumer Cyclical": -0.03, Utilities: -0.02, Technology: 0.01, Healthcare: 0.01 },
  },
  { name: "Largest sector falls 25%", market: 0, sectors: {} }, // filled dynamically
];

/** Long-only, paper-only allocation: weight ∝ edge / volatility, then caps, then stress de-risking. */
export function buildPortfolio(
  forecasts: Forecast[],
  assets: Record<string, AssetInfo>,
  c: Constraints = DEFAULT_CONSTRAINTS,
  scenarios: Scenario[] = DEFAULT_SCENARIOS,
): Portfolio {
  const pOut = (f: Forecast) => (f.direction === "outperform" ? f.probability : 1 - f.probability);
  const cands = forecasts
    .filter((f) => assets[f.company] && pOut(f) - 0.5 >= c.minEdge)
    .map((f) => ({ f, score: (pOut(f) - 0.5) / Math.max(assets[f.company].vol, 0.05) }));

  const budget = 1 - c.minCash;
  const total = cands.reduce((s, x) => s + x.score, 0);
  const w = new Map<string, number>(cands.map((x) => [x.f.company, total ? (x.score / total) * budget : 0]));

  // Iteratively apply position and sector caps (excess stays in cash: conservative).
  for (let iter = 0; iter < 10; iter++) {
    let changed = false;
    for (const [k, v] of w) {
      if (v > c.maxPosition) {
        w.set(k, c.maxPosition);
        changed = true;
      }
    }
    const bySector = new Map<string, number>();
    for (const [k, v] of w) bySector.set(assets[k].sector, (bySector.get(assets[k].sector) ?? 0) + v);
    for (const [sec, tot] of bySector)
      if (tot > c.maxSector + 1e-9) {
        const f = c.maxSector / tot;
        for (const [k, v] of w) if (assets[k].sector === sec) w.set(k, v * f);
        changed = true;
      }
    if (!changed) break;
  }

  // Stress test, then scale everything down until the worst case fits the limit.
  const sectorWeights = () => {
    const m = new Map<string, number>();
    for (const [k, v] of w) m.set(assets[k].sector, (m.get(assets[k].sector) ?? 0) + v);
    return m;
  };
  const biggest = [...sectorWeights()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const sc = scenarios.map((s) =>
    s.name.startsWith("Largest sector") && biggest ? { ...s, name: `${biggest} sector falls 25%`, sectors: { [biggest]: -0.25 } } : s,
  );
  const runStress = (): StressResult[] =>
    sc.map((s) => {
      let pnl = 0;
      for (const [k, v] of w) pnl += v * ((assets[k].beta ?? 1) * s.market + (s.sectors?.[assets[k].sector] ?? 0));
      return { scenario: s.name, loss: Math.max(0, -pnl) };
    });

  let stress = runStress();
  const worst = Math.max(0, ...stress.map((s) => s.loss));
  const scaledBy = worst > c.maxStressLoss ? c.maxStressLoss / worst : 1;
  if (scaledBy < 1) {
    for (const [k, v] of w) w.set(k, v * scaledBy);
    stress = runStress();
  }

  const positions: Position[] = cands
    .map(({ f }) => ({
      company: f.company,
      sector: assets[f.company].sector,
      weight: w.get(f.company) ?? 0,
      probability: pOut(f),
      rationale: f.thesis,
    }))
    .filter((p) => p.weight > 0.001)
    .sort((a, b) => b.weight - a.weight);
  const invested = positions.reduce((s, p) => s + p.weight, 0);
  return { positions, cash: 1 - invested, stress, scaledBy };
}

// ---------- Performance metrics (on a price history) ----------

export function dailyReturns(prices: number[]): number[] {
  const r: number[] = [];
  for (let i = 1; i < prices.length; i++) if (prices[i - 1] > 0) r.push(prices[i] / prices[i - 1] - 1);
  return r;
}

export function annualisedVol(prices: number[], periodsPerYear = 252): number {
  const r = dailyReturns(prices);
  if (r.length < 2) return 0.3;
  const m = r.reduce((a, b) => a + b, 0) / r.length;
  const v = r.reduce((s, x) => s + (x - m) ** 2, 0) / (r.length - 1);
  return Math.sqrt(v * periodsPerYear);
}

export function sharpe(returns: number[], riskFreePerPeriod = 0, periodsPerYear = 252): number {
  if (returns.length < 2) return 0;
  const ex = returns.map((r) => r - riskFreePerPeriod);
  const m = ex.reduce((a, b) => a + b, 0) / ex.length;
  const sd = Math.sqrt(ex.reduce((s, x) => s + (x - m) ** 2, 0) / (ex.length - 1));
  return sd === 0 ? 0 : (m / sd) * Math.sqrt(periodsPerYear);
}

export function maxDrawdown(equity: number[]): number {
  let peak = -Infinity;
  let mdd = 0;
  for (const v of equity) {
    peak = Math.max(peak, v);
    if (peak > 0) mdd = Math.max(mdd, (peak - v) / peak);
  }
  return mdd;
}

/** Equity curve of a fixed-weight portfolio (daily rebalanced) over aligned price series. */
export function backtest(weights: Record<string, number>, prices: Record<string, number[]>): number[] {
  const names = Object.keys(weights).filter((k) => prices[k]?.length);
  if (!names.length) return [1];
  const len = Math.min(...names.map((k) => prices[k].length));
  const eq = [1];
  for (let t = 1; t < len; t++) {
    let r = 0;
    for (const k of names) r += weights[k] * (prices[k][t] / prices[k][t - 1] - 1);
    eq.push(eq[eq.length - 1] * (1 + r));
  }
  return eq;
}
