/**
 * Walk-forward check of the desk's price signals: at past dates, build forecasts using only the
 * prices known on that day, then compare them with what actually happened over the next 4 weeks.
 *
 * Only the price-based signals (1- and 3-month momentum vs the index, 52-week range) can be
 * rebuilt honestly for past dates: earnings, news and filings snapshots are not point-in-time.
 * The maths (scores, debate, pooling, calibration) is exactly the live engine's.
 */
import { HORIZON_TRADING_DAYS, PROBABILITY_FLOOR } from "../config";
import { debate, evidenceStrength, momentumScore, rangeScore, type Signal } from "../agents/rules";
import { brier, calibrate, poolLogOdds } from "./calibration";

export type PriceSeries = { date: string; close: number }[];

export interface BacktestForecast {
  date: string;
  company: string;
  p: number; // forecast P(beat the index over the horizon)
  outcome: 0 | 1; // 1 = it did beat the index
}

export interface CalibrationBin {
  low: number;
  high: number;
  count: number;
  meanForecast: number;
  hitRate: number;
}

export interface BacktestReport {
  from: string;
  to: string;
  forecasts: number;
  dates: number;
  brier: number;
  /** Brier score of always saying 50% (0.25). Lower is better. */
  brierCoinFlip: number;
  /** Share of forecasts outside the noise band whose direction was right. */
  directionalHitRate: number;
  leaningForecasts: number;
  bins: CalibrationBin[];
}

const ret = (s: PriceSeries, from: number, to: number) => s[to].close / s[from].close - 1;
const fakeClaim = { text: "", citations: [] };

/** P(beat the index) from the price signals available at index t (same maths as the live desk). */
export function priceOnlyForecast(stock: PriceSeries, index: PriceSeries, t: number): number | null {
  if (t < 63) return null;
  const signals: Signal[] = [
    { key: "mom1", label: "1-month momentum vs NIFTY", value: momentumScore(ret(stock, t - 21, t) - ret(index, t - 21, t)), weight: 1, claim: fakeClaim },
    { key: "mom3", label: "3-month momentum vs NIFTY", value: momentumScore(ret(stock, t - 63, t) - ret(index, t - 63, t)), weight: 0.6, claim: fakeClaim },
  ];
  const window = stock.slice(Math.max(0, t - 251), t + 1).map((x) => x.close);
  const lo = Math.min(...window);
  const hi = Math.max(...window);
  if (hi > lo)
    signals.push({ key: "range", label: "position in 52-week range", value: rangeScore((stock[t].close - lo) / (hi - lo)), weight: 0.3, claim: fakeClaim });
  const pooled = poolLogOdds(
    debate("", signals, 0, 0).map((d) => d.probability),
    [1, 1, 1.5],
  );
  return calibrate(pooled, { evidenceStrength: 0.4 + 0.6 * evidenceStrength(signals.length, 1), floor: PROBABILITY_FLOOR });
}

/** Weekly walk-forward over the price history. Series must share the index's trading dates. */
export function runBacktest(prices: Record<string, PriceSeries>, indexSymbol: string, step = 5, horizon = HORIZON_TRADING_DAYS): BacktestReport {
  const index = prices[indexSymbol];
  const out: BacktestForecast[] = [];
  const dates = new Set<string>();
  for (const [company, raw] of Object.entries(prices)) {
    if (company === indexSymbol) continue;
    const byDate = new Map(raw.map((x) => [x.date, x.close]));
    // Align to the index calendar; skip dates the stock did not trade.
    const aligned: PriceSeries = [];
    const idx: PriceSeries = [];
    for (const x of index) {
      const c = byDate.get(x.date);
      if (c != null) {
        aligned.push({ date: x.date, close: c });
        idx.push(x);
      }
    }
    for (let t = 63; t + horizon < aligned.length; t += step) {
      const p = priceOnlyForecast(aligned, idx, t);
      if (p == null) continue;
      const beat = ret(aligned, t, t + horizon) > ret(idx, t, t + horizon);
      out.push({ date: aligned[t].date, company, p, outcome: beat ? 1 : 0 });
      dates.add(aligned[t].date);
    }
  }
  const probs = out.map((f) => f.p);
  const outcomes = out.map((f) => f.outcome);
  const leaning = out.filter((f) => Math.abs(f.p - 0.5) >= 0.05);
  const edges = [0, 0.45, 0.5, 0.55, 1];
  const bins = edges.slice(0, -1).map((low, i) => {
    const high = edges[i + 1];
    const inBin = out.filter((f) => f.p >= low && (i === edges.length - 2 ? f.p <= high : f.p < high));
    return {
      low,
      high,
      count: inBin.length,
      meanForecast: inBin.length ? inBin.reduce((s, f) => s + f.p, 0) / inBin.length : NaN,
      hitRate: inBin.length ? inBin.reduce((s, f) => s + f.outcome, 0) / inBin.length : NaN,
    };
  });
  const sorted = [...dates].sort();
  return {
    from: sorted[0],
    to: sorted[sorted.length - 1],
    forecasts: out.length,
    dates: sorted.length,
    brier: brier(probs, outcomes),
    brierCoinFlip: brier(
      probs.map(() => 0.5),
      outcomes,
    ),
    directionalHitRate: leaning.length ? leaning.filter((f) => (f.p > 0.5 ? f.outcome === 1 : f.outcome === 0)).length / leaning.length : NaN,
    leaningForecasts: leaning.length,
    bins,
  };
}
