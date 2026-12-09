"use client";

import type { Portfolio } from "@/lib/core/portfolio";
import type { Results } from "@/lib/results";
import { PORTFOLIO_RULES as RULES } from "@/lib/config";
import { Prob, Tag, pct } from "./ui";

const LIMIT = RULES.maxStressLoss;
const SHADES = ["#14213d", "#2b3d63", "#43598a", "#5f77a8", "#7f94c0", "#a3b3d6", "#c3cfe6", "#dbe3f1", "#9aa7bf", "#6e7d99"];

function AllocationBar({ p }: { p: Portfolio }) {
  return (
    <div>
      <div
        className="flex h-10 w-full overflow-hidden rounded-xl border border-line"
        role="img"
        aria-label={`Allocation: ${p.positions.map((x) => `${x.company} ${pct(x.weight, 1)}`).join(", ")}, cash ${pct(p.cash, 1)}`}
      >
        {p.positions.map((x, i) => (
          <div
            key={x.company}
            title={`${x.company}: ${pct(x.weight, 1)}`}
            style={{ width: `${x.weight * 100}%`, background: SHADES[i % SHADES.length] }}
            className="flex items-center justify-center text-[11px] font-medium text-white"
          >
            {x.weight >= 0.095 ? x.company : ""}
          </div>
        ))}
        <div className="noise-band flex flex-1 items-center justify-center bg-paper text-xs font-medium text-muted">Cash {pct(p.cash)}</div>
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-hidden="true">
        {p.positions.map((x, i) => (
          <li key={x.company} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: SHADES[i % SHADES.length] }} />
            {x.company} {pct(x.weight, 1)}
          </li>
        ))}
      </ul>
    </div>
  );
}

