import type { Doc } from "./core/types";
import { FEED_LIMITS } from "./config";

/** Interest-rate sensitivity by sector (change in P(outperform) per +25 bps surprise hike). */
const RATE_SENSITIVITY: Record<string, number> = {
  "Financial Services": -0.015, // NIM boost vs credit-cost & bond-loss risk: mildly negative on surprise
  "Real Estate": -0.04,
  "Consumer Cyclical": -0.03, // auto loans, discretionary demand
  Utilities: -0.02, // capital-heavy, debt-funded
  Industrials: -0.015,
  "Basic Materials": -0.01,
  "Communication Services": -0.01,
  Energy: -0.005,
  "Consumer Defensive": 0.01, // defensives hold up relatively
  Technology: 0.015, // export earners, less rate-sensitive domestically
  Healthcare: 0.015,
};

export interface RateEvent {
  kind: "rate-hike" | "rate-cut";
  bps: number;
}

/** Detects an RBI policy-rate change in free text ("RBI hikes repo rate by 50 bps to 6.0%"). */
export function detectRateEvent(text: string): RateEvent | null {
  const t = text.toLowerCase();
  if (!/\b(repo|policy|benchmark|interest) rate|\brbi\b|\bmpc\b/.test(t)) return null;
  const hike = /\b(hike[sd]?|rais(e|es|ed|ing)|increase[sd]?|tighten\w*)\b/.test(t);
  const cut = /\b(cut[s]?|lower(s|ed)?|reduce[sd]?|eas(e|es|ed|ing))\b/.test(t);
  if (hike === cut) return null;
  const bpsMatch = t.match(/(\d{1,3})\s*(bps|basis points?)/);
  const pctMatch = t.match(/by\s*(\d(?:\.\d+)?)\s*(%|per ?cent|percentage points?)/);
  const bps = bpsMatch ? Number(bpsMatch[1]) : pctMatch ? Math.round(Number(pctMatch[1]) * 100) : 25;
  return { kind: hike ? "rate-hike" : "rate-cut", bps };
}

export interface ShockAdjustment {
  company: string;
  sector: string;
  before: number; // P(outperform)
  after: number;
  reason: string;
}

export function applyRateShock(event: RateEvent, forecasts: { company: string; sector: string; pOutperform: number }[]): ShockAdjustment[] {
  const steps = Math.min(event.bps, 100) / 25;
  const sign = event.kind === "rate-hike" ? 1 : -1;
  return forecasts.map((f) => {
    const s = RATE_SENSITIVITY[f.sector] ?? 0;
    const after = Math.min(0.9, Math.max(0.1, f.pOutperform + sign * s * steps));
    const dir = s * sign < 0 ? "lowers" : s * sign > 0 ? "raises" : "does not change";
    return {
      company: f.company,
      sector: f.sector,
      before: f.pOutperform,
      after,
      reason: `A ${event.bps} bps ${event.kind.replace("-", " ")} ${dir} the outlook for ${f.sector} companies relative to the index.`,
    };
  });
}

export function makeFeedDoc(input: { company?: string; type?: string; source?: string; title?: string; text: string }): Doc {
  const allowed = ["news", "social", "filing", "macro", "other"] as const;
  const type = (allowed as readonly string[]).includes(input.type ?? "") ? (input.type as Doc["type"]) : "news";
  return {
    id: `LIVE-${Date.now().toString(36)}`,
    type: input.company ? type : type === "news" ? "macro" : type,
    company: input.company || undefined,
    source: (input.source || "Judge feed").slice(0, FEED_LIMITS.maxSource),
    date: new Date().toISOString().slice(0, 10),
    title: input.title?.slice(0, FEED_LIMITS.maxTitle),
    text: input.text.slice(0, FEED_LIMITS.maxText),
  };
}
