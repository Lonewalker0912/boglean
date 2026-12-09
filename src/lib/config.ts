/**
 * Every tunable number in one place, so the engine, the portfolio, the UI copy and the
 * README can never disagree about a threshold.
 */

/** Forecast horizon: chance of beating the NIFTY 50 over the next 4 weeks (about 20 trading days). */
export const HORIZON_WEEKS = 4;
export const HORIZON_TRADING_DAYS = 20;

/** Probabilities inside this band are shown as "too close to call". */
export const NOISE_BAND = { low: 0.45, high: 0.55 } as const;

/** Forecasts are never more extreme than this (10%–90%): short horizons are mostly noise. */
export const PROBABILITY_FLOOR = 0.1;

/** Risk rules for the paper portfolio. */
export const PORTFOLIO_RULES = {
  /** Most any single stock may weigh. */
  maxPosition: 0.1,
  /** Most any single sector may weigh. */
  maxSector: 0.3,
  /** Cash that is always kept. */
  minCash: 0.1,
  /** Only buy when P(beat the market) − 50% is at least this. */
  minEdge: 0.05,
  /** The worst stress scenario may lose at most this; otherwise every position is scaled down. */
  maxStressLoss: 0.15,
} as const;

/** Limits on items submitted to the live feed. */
export const FEED_LIMITS = {
  maxBodyBytes: 16_000,
  maxText: 8000,
  maxSource: 80,
  maxTitle: 200,
  /** Live re-runs allowed per visitor per window. */
  rateLimit: 8,
  rateWindowMs: 10 * 60_000,
} as const;