function StressBars({ p }: { p: Portfolio }) {
  const max = 0.2;
  return (
    <ul className="space-y-3" aria-label="Loss in each stress scenario">
      {p.stress.map((s) => (
        <li key={s.scenario}>
          <div className="flex justify-between text-sm">
            <span>{s.scenario}</span>
            <span className="font-medium text-risk tabular-nums">
              <span className="sr-only">loss of </span>−{pct(s.loss, 1)}
              {s.loss > LIMIT ? <span className="sr-only">, over the limit</span> : null}
            </span>
          </div>
          <div className="relative mt-1 h-2 rounded-full bg-paper" aria-hidden="true">
            <div className="absolute inset-y-0 left-0 rounded-full bg-risk/70" style={{ width: `${(Math.min(s.loss, max) / max) * 100}%` }} />
            <div className="absolute inset-y-[-4px] w-0.5 bg-ink" style={{ left: `${(LIMIT / max) * 100}%` }} title={`${pct(LIMIT)} loss limit`} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function PortfolioPanel({ base, live, lookback }: { base: Portfolio; live: Portfolio | null; lookback: Results["lookback"] }) {
  const p = live ?? base;
  const before = new Map(base.positions.map((x) => [x.company, x.weight]));
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <section aria-labelledby="pf-title" className="rounded-2xl border border-line bg-sheet p-5 md:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="pf-title" className="font-display text-2xl font-bold">
            Paper portfolio
          </h2>
          {live ? <Tag tone="saffron">Updated by your feed item</Tag> : <Tag tone="plain">Simulated money only</Tag>}
        </div>
        <p className="mt-1 max-w-[70ch] text-[15px] text-muted">
          Built from the desk&apos;s forecasts. It only buys where the edge is clear, sizes each stock by edge and volatility, and keeps the rest in cash.
        </p>
        <div className="mt-5">
          <AllocationBar p={p} />
        </div>

        <table className="mt-6 w-full text-[15px]">
          <caption className="sr-only">Positions in the paper portfolio, with each stock&apos;s chance to beat the market and its weight</caption>
          <thead>
            <tr className="border-b border-line text-left text-sm text-muted">
              <th scope="col" className="pb-2 font-medium">
                Stock
              </th>
              <th scope="col" className="hidden pb-2 font-medium sm:table-cell">
                Sector
              </th>
              <th scope="col" className="pb-2 text-right font-medium">
                Chance to beat
              </th>
              <th scope="col" className="pb-2 text-right font-medium">
                Weight
              </th>
            </tr>
          </thead>
          <tbody>
            {p.positions.map((x) => {
              const b = before.get(x.company);
              const changed = live && Math.abs((b ?? 0) - x.weight) > 0.001;
              return (
                <tr key={x.company} className="border-b border-line/70">
                  <th scope="row" className="py-2 text-left font-medium">
                    {x.company}
                  </th>
                  <td className="hidden py-2 text-muted sm:table-cell">{x.sector}</td>
                  <td className="py-2 text-right">
                    <Prob p={x.probability} />
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    {live && b === undefined && (
                      <span className="mr-2">
                        <Tag tone="saffron">New</Tag>
                      </span>
                    )}
                    {changed && b !== undefined && (
                      <span className="mr-2 text-xs text-muted line-through">
                        <span className="sr-only">was </span>
                        {pct(b, 1)}
                        <span className="sr-only">, now </span>
                      </span>
                    )}
                    {pct(x.weight, 1)}
                  </td>
                </tr>
              );
            })}
            <tr>
              <th scope="row" className="py-2 text-left font-medium">
                Cash
              </th>
              <td className="hidden sm:table-cell">
                <span className="sr-only">No sector</span>
              </td>
              <td>
                <span className="sr-only">Not applicable</span>
              </td>
              <td className="py-2 text-right tabular-nums">{pct(p.cash, 1)}</td>
            </tr>
          </tbody>
        </table>
        {live && base.positions.filter((x) => !p.positions.find((y) => y.company === x.company)).length > 0 && (
          <p className="mt-3 text-sm text-muted">
            Sold after the update:{" "}
            {base.positions
              .filter((x) => !p.positions.find((y) => y.company === x.company))
              .map((x) => x.company)
              .join(", ")}
            .
          </p>
        )}
      </section>

      <div className="space-y-6">
        <section className="rounded-2xl border border-line bg-sheet p-5">
          <h3 className="font-display text-lg font-bold">Stress tests</h3>
          <p className="mb-4 text-sm text-muted">
            How much the portfolio would lose in each scenario. The black line is the {pct(LIMIT)} limit; if any bar crosses it, positions are scaled down.
          </p>
          <StressBars p={p} />
          {p.scaledBy < 1 && <p className="mt-3 text-sm">Positions were scaled to {pct(p.scaledBy)} to stay inside the limit.</p>}
        </section>
        <section className="rounded-2xl border border-line bg-sheet p-5">
          <h3 className="font-display text-lg font-bold">Rules it follows</h3>
          <ul className="mt-2 space-y-1.5 text-[15px]">
            <li>At most {pct(RULES.maxPosition)} in any one stock</li>
            <li>At most {pct(RULES.maxSector)} in any one sector</li>
            <li>At least {pct(RULES.minCash)} always in cash</li>
            <li>Buys only when the chance to beat the market is {pct(0.5 + RULES.minEdge)} or more</li>
            <li>No borrowing, no short selling, paper trades only</li>
          </ul>
        </section>
        {lookback && (
          <section className="rounded-2xl border border-line bg-sheet p-5">
            <h3 className="font-display text-lg font-bold">Look-back check</h3>
            <p className="mt-2 text-[15px]">
              Holding {live ? "the original portfolio's" : "today's"} weights over the last {lookback.days} trading days would have returned{" "}
              <b>{pct(lookback.portfolioReturn, 1)}</b> against <b>{pct(lookback.indexReturn, 1)}</b> for the NIFTY 50, with a worst drop of{" "}
              {pct(lookback.maxDrawdown, 1)} (Sharpe {lookback.sharpe.toFixed(2)}).
            </p>
            <p className="mt-2 text-sm text-muted">This uses today&apos;s picks on past prices, so it is a sanity check, not a track record.</p>
          </section>
        )}
      </div>
    </div>
  );
}
