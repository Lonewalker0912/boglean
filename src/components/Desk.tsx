"use client";

import type { CompanyAnalysis } from "@/lib/agents/pipeline";
import type { CompanyInfo } from "@/lib/data";
import type { PriceHistory } from "@/lib/clientData";
import CompanyList from "./desk/CompanyList";
import CompanySheet from "./desk/CompanySheet";
import { pOut } from "./ui";

export { describeFlags } from "./desk/flags";
import type { SourceMap } from "./desk/types";

export type { SourceMap };

export default function Desk({
  analyses,
  info,
  sources,
  live,
  previous,
  selected,
  onSelect,
  history,
}: {
  analyses: Record<string, CompanyAnalysis>;
  info: (s: string) => CompanyInfo | undefined;
  sources: SourceMap;
  live: Record<string, CompanyAnalysis>;
  previous: Record<string, number>;
  selected?: string;
  onSelect: (s: string) => void;
  history?: PriceHistory;
}) {
  const list = Object.values(analyses).sort((x, y) => pOut(y) - pOut(x));
  const sel = selected ? analyses[selected] : list[0];
  const choose = (s: string) => {
    onSelect(s);
    // On narrow screens the sheet sits below the list: bring it into view.
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      requestAnimationFrame(() =>
        document
          .getElementById("company-sheet")
          ?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }),
      );
    }
  };
  if (!list.length)
    return (
      <p role="status" className="text-muted">
        No research yet. Run the analysis script to populate the desk.
      </p>
    );
  return (
    <div className="grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
      <CompanyList list={list} selected={sel?.company} onSelect={choose} info={info} live={live} />
      {sel && (
        <div id="company-sheet" className="scroll-mt-4 md:scroll-mt-24">
          <CompanySheet
            key={sel.company + (live[sel.company] ? "-live" : "")}
            a={sel}
            info={info(sel.company)}
            sources={sources}
            live={Boolean(live[sel.company])}
            from={previous[sel.company]}
            chart={history?.stocks[sel.company] ? { dates: history.dates, index: history.index, stock: history.stocks[sel.company] } : undefined}
          />
        </div>
      )}
    </div>
  );
}
