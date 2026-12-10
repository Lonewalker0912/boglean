"use client";

import { useMemo, useState } from "react";
import type { CompanyAnalysis } from "@/lib/agents/pipeline";
import type { CompanyInfo } from "@/lib/data";
import { SignalStrip, pOut, pct } from "../ui";

/** Sortable list of companies with a sector filter; each row shows its signal strip. */
export default function CompanyList({
  list,
  selected,
  onSelect,
  info,
  live,
}: {
  list: CompanyAnalysis[];
  selected?: string;
  onSelect: (s: string) => void;
  info: (s: string) => CompanyInfo | undefined;
  live: Record<string, unknown>;
}) {
  const [sector, setSector] = useState("All sectors");
  const sectors = useMemo(() => ["All sectors", ...new Set(list.map((a) => info(a.company)?.sector ?? "Other"))], [list, info]);
  const shown = list.filter((a) => sector === "All sectors" || info(a.company)?.sector === sector);
  return (
    <section className="rounded-2xl border border-line bg-sheet" aria-labelledby="company-list-title">
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <h2 id="company-list-title" className="font-display text-lg font-bold whitespace-nowrap">
          Companies{" "}
          <span className="text-sm font-normal text-muted">
            <span className="sr-only">, showing </span>
            {shown.length}
          </span>
        </h2>
        <select
          value={sector}
          onChange={(e) => setSector(e.target.value)}
          className="max-w-[11rem] min-w-0 rounded-lg border border-line bg-paper px-2 py-1 text-sm"
          aria-label="Filter by sector"
        >
          {sectors.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
      <ul className="max-h-[70vh] overflow-y-auto py-1" aria-labelledby="company-list-title">
        {shown.map((a) => {
          const p = pOut(a);
          const isSel = a.company === selected;
          return (
            <li key={a.company}>
              <button
                type="button"
                onClick={() => onSelect(a.company)}
                aria-pressed={isSel}
                className={`grid w-full grid-cols-[1fr_auto] items-center gap-x-3 px-4 py-2.5 text-left transition-colors ${isSel ? "bg-ink text-white" : "hover:bg-paper"}`}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{a.name}</span>
                  <span className={`block text-xs ${isSel ? "text-white/70" : "text-muted"}`}>
                    {a.company}, {info(a.company)?.sector}
                    {live[a.company] ? " (updated live)" : ""}
                  </span>
                </span>
                <span className={`font-display text-lg font-bold tabular-nums ${isSel ? "text-white" : ""}`}>
                  {pct(p)}
                  <span className="sr-only"> chance to beat the market</span>
                </span>
                {/* The percentage above already says what the strip shows. */}
                <span className="col-span-2 mt-1.5" aria-hidden="true">
                  <SignalStrip p={p} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
