/** Brier score: mean squared error between probabilities and 0/1 outcomes (lower is better). */
export function brier(probs: number[], outcomes: (0 | 1)[]): number {
  if (!probs.length) return NaN;
  return probs.reduce((s, p, i) => s + (p - outcomes[i]) ** 2, 0) / probs.length;
}

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/**
 * Turn a judge's raw probability into a calibrated one:
 * shrink toward the base rate in proportion to how weak the evidence is,
 * and never go past [floor, 1-floor]. Overconfidence is what Brier punishes most.
 */
export function calibrate(raw: number, opts: { baseRate?: number; evidenceStrength?: number; floor?: number } = {}): number {
  const { baseRate = 0.5, evidenceStrength = 0.5, floor = 0.08 } = opts;
  const w = clamp(evidenceStrength, 0, 1);
  return clamp(baseRate + (raw - baseRate) * w, floor, 1 - floor);
}

/** Average several agents' probabilities in log-odds space (more robust than a plain mean). */
export function poolLogOdds(ps: number[], weights?: number[]): number {
  const w = weights ?? ps.map(() => 1);
  const tw = w.reduce((a, b) => a + b, 0);
  const lo =
    ps.reduce((s, p, i) => {
      const q = clamp(p, 0.01, 0.99);
      return s + w[i] * Math.log(q / (1 - q));
    }, 0) / tw;
  return 1 / (1 + Math.exp(-lo));
}
