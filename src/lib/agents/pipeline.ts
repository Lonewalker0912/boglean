/**
 * The full LLM research desk (optional engine, `npm run analyse -- --llm`): researcher, then bull,
 * bear and skeptic in parallel, then a judge. Five model calls per company. Every reply is
 * validated, every citation is checked in code, and the final probability is pooled and calibrated in code.
 */
import type { Doc, Forecast } from "../core/types";
import { checkClaims, type CheckedClaim } from "../core/citations";
import { calibrate, poolLogOdds } from "../core/calibration";
import { assessCorpus } from "../core/manipulation";
import { PROBABILITY_FLOOR } from "../config";
import { buildEvidence } from "./evidence";
import { generateJSON } from "./llm";
import { DebateReply, JudgeReply, ResearchReply } from "./validate";
import { BASE_RULES, HORIZON_WEEKS, PERSONAS, debateSchema, judgeSchema, researchSchema } from "./prompts";

type Judge = JudgeReply;

export interface DebateResult extends Omit<DebateReply, "claims"> {
  role: keyof typeof PERSONAS;
  claims: CheckedClaim[];
}

export interface CompanyAnalysis {
  company: string;
  name: string;
  asOf: string;
  forecast: Forecast & { rawProbability: number; pooledProbability: number; evidenceStrength: number };
  facts: CheckedClaim[];
  debate: DebateResult[];
  judge: Omit<Judge, "claims"> & { claims: CheckedClaim[] };
  firewall: {
    admitted: number;
    blocked: { id: string; source: string; title?: string; flags: string[]; verdict: string }[];
    unverified: { id: string; source: string; title?: string; flags: string[] }[];
    modelNotes: string[];
  };
  citationStats: { total: number; verified: number; droppedClaims: number };
  engine?: "rules" | "llm" | "rules+llm";
  signals?: { key: string; label: string; value: number; weight: number }[];
}

const onlySupported = (cs: CheckedClaim[]) => cs.filter((c) => c.supported);

/** Run the five-call LLM desk for one company. */
export async function analyseCompany(company: string, name: string, corpus: Doc[], assessments = assessCorpus(corpus)): Promise<CompanyAnalysis> {
  const ev = buildEvidence(company, corpus, assessments);
  const passages = new Map(ev.passages.map((p) => [p.passageId, p]));
  const header = `Company: ${name} (NSE: ${company}). Forecast horizon: ${HORIZON_WEEKS} weeks vs NIFTY 50.`;

  // 1. Researcher extracts cited facts; code verifies every citation.
  const research = await generateJSON(
    `${BASE_RULES}\nYou are the RESEARCHER. Extract the facts that matter for the next ${HORIZON_WEEKS} weeks: results, guidance, corporate actions, valuation, momentum vs index, macro exposure, and notable news.`,
    `${header}\n\nEvidence:\n${ev.rendered}`,
    researchSchema,
    ResearchReply,
  );
  const facts = checkClaims(research.facts, passages);
  const verifiedFacts = onlySupported(facts);
  const factBlock = verifiedFacts
    .map(
      (f, i) =>
        `F${i + 1}. ${f.text} [${f.citations
          .filter((c) => c.status === "exact" || c.status === "fuzzy")
          .map((c) => c.passageId)
          .join(", ")}]`,
    )
    .join("\n");

  // 2. Three debaters argue in parallel from the same verified facts + evidence.
  const debatePrompt = `${header}\n\nVerified facts (already citation-checked):\n${factBlock || "(none)"}\n\nEvidence:\n${ev.rendered}`;
  const roles = Object.keys(PERSONAS) as (keyof typeof PERSONAS)[];
  const debates = await Promise.all(
    roles.map(async (role) => {
      const d = await generateJSON(`${BASE_RULES}\n${PERSONAS[role]}`, debatePrompt, debateSchema, DebateReply);
      return { role, argument: d.argument, probability: d.probability, claims: checkClaims(d.claims, passages) };
    }),
  );

  // 3. Judge weighs the debate and writes the plain-language explanation.
  const debateBlock = debates
    .map(
      (d) =>
        `${d.role.toUpperCase()} (p=${d.probability.toFixed(2)}): ${d.argument}\nSupported claims: ${
          onlySupported(d.claims)
            .map((c) => c.text)
            .join(" | ") || "none"
        }`,
    )
    .join("\n\n");
  const judge = await generateJSON(
    `${BASE_RULES}\nYou are the JUDGE. Weigh the three analysts. Give more weight to claims that survived citation checking and to primary sources (filings, price data) than to news headlines. Be calibrated: a 70% call should be right about 70% of the time. Explanations must include that this is not investment advice.`,
    `${debatePrompt}\n\nDebate:\n${debateBlock}`,
    judgeSchema,
    JudgeReply,
  );
  const judgeClaims = checkClaims(judge.claims, passages);

  // 4. Calibration in code: pool analysts + judge in log-odds space, then shrink by evidence strength.
  const pooled = poolLogOdds([...debates.map((d) => d.probability), judge.probability], [1, 1, 1, 2]);
  const allClaims = [...facts, ...debates.flatMap((d) => d.claims), ...judgeClaims];
  const supportRate = allClaims.length ? allClaims.filter((c) => c.supported).length / allClaims.length : 0;
  const strength = Math.min(judge.evidenceStrength, 0.3 + 0.7 * supportRate);
  const p = calibrate(pooled, { evidenceStrength: strength, floor: PROBABILITY_FLOOR });

  const citations = allClaims.flatMap((c) => c.citations);
  return {
    company,
    name,
    asOf: new Date().toISOString(),
    forecast: {
      company,
      direction: p >= 0.5 ? "outperform" : "underperform",
      probability: p >= 0.5 ? p : 1 - p,
      horizonWeeks: HORIZON_WEEKS,
      thesis: judge.thesis,
      claims: onlySupported(judgeClaims),
      rawProbability: judge.probability,
      pooledProbability: pooled,
      evidenceStrength: strength,
    },
    facts,
    debate: debates,
    judge: { ...judge, claims: judgeClaims },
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
      modelNotes: research.manipulationNotes,
    },
    citationStats: {
      total: citations.length,
      verified: citations.filter((c) => c.status === "exact" || c.status === "fuzzy").length,
      droppedClaims: allClaims.filter((c) => !c.supported).length,
    },
    engine: "llm",
  };
}
