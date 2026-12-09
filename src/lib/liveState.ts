/**
 * Browser-side state for the live feed: which companies have been re-scored, what their
 * probability was before (for the ghost dot), and the rebuilt portfolio. Pure, so it is unit-tested.
 */
import type { CompanyAnalysis } from "./agents/pipeline";
import type { Portfolio } from "./core/portfolio";
import type { FeedOutcome } from "./feed";

export interface LiveState {
  /** Companies whose analysis changed because of a feed item. */
  live: Record<string, CompanyAnalysis>;
  /** P(beat the market) before the latest change, per company. */
  previous: Record<string, number>;
  portfolio: Portfolio | null;
}

export const EMPTY_LIVE_STATE: LiveState = { live: {}, previous: {}, portfolio: null };

/** P(beat the market) whichever way the forecast is phrased. */
export const pOutperform = (a: CompanyAnalysis) => (a.forecast.direction === "outperform" ? a.forecast.probability : 1 - a.forecast.probability);

function withProbability(a: CompanyAnalysis, p: number): CompanyAnalysis["forecast"] {
  return { ...a.forecast, direction: p >= 0.5 ? "outperform" : "underperform", probability: p >= 0.5 ? p : 1 - p };
}

/** Fold one feed outcome into the state. `current` is the analysis the user currently sees for each company. */
export function applyFeedOutcome(state: LiveState, current: Record<string, CompanyAnalysis>, outcome: FeedOutcome): LiveState {
  if (outcome.action === "reanalysed") {
    const { analysis } = outcome;
    const prev = current[analysis.company];
    return {
      live: { ...state.live, [analysis.company]: analysis },
      previous: prev ? { ...state.previous, [analysis.company]: pOutperform(prev) } : state.previous,
      portfolio: outcome.portfolio,
    };
  }
  if (outcome.action === "macro-update") {
    const live = { ...state.live };
    const previous = { ...state.previous };
    for (const adj of outcome.adjustments) {
      const a = current[adj.company];
      if (!a || Math.abs(adj.after - adj.before) < 0.001) continue;
      previous[adj.company] = adj.before;
      live[adj.company] = {
        ...a,
        forecast: withProbability(a, adj.after),
        judge: {
          ...a.judge,
          probability: adj.after,
          keyRisks: [adj.reason, ...a.judge.keyRisks.filter((r) => r !== adj.reason)],
          explainEnglish: adj.explainEnglish,
          explainHindi: adj.explainHindi,
        },
      };
    }
    return { live, previous, portfolio: outcome.portfolio };
  }
  return state;
}
