/** Bull, bear and skeptic: three transparent views over the same signals. */
import type { DebateResult } from "../pipeline";
import type { Signal } from "./signals";

/** z-score → probability of beating the index over the horizon. Short horizons are close to a coin flip. */
export const toProb = (z: number) => 0.5 + 0.22 * Math.tanh(z);

export function weighted(signals: Signal[], filter: (s: Signal) => boolean) {
  const sel = signals.filter(filter);
  const tw = signals.reduce((s, x) => s + x.weight, 0) || 1;
  return { sel, z: (sel.reduce((s, x) => s + x.value * x.weight, 0) / tw) * 2.2 };
}

const list = (ss: Signal[]) => ss.map((s) => s.label).join(", ");

export function debate(name: string, signals: Signal[], blockedCount: number, evidenceDocs: number): DebateResult[] {
  const bull = weighted(signals, (s) => s.value > 0.05);
  const bear = weighted(signals, (s) => s.value < -0.05);
  const net = weighted(signals, () => true);
  const coverage = Math.min(1, signals.length / 6);
  const conflict = bull.sel.length && bear.sel.length ? Math.min(bull.z, -bear.z) / Math.max(bull.z, -bear.z, 1e-9) : 0;
  const skepticZ = net.z * coverage * (1 - 0.5 * conflict) * (blockedCount > 2 ? 0.7 : 1);

  return [
    {
      role: "bull",
      probability: toProb(bull.z),
      argument: bull.sel.length
        ? `${name} has real tailwinds: ${list(bull.sel)}. ${bull.sel
            .map((s) => s.claim.text)
            .slice(0, 2)
            .join(" ")}`
        : `I cannot make a strong bull case for ${name}: none of the signals is clearly positive.`,
      claims: [],
    },
    {
      role: "bear",
      probability: toProb(bear.z),
      argument: bear.sel.length
        ? `The risks for ${name} are concrete: ${list(bear.sel)}. ${bear.sel
            .map((s) => s.claim.text)
            .slice(0, 2)
            .join(" ")}`
        : `The bear case for ${name} is weak: no signal is clearly negative, though short-term moves are noisy.`,
      claims: [],
    },
    {
      role: "skeptic",
      probability: toProb(skepticZ),
      argument: `${signals.length} usable signals from ${evidenceDocs} admitted documents${blockedCount ? `; ${blockedCount} item(s) were blocked as unreliable or manipulative` : ""}. ${
        conflict > 0.5
          ? "Bull and bear evidence roughly cancel out, so confidence should stay low."
          : "The evidence leans one way, but a 4-week horizon is mostly noise."
      } Headline tone is weak evidence on its own.`,
      claims: [],
    },
  ];
}
