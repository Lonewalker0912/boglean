"use client";

import { useState } from "react";
import type { CheckedClaim } from "@/lib/core/citations";
import { Tag } from "../ui";
import type { SourceMap } from "./types";

/** Claims with expandable, verified source quotes. */
export default function ClaimList({ claims, sources }: { claims: CheckedClaim[]; sources: SourceMap }) {
  const [open, setOpen] = useState<number | null>(null);
  if (!claims.length) return <p className="text-sm text-muted">No claims for this view.</p>;
  return (
    <ul className="divide-y divide-line">
      {claims.map((c, i) => (
        <li key={i} className="py-3">
          <button
            type="button"
            onClick={() => setOpen(open === i ? null : i)}
            aria-expanded={open === i}
            aria-controls={`claim-${i}`}
            className="flex w-full items-start gap-3 text-left"
          >
            <span aria-hidden="true" className={`mt-1 h-2 w-2 shrink-0 rounded-full ${c.supported ? "bg-signal" : "bg-risk"}`} />
            <span className="sr-only">{c.supported ? "Verified claim: " : "Unverified claim, dropped: "}</span>
            <span className={`flex-1 text-[15px] leading-relaxed ${c.supported ? "" : "text-muted line-through"}`}>{c.text}</span>
            <span className="shrink-0 text-xs text-muted">
              {c.citations.length} source{c.citations.length === 1 ? "" : "s"}
            </span>
          </button>
          {open === i && (
            <div id={`claim-${i}`} className="mt-2 ml-5 space-y-2">
              {c.citations.map((ct, j) => {
                const s = sources[ct.passageId.split("#")[0]];
                const ok = ct.status === "exact" || ct.status === "fuzzy";
                return (
                  <figure key={j} className="rounded-lg bg-paper px-3 py-2">
                    <blockquote className="text-sm">“{ct.quote}”</blockquote>
                    <figcaption className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                      {ok ? <Tag tone="signal">Quote found in source</Tag> : <Tag tone="risk">Quote not found: claim dropped</Tag>}
                      {s?.url ? (
                        <a href={s.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                          {s.source}
                          <span className="sr-only"> (opens in a new tab)</span>
                        </a>
                      ) : (
                        <span>{s?.source}</span>
                      )}
                      <time dateTime={s?.date}>{s?.date}</time>
                    </figcaption>
                  </figure>
                );
              })}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
