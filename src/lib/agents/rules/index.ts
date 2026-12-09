/**
 * Deterministic research desk: the same Researcher → Bull / Bear / Skeptic → Judge flow,
 * but every agent is a transparent rule set over the data. No model calls, so it is instant,
 * free, reproducible and immune to prompt injection. Every claim cites a passage and is
 * verified by the same citation checker as the LLM pipeline.
 */
import type { Doc } from "../../core/types";
import { checkClaims, type CheckedClaim } from "../../core/citations";
import { calibrate, clamp, poolLogOdds } from "../../core/calibration";
import { assessCorpus, type ItemAssessment } from "../../core/manipulation";
import { HORIZON_WEEKS, PROBABILITY_FLOOR } from "../../config";
import { buildEvidence } from "../evidence";
import type { CompanyAnalysis } from "../pipeline";
import { debate } from "./debate";
import { explain } from "./explain";
import { SIGNAL_KINDS, extractSignals } from "./signals";

export { debate, toProb } from "./debate";
export { explain } from "./explain";
export { extractSignals, momentumScore, rangeScore, type Signal } from "./signals";

/**
 * Evidence strength for the calibration step: more signal kinds and a higher share of
 * verified claims mean more strength, capped at 0.6 because 4-week returns are mostly noise.
 */
export function evidenceStrength(signalCount: number, supportRate: number): number {
  return clamp(0.6 * Math.min(signalCount / SIGNAL_KINDS, 1) * supportRate, 0, 0.6);
}

/** Full deterministic analysis for one company. */
export function analyseCompanyRules(
  company: string,
  name: string,
  sector: string,
  corpus: Doc[],
  assessments: Map<string, ItemAssessment> = assessCorpus(corpus),
): CompanyAnalysis {
  const ev = buildEvidence(company, corpus, assessments);
  const passages = new Map(ev.passages.map((p) => [p.passageId, p]));
  const signals = extractSignals(company, ev.passages, ev.admitted);
  const facts = checkClaims(
    signals.map((s) => s.claim),
    passages,
  );

  const debates = debate(name, signals, ev.blocked.length, ev.admitted.length).map((d) => {
    const own = signals.filter((s) => (d.role === "bull" ? s.value > 0.05 : d.role === "bear" ? s.value < -0.05 : true));
    return {
      ...d,
      claims: checkClaims(
        own.map((s) => s.claim),
        passages,
      ) as CheckedClaim[],
    };
  });

  const pooled = poolLogOdds(
    debates.map((d) => d.probability),
    [1, 1, 1.5],
  );
  const supportRate = facts.length ? facts.filter((f) => f.supported).length / facts.length : 0;
  const strength = evidenceStrength(signals.length, supportRate);
  const p = calibrate(pooled, { evidenceStrength: 0.4 + 0.6 * strength, floor: PROBABILITY_FLOOR });

  const sorted = [...signals].sort((a, b) => b.value * b.weight - a.value * a.weight);
  const top = sorted.filter((s) => s.value > 0.05).slice(0, 2);
  const weakest = sorted
    .filter((s) => s.value < -0.05)
    .reverse()
    .slice(0, 2);
  const ex = explain(name, sector, p, top, weakest);
  const thesis =
    `Net of all signals the desk leans ${p >= 0.5 ? "positive" : "negative"} but with low conviction (${Math.round(p * 100)}% to beat the NIFTY 50). ${
      top[0] ? `Strongest support: ${top[0].claim.text}` : ""
    } ${weakest[0] ? `Main risk: ${weakest[0].claim.text}` : ""}`.trim();
  const keyRisks = [...weakest.map((s) => s.claim.text), "Short-horizon returns are dominated by market-wide moves and news nobody can foresee."];
  const judgeClaims = checkClaims(
    [...top, ...weakest].map((s) => s.claim),
    passages,
  );
  const citations = [...facts, ...debates.flatMap((d) => d.claims), ...judgeClaims].flatMap((c) => c.citations);

  return {
    company,
    name,
    asOf: new Date().toISOString(),
    forecast: {
      company,
      direction: p >= 0.5 ? "outperform" : "underperform",
      probability: p >= 0.5 ? p : 1 - p,
      horizonWeeks: HORIZON_WEEKS,
      thesis,
      claims: judgeClaims.filter((c) => c.supported),
      rawProbability: pooled,
      pooledProbability: pooled,
      evidenceStrength: strength,
    },
    facts,
    debate: debates,
    judge: { thesis, probability: p, evidenceStrength: strength, keyRisks, claims: judgeClaims, explainEnglish: ex.en, explainHindi: ex.hi },
    firewall: {
      admitted: ev.admitted.length,
      blocked: ev.blocked.map(({ doc, assessment }) => ({
        id: doc.id,
        source: doc.source,
        title: doc.title,
        flags: assessment.flags,
        verdict: assessment.verdict,
      })),
      unverified: ev.admitted
        .filter((a) => a.assessment.verdict === "unverified")
        .map(({ doc, assessment }) => ({ id: doc.id, source: doc.source, title: doc.title, flags: assessment.flags })),
      modelNotes: [],
    },
    citationStats: {
      total: citations.length,
      verified: citations.filter((c) => c.status === "exact" || c.status === "fuzzy").length,
      droppedClaims: [...facts, ...judgeClaims].filter((c) => !c.supported).length,
    },
    engine: "rules",
    signals: signals.map(({ key, label, value, weight }) => ({ key, label, value, weight })),
  };
}
