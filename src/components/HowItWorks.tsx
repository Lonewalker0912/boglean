"use client";

import { PORTFOLIO_RULES } from "@/lib/config";
import { pct } from "./ui";

export type ViewId = "desk" | "portfolio" | "track" | "how" | "shock";

const REQUIREMENTS: { need: string; how: string; view: ViewId; where: string }[] = [
  {
    need: "Researches live Indian market data",
    how: "Prices, results, ratios and news for 16 NSE companies, plus NSE filings, pulled into a dated snapshot. See any company's Evidence tab.",
    view: "desk",
    where: "Research desk",
  },
  {
    need: "Debates with three or more agents and a judge",
    how: "A bull, a bear and a skeptic argue from the same evidence; a judge pools their views. See the Debate tab.",
    view: "desk",
    where: "Research desk",
  },
  {
    need: "Forecasts with probabilities",
    how: "Each company gets a calibrated chance of beating the NIFTY 50 in 4 weeks, checked against a year of history.",
    view: "track",
    where: "Track record",
  },
  {
    need: "Cites every claim",
    how: "Every claim quotes its source word for word. Code checks the quote and every number, and drops claims that fail. See the Evidence tab.",
    view: "desk",
    where: "Research desk",
  },
  {
    need: "Rejects manipulation",
    how: "A firewall blocks prompt injections, unconfirmed allegations and coordinated hype before any model sees them.",
    view: "shock",
    where: "Test it live",
  },
  {
    need: "Manages risk",
    how: `A paper portfolio with at most ${pct(PORTFOLIO_RULES.maxPosition)} per stock, ${pct(PORTFOLIO_RULES.maxSector)} per sector, ${pct(PORTFOLIO_RULES.minCash)} cash, and four stress tests.`,
    view: "portfolio",
    where: "Portfolio",
  },
  {
    need: "Explains simply",
    how: "Plain-language explanations in English and Hindi, read aloud on request. See the Plain words tab.",
    view: "desk",
    where: "Research desk",
  },
  {
    need: "Stays within guardrails",
    how: "Paper trading only, education framing on every explanation, and forecasts never beyond 10% to 90%.",
    view: "portfolio",
    where: "Portfolio",
  },
];

/** The problem statement's eight requirements, each linked to where it can be seen. */
export default function HowItWorks({ go }: { go: (v: ViewId) => void }) {
  return (
    <section aria-labelledby="how-title" className="rounded-2xl border border-line bg-sheet p-5 md:p-6">
      <h2 id="how-title" className="font-display text-2xl font-bold">
        How it meets the brief
      </h2>
      <p className="mt-1 max-w-[65ch] text-[15px] text-muted">The eight requirements of the problem statement, and where to see each one working.</p>
      <ol className="mt-5 divide-y divide-line">
        {REQUIREMENTS.map((r, i) => (
          <li key={r.need} className="grid gap-x-4 gap-y-1 py-3 md:grid-cols-[2rem_minmax(0,16rem)_minmax(0,1fr)_auto] md:items-baseline">
            <span aria-hidden="true" className="font-display font-bold text-muted tabular-nums">
              {i + 1}
            </span>
            <h3 className="font-semibold">{r.need}</h3>
            <p className="text-[15px]">{r.how}</p>
            <button
              type="button"
              onClick={() => go(r.view)}
              className="justify-self-start text-sm font-medium underline underline-offset-2 md:justify-self-end"
            >
              Open {r.where}
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
