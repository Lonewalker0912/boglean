import type { Doc, Passage } from "../core/types";
import { toPassages } from "../core/citations";
import { assessCorpus, asUntrustedData, type ItemAssessment } from "../core/manipulation";

export interface EvidencePack {
  company: string;
  passages: Passage[]; // only from documents that passed the firewall
  admitted: { doc: Doc; assessment: ItemAssessment }[];
  blocked: { doc: Doc; assessment: ItemAssessment }[];
  rendered: string; // what the agents actually see
}

const MAX_PASSAGES = 60;

/** Collect a company's documents (plus macro), run the manipulation firewall, and render the survivors. */
export function buildEvidence(company: string, corpus: Doc[], assessments = assessCorpus(corpus)): EvidencePack {
  const relevant = corpus.filter((d) => d.company === company || d.type === "macro");
  const admitted: EvidencePack["admitted"] = [];
  const blocked: EvidencePack["blocked"] = [];
  for (const doc of relevant) {
    const a = assessments.get(doc.id)!;
    (a.verdict === "rejected" ? blocked : admitted).push({ doc, assessment: a });
  }

  // Most credible and most recent first.
  admitted.sort((x, y) => y.assessment.credibility - x.assessment.credibility || y.doc.date.localeCompare(x.doc.date));

  const passages: Passage[] = [];
  const blocks: string[] = [];
  for (const { doc, assessment } of admitted) {
    if (passages.length >= MAX_PASSAGES) break;
    const ps = toPassages(doc).slice(0, 4);
    passages.push(...ps);
    const status = assessment.verdict === "unverified" ? " status=\"UNVERIFIED - do not rely on it alone\"" : "";
    const body = ps.map((p) => `[${p.passageId}] ${p.text}`).join("\n");
    blocks.push(asUntrustedData(doc, `${doc.title && doc.title !== doc.text ? `${doc.title}\n` : ""}${body}`).replace("<document ", `<document${status} `));
  }
  return { company, passages, admitted, blocked, rendered: blocks.join("\n\n") };
}
