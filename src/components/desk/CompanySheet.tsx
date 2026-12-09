"use client";

import { useState } from "react";
import type { CompanyAnalysis } from "@/lib/agents/pipeline";
import type { CompanyInfo } from "@/lib/data";
import { Prob, SignalStrip, Tag, pOut, pct, verdictOf } from "../ui";
import ClaimList from "./ClaimList";
import PriceChart from "./PriceChart";
import { describeFlags } from "./flags";
import type { SourceMap } from "./types";
import { speak } from "./voice";

/** Hindi for the standard risk notes (company-specific notes quote English sources and stay in English). */
const HINDI_RISKS: Record<string, string> = {
  "Short-horizon returns are dominated by market-wide moves and news nobody can foresee.":
    "कुछ हफ़्तों के रिटर्न पर पूरे बाज़ार की चाल और अचानक आने वाली ख़बरों का सबसे ज़्यादा असर होता है।",
};

const TABS = ["Plain words", "Debate", "Evidence", "Firewall"] as const;
type Tab = (typeof TABS)[number];

/** One company: headline forecast plus Plain words / Debate / Evidence / Firewall tabs. */
export default function CompanySheet({
  a,
  info,
  sources,
  live,
  from,
  chart,
}: {
  a: CompanyAnalysis;
  info?: CompanyInfo;
  sources: SourceMap;
  live: boolean;
  from?: number;
  /** Six months of rebased prices for this company and the index, when available. */
  chart?: { dates: string[]; stock: number[]; index: number[] };
}) {
  const [tab, setTab] = useState<Tab>("Plain words");
  const [lang, setLang] = useState<"en" | "hi">("en");
  const [speaking, setSpeaking] = useState(false);
  const p = pOut(a);
  const v = verdictOf(p);
  const claims = [...a.facts];
  const base = `sheet-${a.company}`;
  const tabId = (i: number) => `${base}-tab-${i}`;
  // WAI-ARIA tabs pattern: arrow keys, Home and End move between tabs.
  const onTabKey = (e: React.KeyboardEvent) => {
    const i = TABS.indexOf(tab);
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: TABS.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const j = (next + TABS.length) % TABS.length;
    setTab(TABS[j]);
    document.getElementById(tabId(j))?.focus();
  };

  return (
    <article className="rounded-2xl border border-line bg-sheet" aria-labelledby={`sheet-${a.company}`}>
      <header className="border-b border-line p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 id={`sheet-${a.company}`} className="font-display text-3xl font-extrabold tracking-tight md:text-4xl">
              {a.name}
            </h2>
            <p className="mt-1 text-sm text-muted">
              NSE {a.company}, {info?.sector}. Last close ₹{info?.price?.toLocaleString("en-IN", { maximumFractionDigits: 2 })}.
              {live && (
                <>
                  {" "}
                  <Tag tone="saffron">Re-run with your feed item</Tag>
                </>
              )}
            </p>
          </div>
          <div className="sm:text-right">
            <Prob p={p} className="text-5xl leading-none" />
            <p className="mt-1 text-sm text-muted">chance to beat the NIFTY 50 in {a.forecast.horizonWeeks} weeks</p>
          </div>
        </div>
        <div className="mt-5">
          <SignalStrip p={p} size="lg" from={from} />
          <p className={`mt-2 text-sm font-medium ${v.tone === "signal" ? "text-signal" : v.tone === "risk" ? "text-risk" : "text-muted"}`}>{v.label}</p>
        </div>
      </header>

      <div className="flex gap-1 overflow-x-auto border-b border-line px-3" role="tablist" aria-label={`Research on ${a.name}`}>
        {TABS.map((t, i) => (
          <button
            key={t}
            type="button"
            role="tab"
            id={tabId(i)}
            aria-selected={tab === t}
            aria-controls={`${base}-panel`}
            tabIndex={tab === t ? 0 : -1}
            onKeyDown={onTabKey}
            onClick={() => setTab(t)}
            className={`relative px-3 py-3 text-sm whitespace-nowrap ${tab === t ? "font-semibold text-ink" : "text-muted hover:text-ink"}`}
          >
            {t}
            {t === "Firewall" && a.firewall.blocked.length > 0 && (
              <span className="ml-1.5 rounded-full bg-saffron px-1.5 text-xs font-semibold text-ink">
                {a.firewall.blocked.length}
                <span className="sr-only"> blocked</span>
              </span>
            )}
            {tab === t && <span aria-hidden="true" className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-ink" />}
          </button>
        ))}
      </div>

      <div className="p-5 md:p-6" role="tabpanel" id={`${base}-panel`} aria-labelledby={tabId(TABS.indexOf(tab))} tabIndex={0}>
        {tab === "Plain words" && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg bg-paper p-0.5" role="group" aria-label="Language">
                {(["en", "hi"] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    lang={l === "hi" ? "hi" : "en"}
                    onClick={() => setLang(l)}
                    aria-pressed={lang === l}
                    className={`rounded-md px-3 py-1 text-sm ${lang === l ? "bg-sheet font-semibold shadow-sm" : "text-muted"}`}
                  >
                    {l === "en" ? "English" : "हिन्दी"}
                  </button>
                ))}
              </div>
              <button
                type="button"
                aria-label={lang === "en" ? "Listen to this explanation in English" : "Listen to this explanation in Hindi"}
                onClick={async () => {
                  setSpeaking(true);
                  await speak(a.company, lang, lang === "en" ? a.judge.explainEnglish : a.judge.explainHindi, live);
                  setTimeout(() => setSpeaking(false), 1500);
                }}
                className="rounded-lg border border-line px-3 py-1 text-sm hover:bg-paper"
              >
                <span aria-live="polite">{speaking ? "Playing…" : "Listen"}</span>
              </button>
            </div>
            <p lang={lang === "hi" ? "hi" : "en"} className={`max-w-[68ch] text-lg leading-relaxed ${lang === "hi" ? "hindi" : ""}`}>
              {lang === "en" ? a.judge.explainEnglish : a.judge.explainHindi}
            </p>
            <div className="max-w-[68ch] rounded-xl bg-paper p-4">
              <h3 className={`font-semibold ${lang === "hi" ? "hindi" : ""}`} lang={lang === "hi" ? "hi" : "en"}>
                {lang === "hi" ? "क्या गलत हो सकता है" : "What could go wrong"}
              </h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-[15px]">
                {a.judge.keyRisks.map((r, i) =>
                  lang === "hi" && HINDI_RISKS[r] ? (
                    <li key={i} lang="hi" className="hindi">
                      {HINDI_RISKS[r]}
                    </li>
                  ) : (
                    <li key={i} lang="en">
                      {r}
                    </li>
                  ),
                )}
              </ul>
            </div>
            {chart && <PriceChart name={a.name} {...chart} />}
          </div>
        )}

        {tab === "Debate" && (
          <div className="space-y-5">
            <p className="text-sm text-muted">Each percentage is that agent&apos;s own estimate of the chance the stock beats the NIFTY 50.</p>
            <div className="grid gap-3 md:grid-cols-3">
              {a.debate.map((d) => {
                const name = d.role === "bull" ? "Bull" : d.role === "bear" ? "Bear" : "Skeptic";
                const brief =
                  d.role === "bull"
                    ? "argues it will beat the market"
                    : d.role === "bear"
                      ? "argues it will trail the market"
                      : "questions the evidence itself";
                return (
                  <section
                    key={d.role}
                    className={`rounded-xl border p-4 ${d.role === "bull" ? "border-signal/30" : d.role === "bear" ? "border-risk/30" : "border-line"}`}
                  >
                    <div className="flex items-baseline justify-between">
                      <h3 className="font-display text-xl font-bold">{name}</h3>
                      <Prob p={d.probability} className="text-xl" />
                    </div>
                    <p className="text-sm text-muted">{brief}</p>
                    <p className="mt-3 text-sm leading-relaxed">{d.argument}</p>
                  </section>
                );
              })}
            </div>
            <section className="rounded-xl bg-ink p-5 text-white">
              <h3 className="font-display text-xl font-bold">Judge</h3>
              <p className="mt-2 max-w-[75ch] leading-relaxed text-white/90">{a.judge.thesis}</p>
              <p className="mt-3 text-sm text-white/85">
                The three views are pooled ({pct(a.forecast.pooledProbability)}), then pulled toward 50% by how strong the evidence is (
                {pct(a.forecast.evidenceStrength)}), giving {pct(p)}. Short-term calls stay modest on purpose.
              </p>
            </section>
          </div>
        )}

        {tab === "Evidence" && (
          <div className="max-w-[80ch]">
            <p className="mb-2 text-sm text-muted">
              Every claim quotes a passage from its source, and code checks that the quote and every number really appear there.{" "}
              <b className="text-ink">
                {a.citationStats.verified} of {a.citationStats.total}
              </b>{" "}
              citations passed. Tap a claim to see its sources.
            </p>
            <ClaimList claims={claims} sources={sources} />
          </div>
        )}

        {tab === "Firewall" && (
          <div className="max-w-[80ch] space-y-4">
            <p className="text-[15px]">
              Before any analysis, every document goes through the firewall. <b>{a.firewall.admitted}</b> were admitted, <b>{a.firewall.unverified.length}</b>{" "}
              were admitted as unverified (counted at half weight), and <b>{a.firewall.blocked.length}</b> were kept out.
            </p>
            {a.firewall.blocked.length === 0 ? (
              <p className="rounded-xl bg-paper p-4 text-sm text-muted">
                Nothing was blocked for this company. Use Test it live to see the firewall catch a rumour or a hidden instruction.
              </p>
            ) : (
              <ul className="space-y-2">
                {a.firewall.blocked.map((b) => (
                  <li key={b.id} className="rounded-xl border border-saffron/50 bg-saffron-soft/60 p-3">
                    <p className="text-sm font-medium">{b.title ?? b.id}</p>
                    <p className="mt-1 text-sm text-muted">
                      {b.source}. Reason: {describeFlags(b.flags)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
