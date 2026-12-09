"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { CompanyAnalysis } from "@/lib/agents/pipeline";
import type { Portfolio } from "@/lib/core/portfolio";
import type { CompanyInfo } from "@/lib/data";
import type { Results } from "@/lib/results";
import Desk, { type SourceMap } from "./Desk";
import PortfolioPanel from "./PortfolioPanel";
import ShockLab, { type FeedResult } from "./ShockLab";
import { SignalStrip, pOut } from "./ui";

type Meta = { asOf: string; index: { symbol: string; name: string }; sources: string[] };
const VIEWS = [
  { id: "desk", label: "Research desk" },
  { id: "portfolio", label: "Portfolio" },
  { id: "shock", label: "Shock test" },
] as const;
type View = (typeof VIEWS)[number]["id"];

export default function Dashboard({ results, companies, sources, meta }: { results: Results; companies: CompanyInfo[]; sources: SourceMap; meta: Meta }) {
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

  const reset = () => { setLive({}); setPrevious({}); setLivePortfolio(null); };
  const hasLive = Object.keys(live).length > 0 || livePortfolio;

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-line bg-paper/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-8 gap-y-2 px-4 py-3 md:px-8">
          <a href="#desk" onClick={(e) => { e.preventDefault(); go("desk"); }} className="flex items-center gap-2.5">
            <span className="relative block h-7 w-7 rounded-lg bg-ink" aria-hidden>
              <span className="noise-band absolute inset-x-1.5 inset-y-1.5 rounded-sm bg-white/90" />
              <span className="absolute top-1/2 left-[62%] h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-signal ring-2 ring-ink" />
            </span>
            <span className="font-display text-xl font-extrabold tracking-tight">Boglean</span>
          </a>
          <nav className="order-3 flex w-full gap-1 md:order-none md:w-auto" aria-label="Main">
            {VIEWS.map((v) => (
              <a
                key={v.id}
                href={`#${v.id}`}
                onClick={(e) => { e.preventDefault(); go(v.id); }}
                aria-current={view === v.id ? "page" : undefined}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium ${view === v.id ? "bg-ink text-white" : "text-muted hover:bg-line/60 hover:text-ink"}`}
              >
                {v.label}
              </a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-xs text-muted">
            {hasLive && <button onClick={reset} className="rounded-lg border border-saffron bg-saffron-soft px-2.5 py-1 font-medium text-ink">Undo feed changes</button>}
            <span>Data as of {new Date(meta.asOf).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 md:px-8 md:py-8">
        {view === "desk" && (
          <section className="mb-6 grid items-end gap-6 md:grid-cols-[minmax(0,1fr)_320px]">
            <div>
              <h1 className="font-display text-3xl leading-tight font-extrabold tracking-tight md:text-[2.6rem]">
                Which big Indian stocks are likely to beat the market next month, and how sure can anyone be?
              </h1>
              <p className="mt-3 max-w-[70ch] text-[15px] text-muted">
                Each company is researched from filings, results, prices and news, argued over by a bull, a bear and a skeptic, and given a probability.
                Every claim links to its source, and rumours and planted instructions are filtered out before any analysis. {leaning} of {list.length} companies
                show a real lean; the rest are too close to call.
              </p>
            </div>
            <figure className="rounded-2xl border border-line bg-sheet p-4">
              <SignalStrip p={0.6} size="lg" />
              <figcaption className="mt-2 text-sm text-muted">
                How to read a forecast: the dot is the chance of beating the NIFTY 50 over 4 weeks. Inside the hatched band it is too close to call.
              </figcaption>
            </figure>
          </section>
        )}

        {view === "desk" && (
          <Desk analyses={analyses} info={info} sources={sources} live={live} previous={previous} selected={selected} onSelect={setSelected} />
        )}
        {view === "portfolio" && <PortfolioPanel base={results.portfolio} live={livePortfolio} lookback={results.lookback} />}
        {view === "shock" && (
          <ShockLab
            companies={companies}
            onResult={onResult}
            onOpenCompany={(s) => { setSelected(s); go("desk"); }}
            onOpenPortfolio={() => go("portfolio")}
          />
        )}
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto max-w-7xl space-y-2 px-4 py-6 text-sm text-muted md:px-8">
          <p className="max-w-[90ch] text-ink">
            Boglean is for learning, not investment advice. It is not a SEBI-registered adviser. All trades are simulated, forecasts are often wrong, and no returns are promised.
          </p>
          <p className="max-w-[90ch]">Data: {meta.sources.join("; ")}. Built for promptwaves 2026.</p>
        </div>
      </footer>
    </div>
  );
}
