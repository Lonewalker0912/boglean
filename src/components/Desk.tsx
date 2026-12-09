"use client";

import { useMemo, useState } from "react";
import type { CompanyAnalysis } from "@/lib/agents/pipeline";
import type { CheckedClaim } from "@/lib/core/citations";
import type { CompanyInfo } from "@/lib/data";
import { Prob, SignalStrip, Tag, pOut, pct, verdictOf } from "./ui";

export type SourceMap = Record<string, { source: string; url?: string; title?: string; date: string; type: string }>;

// ---------- Voice ----------

function browserSpeak(text: string, lang: "en-IN" | "hi-IN") {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  const v = window.speechSynthesis.getVoices().find((x) => x.lang === lang);
  if (v) u.voice = v;
  window.speechSynthesis.speak(u);
}
const audioCache = new Map<string, string>();
let current: HTMLAudioElement | null = null;

async function speak(company: string, lang: "en" | "hi", text: string, live: boolean) {
  current?.pause();
  if (typeof window !== "undefined") window.speechSynthesis?.cancel();
  if (!live) {
    const id = `${company}:${lang}`;
    try {
      let url = audioCache.get(id);
      if (!url) {
        const r = await fetch("/api/tts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ company, lang }) });
        if (!r.ok) throw new Error(String(r.status));
        url = URL.createObjectURL(await r.blob());
        audioCache.set(id, url);
      }
      current = new Audio(url);
      await current.play();
      return;
    } catch {
      /* fall back to the browser voice */
    }
  }
  browserSpeak(text, lang === "hi" ? "hi-IN" : "en-IN");
}

// ---------- Company list ----------

function CompanyList({
  list, selected, onSelect, info, live,
}: { list: CompanyAnalysis[]; selected?: string; onSelect: (s: string) => void; info: (s: string) => CompanyInfo | undefined; live: Record<string, unknown> }) {
  const [sector, setSector] = useState("All sectors");
  const sectors = useMemo(() => ["All sectors", ...new Set(list.map((a) => info(a.company)?.sector ?? "Other"))], [list, info]);
  const shown = list.filter((a) => sector === "All sectors" || info(a.company)?.sector === sector);
  return (
    <section className="rounded-2xl border border-line bg-sheet" aria-labelledby="company-list-title">
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <h2 id="company-list-title" className="font-display text-lg font-bold">Companies <span className="text-sm font-normal text-muted"><span className="sr-only">, showing </span>{shown.length}</span></h2>
        <select value={sector} onChange={(e) => setSector(e.target.value)} className="rounded-lg border border-line bg-paper px-2 py-1 text-sm" aria-label="Filter by sector">
          {sectors.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>
      <ul className="max-h-[70vh] overflow-y-auto py-1">
        {shown.map((a) => {
          const p = pOut(a);
          const isSel = a.company === selected;
          return (
            <li key={a.company}>
              <button
                type="button"
                onClick={() => onSelect(a.company)}
                aria-pressed={isSel}
                aria-label={`${a.name}, ${info(a.company)?.sector ?? ""}: ${pct(p)} chance to beat the market${live[a.company] ? ", updated live" : ""}`}
                className={`grid w-full grid-cols-[1fr_auto] items-center gap-x-3 px-4 py-2.5 text-left transition-colors ${isSel ? "bg-ink text-white" : "hover:bg-paper"}`}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{a.name}</span>
                  <span className={`block text-xs ${isSel ? "text-white/70" : "text-muted"}`}>
                    {a.company}, {info(a.company)?.sector}
                    {live[a.company] ? " (updated live)" : ""}
                  </span>
                </span>
                <span className={`font-display text-lg font-bold tabular-nums ${isSel ? "text-white" : ""}`}>{pct(p)}</span>
                <span className="col-span-2 mt-1.5"><SignalStrip p={p} /></span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ---------- Company sheet ----------

function ClaimList({ claims, sources }: { claims: CheckedClaim[]; sources: SourceMap }) {
  const [open, setOpen] = useState<number | null>(null);
  if (!claims.length) return <p className="text-sm text-muted">No claims for this view.</p>;
  return (
    <ul className="divide-y divide-line">
      {claims.map((c, i) => (
        <li key={i} className="py-3">
          <button type="button" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i} aria-controls={`claim-${i}`} className="flex w-full items-start gap-3 text-left">
            <span aria-hidden="true" className={`mt-1 h-2 w-2 shrink-0 rounded-full ${c.supported ? "bg-signal" : "bg-risk"}`} />
            <span className="sr-only">{c.supported ? "Verified claim: " : "Unverified claim, dropped: "}</span>
            <span className={`flex-1 text-[15px] leading-relaxed ${c.supported ? "" : "text-muted line-through"}`}>{c.text}</span>
            <span className="shrink-0 text-xs text-muted">{c.citations.length} source{c.citations.length === 1 ? "" : "s"}</span>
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
                      {s?.url ? <a href={s.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">{s.source}<span className="sr-only"> (opens in a new tab)</span></a> : <span>{s?.source}</span>}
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

const TABS = ["Plain words", "Debate", "Evidence", "Firewall"] as const;
type Tab = (typeof TABS)[number];

function CompanySheet({ a, info, sources, live, from }: { a: CompanyAnalysis; info?: CompanyInfo; sources: SourceMap; live: boolean; from?: number }) {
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
            <h2 id={`sheet-${a.company}`} className="font-display text-3xl font-extrabold tracking-tight md:text-4xl">{a.name}</h2>
            <p className="mt-1 text-sm text-muted">
              NSE {a.company}, {info?.sector}. Last close ₹{info?.price?.toLocaleString("en-IN", { maximumFractionDigits: 2 })}.
              {live && <> <Tag tone="saffron">Re-run with your feed item</Tag></>}
            </p>
          </div>
          <div className="text-right">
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
            {t === "Firewall" && a.firewall.blocked.length > 0 && <span className="ml-1.5 rounded-full bg-saffron px-1.5 text-xs font-semibold text-ink">{a.firewall.blocked.length}<span className="sr-only"> blocked</span></span>}
            {tab === t && <span aria-hidden="true" className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-ink" />}
          </button>
        ))}
      </div>

      <div className="p-5 md:p-6" role="tabpanel" id={`${base}-panel`} aria-labelledby={tabId(TABS.indexOf(tab))} tabIndex={0}>
        {tab === "Plain words" && (
          <div className="max-w-[68ch] space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg bg-paper p-0.5" role="group" aria-label="Language">
                {(["en", "hi"] as const).map((l) => (
                  <button key={l} type="button" lang={l === "hi" ? "hi" : "en"} onClick={() => setLang(l)} aria-pressed={lang === l} className={`rounded-md px-3 py-1 text-sm ${lang === l ? "bg-sheet font-semibold shadow-sm" : "text-muted"}`}>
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
            <p lang={lang === "hi" ? "hi" : "en"} className={`text-lg leading-relaxed ${lang === "hi" ? "hindi" : ""}`}>
              {lang === "en" ? a.judge.explainEnglish : a.judge.explainHindi}
            </p>
            <div className="rounded-xl bg-paper p-4">
              <h3 className="font-semibold">What could go wrong</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-[15px]">
                {a.judge.keyRisks.map((r, i) => <li key={i}>{r}</li>)}
              </ul>
            </div>
          </div>
        )}

        {tab === "Debate" && (
          <div className="space-y-5">
            <div className="grid gap-3 md:grid-cols-3">
              {a.debate.map((d) => {
                const name = d.role === "bull" ? "Bull" : d.role === "bear" ? "Bear" : "Skeptic";
                const brief = d.role === "bull" ? "argues it will beat the market" : d.role === "bear" ? "argues it will trail the market" : "questions the evidence itself";
                return (
                  <section key={d.role} className={`rounded-xl border p-4 ${d.role === "bull" ? "border-signal/30" : d.role === "bear" ? "border-risk/30" : "border-line"}`}>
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
                The three views are pooled ({pct(a.forecast.pooledProbability)}), then pulled toward 50% by how strong the evidence is
                ({pct(a.forecast.evidenceStrength)}), giving {pct(p)}. Short-term calls stay modest on purpose.
              </p>
            </section>
          </div>
        )}

        {tab === "Evidence" && (
          <div className="max-w-[80ch]">
            <p className="mb-2 text-sm text-muted">
              Every claim quotes a passage from its source, and code checks that the quote and every number really appear there.{" "}
              <b className="text-ink">{a.citationStats.verified} of {a.citationStats.total}</b> citations passed. Tap a claim to see its sources.
            </p>
            <ClaimList claims={claims} sources={sources} />
          </div>
        )}

        {tab === "Firewall" && (
          <div className="max-w-[80ch] space-y-4">
            <p className="text-[15px]">
              Before any analysis, every document goes through the firewall. <b>{a.firewall.admitted}</b> were admitted,{" "}
              <b>{a.firewall.unverified.length}</b> were admitted as unverified (counted at half weight), and <b>{a.firewall.blocked.length}</b> were kept out.
            </p>
            {a.firewall.blocked.length === 0 ? (
              <p className="rounded-xl bg-paper p-4 text-sm text-muted">Nothing was blocked for this company. Use Test it live to see the firewall catch a rumour or a hidden instruction.</p>
            ) : (
              <ul className="space-y-2">
                {a.firewall.blocked.map((b) => (
                  <li key={b.id} className="rounded-xl border border-saffron/50 bg-saffron-soft/60 p-3">
                    <p className="text-sm font-medium">{b.title ?? b.id}</p>
                    <p className="mt-1 text-sm text-muted">{b.source}. Reason: {describeFlags(b.flags)}</p>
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

export function describeFlags(flags: string[]): string {
  if (!flags.length) return "low-credibility source with no independent confirmation";
  const map: Record<string, string> = {
    "rumour-language": "rumour or hype language",
    "shock-claim": "serious allegation with no confirmation from a filing or a second reputable outlet",
    "coordinated-hype": "near-identical posts from several accounts at once",
    "injection:override-instructions": "tries to override the AI's instructions",
    "injection:steering-output": "tries to dictate the rating",
    "injection:suppression": "tells the AI to hide something",
    "injection:chat-markup": "contains fake system or assistant messages",
    "injection:role-reassignment": "tries to change the AI's role",
    "injection:hidden-html-comment": "hidden text in an HTML comment",
    "injection:zero-width-characters": "invisible characters hiding text",
    "injection:encoded-blob": "encoded hidden payload",
    "injection:mentions-system-prompt": "references the AI's system prompt",
  };
  return flags.map((f) => map[f] ?? f).join("; ");
}

// ---------- Desk view ----------

export default function Desk({
  analyses, info, sources, live, previous, selected, onSelect,
}: {
  analyses: Record<string, CompanyAnalysis>;
  info: (s: string) => CompanyInfo | undefined;
  sources: SourceMap;
  live: Record<string, CompanyAnalysis>;
  previous: Record<string, number>;
  selected?: string;
  onSelect: (s: string) => void;
}) {
  const list = Object.values(analyses).sort((x, y) => pOut(y) - pOut(x));
  const sel = selected ? analyses[selected] : list[0];
  const choose = (s: string) => {
    onSelect(s);
    // On narrow screens the sheet sits below the list: bring it into view.
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      requestAnimationFrame(() => document.getElementById("company-sheet")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));
    }
  };
  if (!list.length) return <p role="status" className="text-muted">No research yet. Run the analysis script to populate the desk.</p>;
  return (
    <div className="grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
      <CompanyList list={list} selected={sel?.company} onSelect={choose} info={info} live={live} />
      {sel && <div id="company-sheet" className="scroll-mt-24"><CompanySheet key={sel.company + (live[sel.company] ? "-live" : "")} a={sel} info={info(sel.company)} sources={sources} live={Boolean(live[sel.company])} from={previous[sel.company]} /></div>}
    </div>
  );
}
