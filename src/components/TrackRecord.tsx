"use client";

import type { BacktestReport } from "@/lib/core/backtest";
import { HORIZON_WEEKS } from "@/lib/config";
import { pct } from "./ui";

const fmtDate = (d: string) => new Date(d).toLocaleDateString("en-IN", { month: "short", year: "numeric" });

/** Reliability diagram: for each forecast range, what was forecast vs how often it happened. */
function ReliabilityChart({ bins }: { bins: BacktestReport["bins"] }) {
  const W = 420;
  const H = 300;
  const pad = { l: 62, r: 16, t: 16, b: 44 };
  const lo = 0.3;
  const hi = 0.7;
  const sx = (v: number) => pad.l + ((v - lo) / (hi - lo)) * (W - pad.l - pad.r);
  const sy = (v: number) => H - pad.b - ((v - lo) / (hi - lo)) * (H - pad.t - pad.b);
  const ticks = [0.3, 0.4, 0.5, 0.6, 0.7];
  const pts = bins.filter((b) => b.count > 0);
  const maxN = Math.max(...pts.map((b) => b.count));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[480px]" role="img" aria-labelledby="rel-title rel-desc">
      <title id="rel-title">Forecast probability against how often it actually happened</title>
      <desc id="rel-desc">
        {pts.map((b) => `Forecasts averaging ${pct(b.meanForecast)} came true ${pct(b.hitRate)} of the time (${b.count} forecasts).`).join(" ")} Points on the
        diagonal would be perfectly calibrated.
      </desc>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={sx(lo)} x2={sx(hi)} y1={sy(t)} y2={sy(t)} stroke="var(--color-line)" strokeWidth={1} />
          <text x={pad.l - 8} y={sy(t)} dy="0.32em" textAnchor="end" fontSize={12} fill="var(--color-muted)">
            {pct(t)}
          </text>
          <text x={sx(t)} y={H - pad.b + 18} textAnchor="middle" fontSize={12} fill="var(--color-muted)">
            {pct(t)}
          </text>
        </g>
      ))}
      <text x={(sx(lo) + sx(hi)) / 2} y={H - 6} textAnchor="middle" fontSize={12} fill="var(--color-ink)">
        What the desk forecast
      </text>
      <text transform={`translate(12 ${(sy(lo) + sy(hi)) / 2}) rotate(-90)`} textAnchor="middle" fontSize={12} fill="var(--color-ink)">
        How often it happened
      </text>
      <line x1={sx(lo)} y1={sy(lo)} x2={sx(hi)} y2={sy(hi)} stroke="var(--color-muted)" strokeWidth={2} strokeDasharray="5 5" />
      <text x={sx(0.665)} y={sy(0.665) - 10} textAnchor="end" fontSize={12} fill="var(--color-muted)">
        Perfect calibration
      </text>
      <polyline points={pts.map((b) => `${sx(b.meanForecast)},${sy(b.hitRate)}`).join(" ")} fill="none" stroke="var(--color-ink)" strokeWidth={2} />
      {pts.map((b) => (
        <g key={b.low} tabIndex={0} role="img" aria-label={`Forecast ${pct(b.meanForecast)}, happened ${pct(b.hitRate)}, ${b.count} forecasts`}>
          <title>{`Forecast ${pct(b.meanForecast)}, happened ${pct(b.hitRate)}, ${b.count} forecasts`}</title>
          <circle cx={sx(b.meanForecast)} cy={sy(b.hitRate)} r={14} fill="transparent" />
          <circle cx={sx(b.meanForecast)} cy={sy(b.hitRate)} r={4 + 4 * Math.sqrt(b.count / maxN)} fill="var(--color-ink)" stroke="#fff" strokeWidth={2} />
        </g>
      ))}
    </svg>
  );
}

