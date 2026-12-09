"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { CompanyAnalysis } from "@/lib/agents/pipeline";
import type { Portfolio } from "@/lib/core/portfolio";
import type { CompanyInfo } from "@/lib/data";
import type { Results } from "@/lib/results";
import Desk, { type SourceMap } from "./Desk";
import PortfolioPanel from "./PortfolioPanel";
import ShockLab, { type FeedResult } from "./ShockLab";
import HowItWorks, { type ViewId } from "./HowItWorks";
import TrackRecord from "./TrackRecord";
import type { BacktestReport } from "@/lib/core/backtest";
import { pOut } from "./ui";

type Meta = { asOf: string; index: { symbol: string; name: string }; sources: string[] };
const VIEWS: { id: ViewId; label: string }[] = [
  { id: "desk", label: "Research desk" },
  { id: "portfolio", label: "Portfolio" },
  { id: "track", label: "Track record" },
  { id: "how", label: "How it works" },
  { id: "shock", label: "Test it live" },
];
type View = ViewId;

export default function Dashboard({
  results,
  companies,
  sources,
  meta,
  backtest,
}: {
  results: Results;
  companies: CompanyInfo[];
  sources: SourceMap;
  meta: Meta;
  backtest: BacktestReport;
}) {
  const [view, setView] = useState<View>("desk");
  const [selected, setSelected] = useState<string | undefined>();
  const [live, setLive] = useState<Record<string, CompanyAnalysis>>({});
  const [previous, setPrevious] = useState<Record<string, number>>({});
  const [livePortfolio, setLivePortfolio] = useState<Portfolio | null>(null);

  useEffect(() => {
    const fromHash = () => {
      const h = window.location.hash.slice(1) as View;
      if (VIEWS.some((v) => v.id === h)) setView(h);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);

  const go = useCallback((v: View) => {
    setView(v);
    history.replaceState(null, "", `#${v}`);
    window.scrollTo({ top: 0 });
    // Move keyboard and screen-reader focus to the new view.
    requestAnimationFrame(() => document.getElementById("main")?.focus({ preventScroll: true }));
  }, []);

  const analyses = useMemo(() => ({ ...results.companies, ...live }), [results.companies, live]);
  const info = useCallback((s: string) => companies.find((c) => c.symbol === s), [companies]);
  const list = Object.values(analyses);
  const leaning = list.filter((a) => Math.abs(pOut(a) - 0.5) >= 0.05).length;

  function onResult(r: FeedResult) {
    if (r.portfolio) setLivePortfolio(r.portfolio);
    if (r.action === "reanalysed" && r.analysis) {
      const prev = analyses[r.analysis.company];
      if (prev) setPrevious((p) => ({ ...p, [r.analysis!.company]: pOut(prev) }));
      setLive((l) => ({ ...l, [r.analysis!.company]: r.analysis! }));
    }
    if (r.action === "macro-update" && r.adjustments) {
      const next: Record<string, CompanyAnalysis> = {};
      const prevs: Record<string, number> = {};
      for (const adj of r.adjustments) {
        const a = analyses[adj.company];
        if (!a || Math.abs(adj.after - adj.before) < 0.001) continue;
        prevs[adj.company] = adj.before;
        next[adj.company] = {
          ...a,
          forecast: { ...a.forecast, direction: adj.after >= 0.5 ? "outperform" : "underperform", probability: adj.after >= 0.5 ? adj.after : 1 - adj.after },
          judge: { ...a.judge, keyRisks: [adj.reason, ...a.judge.keyRisks] },
        };
      }
      setPrevious((p) => ({ ...p, ...prevs }));
      setLive((l) => ({ ...l, ...next }));
    }
  }

  const reset = () => {
    setLive({});
    setPrevious({});
    setLivePortfolio(null);
  };
  const hasLive = Object.keys(live).length > 0 || livePortfolio;

  return (
    <div className="min-h-screen">
      <a href="#main" className="skip-link">
        Skip to main content
      </a>
      <header className="sticky top-0 z-20 border-b border-line bg-paper/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-8 gap-y-2 px-4 py-3 md:px-8">
          <a
            href="#desk"
            onClick={(e) => {
              e.preventDefault();
              go("desk");
            }}
            className="flex items-center gap-2.5"
            aria-label="Boglean, go to the research desk"
          >
            <span className="relative block h-7 w-7 rounded-lg bg-ink" aria-hidden="true">
              <span className="noise-band absolute inset-x-1.5 inset-y-1.5 rounded-sm bg-white/90" />
              <span className="absolute top-1/2 left-[62%] h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-signal ring-2 ring-ink" />
            </span>
            <span className="font-display text-xl font-extrabold tracking-tight" aria-hidden="true">
              Boglean
            </span>
          </a>
          <nav className="order-3 -mx-1 flex w-full gap-1 overflow-x-auto px-1 md:order-none md:w-auto" aria-label="Main sections">
            {VIEWS.map((v) => (
              <a
                key={v.id}
                href={`#${v.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  go(v.id);
                }}
                aria-current={view === v.id ? "page" : undefined}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap ${view === v.id ? "bg-ink text-white" : v.id === "shock" ? "bg-saffron-soft text-ink ring-1 ring-saffron hover:bg-saffron/40" : "text-muted hover:bg-line/60 hover:text-ink"}`}
              >
                {v.label}
              </a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-xs text-muted">
            {hasLive && (
              <button type="button" onClick={reset} className="rounded-lg border border-saffron bg-saffron-soft px-2.5 py-1 font-medium text-ink">
                Undo feed changes
              </button>
            )}
            <span>
              Data as of{" "}
              <time dateTime={meta.asOf}>{new Date(meta.asOf).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</time>
            </span>
          </div>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="mx-auto max-w-7xl px-4 py-6 outline-none md:px-8 md:py-8">
        <h1 className="sr-only">{VIEWS.find((v) => v.id === view)?.label}: Boglean</h1>
        <p className="sr-only" role="status" aria-live="polite">
          {hasLive ? "Forecasts now include your feed item." : ""}
        </p>
        {view === "desk" && (
          <section aria-labelledby="hero-title" className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-ink p-5 text-white md:p-6">
            <div>
              <h2 id="hero-title" className="font-display text-2xl font-extrabold tracking-tight md:text-3xl">
                Will these 16 Indian stocks beat the NIFTY 50 next month?
              </h2>
              <p className="mt-1 text-[15px] text-white/85">{leaning} show a real lean. Every claim is sourced, and rumours are blocked.</p>
            </div>
            <a
              href="#shock"
              onClick={(e) => {
                e.preventDefault();
                go("shock");
              }}
              className="rounded-xl bg-saffron px-5 py-3 font-semibold text-ink hover:brightness-95"
            >
              Test it live: add fake news or a rate hike
            </a>
          </section>
        )}

        {view === "desk" && (
          <Desk analyses={analyses} info={info} sources={sources} live={live} previous={previous} selected={selected} onSelect={setSelected} />
        )}
        {view === "portfolio" && <PortfolioPanel base={results.portfolio} live={livePortfolio} lookback={results.lookback} />}
        {view === "track" && <TrackRecord report={backtest} />}
        {view === "how" && <HowItWorks go={go} />}
        {view === "shock" && (
          <ShockLab
            companies={companies}
            onResult={onResult}
            onOpenCompany={(s) => {
              setSelected(s);
              go("desk");
            }}
            onOpenPortfolio={() => go("portfolio")}
          />
        )}
      </main>

      <footer className="border-t border-line" aria-label="Disclaimer and data sources">
        <div className="mx-auto max-w-7xl space-y-2 px-4 py-6 text-sm text-muted md:px-8">
          <p className="max-w-[90ch] text-ink">
            Boglean is for learning, not investment advice. It is not a SEBI-registered adviser. All trades are simulated, forecasts are often wrong, and no
            returns are promised.
          </p>
          <p className="max-w-[90ch]">Data: {meta.sources.join("; ")}. Built for promptwaves 2026.</p>
        </div>
      </footer>
    </div>
  );
}
