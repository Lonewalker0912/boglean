"use client";

import type { CompanyAnalysis } from "@/lib/agents/pipeline";
import { NOISE_BAND } from "@/lib/config";

export const pct = (x: number | null | undefined, d = 0) => (x == null || Number.isNaN(x) ? "–" : `${(x * 100).toFixed(d)}%`);
export const pOut = (a: CompanyAnalysis) => (a.forecast.direction === "outperform" ? a.forecast.probability : 1 - a.forecast.probability);

/** Where a probability lands: clear signal either way, or inside the 45–55% noise band. */
export function verdictOf(p: number): { label: string; tone: "signal" | "risk" | "noise" } {
  if (p >= NOISE_BAND.high) return { label: "Likely to beat the market", tone: "signal" };
  if (p <= NOISE_BAND.low) return { label: "Likely to trail the market", tone: "risk" };
  return { label: "Too close to call", tone: "noise" };
}

const toneText = { signal: "text-signal", risk: "text-risk", noise: "text-muted" } as const;

/**
 * The signal strip: a 30–70% scale with the 45–55% noise band hatched.
 * A dot outside the band is a real lean; a dot inside it is noise.
 */
export function SignalStrip({ p, size = "sm", from }: { p: number; size?: "sm" | "lg"; from?: number }) {
  const lo = 0.3;
  const hi = 0.7;
  const x = (v: number) => `${((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * 100}%`;
  const tone = verdictOf(p).tone;
  const h = size === "lg" ? "h-3" : "h-2";
  const dot = size === "lg" ? "h-4 w-4" : "h-3 w-3";
  return (
    <div
      className={`relative ${size === "lg" ? "w-full" : "w-28"}`}
      role="img"
      aria-label={`${pct(p)} chance to beat the NIFTY 50: ${verdictOf(p).label.toLowerCase()}${from != null && Math.abs(from - p) > 0.002 ? `, was ${pct(from)}` : ""}`}
    >
      <div className={`relative ${h} rounded-full bg-line/60`} aria-hidden="true">
        <div className="noise-band absolute inset-y-0" style={{ left: x(NOISE_BAND.low), width: `calc(${x(NOISE_BAND.high)} - ${x(NOISE_BAND.low)})` }} />
        <div className="absolute inset-y-[-3px] w-px bg-ink/40" style={{ left: x(0.5) }} />
        {from != null && Math.abs(from - p) > 0.002 && (
          <div
            className={`absolute top-1/2 ${dot} -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed border-muted/60`}
            style={{ left: x(from) }}
          />
        )}
        <div
          className={`dot-in absolute top-1/2 ${dot} -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white ${tone === "signal" ? "bg-signal" : tone === "risk" ? "bg-risk" : "bg-muted"}`}
          style={{ left: x(p) }}
        />
      </div>
      {size === "lg" && (
        <div className="mt-1.5 flex justify-between text-xs text-muted" aria-hidden="true">
          <span>Trails market</span>
          <span>Too close to call</span>
          <span>Beats market</span>
        </div>
      )}
    </div>
  );
}

export function Prob({ p, className = "" }: { p: number; className?: string }) {
  return <span className={`font-display font-bold tabular-nums ${toneText[verdictOf(p).tone]} ${className}`}>{pct(p)}</span>;
}

export function Tag({ tone, children }: { tone: "signal" | "risk" | "saffron" | "plain"; children?: React.ReactNode }) {
  const cls = {
    signal: "bg-signal-soft text-signal",
    risk: "bg-risk-soft text-risk",
    saffron: "bg-saffron-soft text-[#7a5a00]",
    plain: "bg-paper text-muted",
  }[tone];
  return <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${cls}`}>{children}</span>;
}
