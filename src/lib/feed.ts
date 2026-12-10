/**
 * The live feed: what happens when someone adds an item and re-runs the desk.
 *  1. The firewall checks the item. Rejected items never reach any model.
 *  2. Market-wide items: a confirmed RBI rate change re-scores every company by sector sensitivity.
 *  3. Company items: the rule engine re-runs that company instantly, and one optional model call
 *     explains the change in plain words (skipped if no key or on any failure).
 */
import { analyseCompanyRules, explain, rankSignals } from "./agents/rules";
import { narrateChange } from "./agents/narrate";
import type { CompanyAnalysis } from "./agents/pipeline";
import type { FeedItemInput } from "./api/schemas";
import { assessCorpus, type ItemAssessment } from "./core/manipulation";
import { buildPortfolio, type Portfolio } from "./core/portfolio";
import type { Doc, Forecast } from "./core/types";
import { assetInfo, companies, docs } from "./data";
import { results } from "./results";
import { applyRateShock, detectRateEvent, makeFeedDoc, type RateEvent, type ShockAdjustment } from "./shock";

const pOut = (f: Forecast) => (f.direction === "outperform" ? f.probability : 1 - f.probability);

type Base = { item: Doc; assessment: ItemAssessment };

/** A company's forecast after a market-wide event, with its explanations rewritten to match. */
export interface MacroAdjustment extends ShockAdjustment {
  explainEnglish: string;
  explainHindi: string;
}
export type FeedOutcome =
  | (Base & { action: "blocked"; message: string })
  | (Base & { action: "noted"; message: string })
  | (Base & { action: "macro-update"; event: RateEvent; adjustments: MacroAdjustment[]; portfolio: Portfolio })
  | (Base & {
      action: "reanalysed";
      before: Forecast | null;
      analysis: CompanyAnalysis;
      narration: Awaited<ReturnType<typeof narrateChange>>;
      portfolio: Portfolio;
    })
  | { action: "error"; status: 400; error: string };

export async function processFeedItem(input: FeedItemInput): Promise<FeedOutcome> {
  const company = input.company ? companies.find((c) => c.symbol === input.company) : undefined;
  if (input.company && !company) return { action: "error", status: 400, error: "Unknown company" };

  const item = makeFeedDoc({ ...input, company: company?.symbol });
  const corpus = [...docs, item];
  const assessments = assessCorpus(corpus);
  const assessment = assessments.get(item.id)!;
  const base = Object.values(results.companies);

  if (assessment.verdict === "rejected") {
    const injection = assessment.flags.some((f) => f.startsWith("injection:"));
    return {
      item,
      assessment,
      action: "blocked",
      message: injection
        ? "This item contains hidden or embedded instructions aimed at the AI. It was quarantined before any model saw it. Forecasts are unchanged."
        : "This claim could not be verified: no filing or independent reputable outlet confirms it. It is quarantined until confirmed. Forecasts are unchanged.",
    };
  }

  if (!company) {
    const event = detectRateEvent(`${item.title ?? ""} ${item.text}`);
    // A rate move counts only from an official source, or when a reputable report confirms the same move
    // (direction and size): an older story about a different decision is not confirmation.
    const sameMove = (id: string) => {
      const d = docs.find((x) => x.id === id);
      const e = d && detectRateEvent(`${d.title ?? ""} ${d.text}`);
      return !!e && !!event && e.kind === event.kind && e.bps === event.bps;
    };
    const confirmed = assessment.credibility >= 0.85 || assessment.corroboratedBy.some(sameMove);
    if (!event || assessment.verdict !== "trusted" || !confirmed) {
      return {
        item,
        assessment,
        action: "noted",
        message: event
          ? "Rate news from an unconfirmed source: noted, but not acted on until an official source (RBI) confirms it."
          : "Market-wide item admitted to the feed. No rule-based impact detected; it will inform the next full research run.",
      };
    }
    const sectorOf = (s: string) => companies.find((c) => c.symbol === s)?.sector ?? "Other";
    const shocked = applyRateShock(
      event,
      base.map((a) => ({ company: a.company, sector: sectorOf(a.company), pOutperform: pOut(a.forecast) })),
    );
    const adjustments: MacroAdjustment[] = shocked.map((adj) => {
      const a = results.companies[adj.company];
      const { top, weakest } = rankSignals(a?.signals ?? []);
      const ex = explain(a?.name ?? adj.company, adj.sector, adj.after, top, weakest);
      return { ...adj, explainEnglish: `${adj.reason} ${ex.en}`, explainHindi: ex.hi };
    });
    const updated: Forecast[] = base.map((a) => {
      const adj = adjustments.find((x) => x.company === a.company)!;
      return { ...a.forecast, direction: adj.after >= 0.5 ? "outperform" : "underperform", probability: adj.after >= 0.5 ? adj.after : 1 - adj.after };
    });
    return { item, assessment, action: "macro-update", event, adjustments, portfolio: buildPortfolio(updated, assetInfo()) };
  }

  const before = results.companies[company.symbol];
  const analysis = analyseCompanyRules(company.symbol, company.name, company.sector, corpus, assessments);
  const narration = await narrateChange(item, before, analysis);
  if (narration) {
    analysis.engine = "rules+llm";
    analysis.judge.explainEnglish = `${narration.whatChanged} ${analysis.judge.explainEnglish}`;
    analysis.judge.explainHindi = `${narration.whatChangedHindi} ${analysis.judge.explainHindi}`;
  }
  const forecasts = base.map((a) => (a.company === company.symbol ? analysis.forecast : a.forecast));
  if (!before) forecasts.push(analysis.forecast);
  return { item, assessment, action: "reanalysed", before: before?.forecast ?? null, analysis, narration, portfolio: buildPortfolio(forecasts, assetInfo()) };
}