export default function TrackRecord({ report }: { report: BacktestReport }) {
  const beatsCoin = report.brier < report.brierCoinFlip;
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section aria-labelledby="tr-title" className="rounded-2xl border border-line bg-sheet p-5 md:p-6">
        <h2 id="tr-title" className="font-display text-2xl font-bold">
          How accurate has it been?
        </h2>
        <p className="mt-1 max-w-[65ch] text-[15px] text-muted">
          We replayed the desk&apos;s price signals every week from {fmtDate(report.from)} to {fmtDate(report.to)}, using only prices known on each day, and
          checked whether each stock then beat the NIFTY 50 over the next {HORIZON_WEEKS} weeks.
        </p>

        <dl className="mt-5 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl bg-paper p-4">
            <dt className="text-sm text-muted">Brier score (lower is better)</dt>
            <dd className="mt-1 font-display text-3xl font-bold tabular-nums">{report.brier.toFixed(3)}</dd>
            <dd className="text-sm text-muted">Always saying 50% scores {report.brierCoinFlip.toFixed(3)}</dd>
          </div>
          <div className="rounded-xl bg-paper p-4">
            <dt className="text-sm text-muted">Direction right when it leaned</dt>
            <dd className="mt-1 font-display text-3xl font-bold tabular-nums">{pct(report.directionalHitRate)}</dd>
            <dd className="text-sm text-muted">
              Across {report.leaningForecasts} of {report.forecasts} forecasts that left the noise band
            </dd>
          </div>
        </dl>

        <div className="mt-5 max-w-[65ch] space-y-3 text-[15px]">
          <p>
            <b>The honest reading:</b>{" "}
            {beatsCoin
              ? "price signals alone did slightly better than a coin flip, which is about as good as short-term forecasting gets."
              : "price signals alone did no better than a coin flip over this period. Recent winners did not keep winning over the following month."}
          </p>
          <p>
            That is exactly why Boglean pulls every forecast toward 50%, never goes beyond {pct(0.1)} to {pct(0.9)}, and only buys when several kinds of
            evidence (prices, earnings, growth, valuation and news) agree. Because of that shrinking, being wrong cost very little: the score stayed close to
            the coin-flip mark instead of far above it.
          </p>
          <p className="text-sm text-muted">
            Earnings, news and filings are not stored day by day, so they are left out of this replay. Forecasts overlap week to week, so treat the numbers as a
            sanity check rather than proof.
          </p>
        </div>
      </section>

      <section aria-labelledby="rel-heading" className="rounded-2xl border border-line bg-sheet p-5 md:p-6">
        <h2 id="rel-heading" className="font-display text-xl font-bold">
          Forecast vs reality
        </h2>
        <p className="mt-1 mb-4 text-sm text-muted">
          Each dot groups similar forecasts; bigger dots hold more forecasts. A well-calibrated desk sits on the dashed line.
        </p>
        <ReliabilityChart bins={report.bins} />
        <table className="mt-5 w-full text-sm">
          <caption className="sr-only">Calibration table: forecast range, average forecast, how often it happened, and number of forecasts</caption>
          <thead>
            <tr className="border-b border-line text-left text-muted">
              <th scope="col" className="pb-2 font-medium">
                Forecast range
              </th>
              <th scope="col" className="pb-2 text-right font-medium">
                Average forecast
              </th>
              <th scope="col" className="pb-2 text-right font-medium">
                Happened
              </th>
              <th scope="col" className="pb-2 text-right font-medium">
                Forecasts
              </th>
            </tr>
          </thead>
          <tbody>
            {report.bins.map((b) => (
              <tr key={b.low} className="border-b border-line/70">
                <th scope="row" className="py-1.5 text-left font-medium">
                  {b.low === 0 ? `Below ${pct(b.high)}` : b.high === 1 ? `${pct(b.low)} and above` : `${pct(b.low)} to ${pct(b.high)}`}
                </th>
                <td className="py-1.5 text-right tabular-nums">{pct(b.meanForecast)}</td>
                <td className="py-1.5 text-right tabular-nums">{pct(b.hitRate)}</td>
                <td className="py-1.5 text-right tabular-nums">{b.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
