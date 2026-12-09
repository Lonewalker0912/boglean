import type { Claim, Citation, Doc, Passage } from "./types";
import { normalize, numbers, tokens } from "./text";

/** Split a document into paragraph-sized passages with stable ids. */
export function toPassages(doc: Doc, maxChars = 900): Passage[] {
  const paras = doc.text
    .split(/\n\s*\n|(?<=[.!?])\s{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const out: Passage[] = [];
  let buf = "";
  const flush = () => {
    if (buf) out.push({ docId: doc.id, passageId: `${doc.id}#p${out.length + 1}`, text: buf });
    buf = "";
  };
  for (const p of paras) {
    if (buf && buf.length + p.length > maxChars) flush();
    buf = buf ? `${buf}\n${p}` : p;
  }
  flush();
  return out;
}

export type CitationStatus = "exact" | "fuzzy" | "missing_passage" | "not_found" | "number_mismatch";

export interface CheckedCitation extends Citation {
  status: CitationStatus;
}

export interface CheckedClaim extends Claim {
  citations: CheckedCitation[];
  supported: boolean;
}

/** Fraction of the quote's tokens that appear, in order-insensitive fashion, in the passage. */
function containment(quote: string, passage: string): number {
  const q = tokens(quote);
  if (!q.length) return 0;
  const p = new Set(tokens(passage));
  return q.filter((t) => p.has(t)).length / q.length;
}

export function checkCitation(raw: Partial<Citation> & { passageId: string; quote: string }, passages: Map<string, Passage>): CheckedCitation {
  // The model cites by passage id; the document id is derived from it, never trusted separately.
  const c: Citation = { ...raw, docId: raw.passageId.split("#")[0], passageId: raw.passageId.trim() };
  const p = passages.get(c.passageId);
  if (!p) return { ...c, status: "missing_passage" };
  const nq = normalize(c.quote);
  const np = normalize(p.text);
  if (!nq) return { ...c, status: "not_found" };
  // Any number in the quote must literally exist in the passage.
  const pNums = new Set(numbers(p.text));
  if (numbers(c.quote).some((n) => !pNums.has(n))) return { ...c, status: "number_mismatch" };
  if (np.includes(nq)) return { ...c, status: "exact" };
  if (nq.split(" ").length >= 6 && containment(c.quote, p.text) >= 0.9) return { ...c, status: "fuzzy" };
  return { ...c, status: "not_found" };
}

/**
 * A claim survives only if at least one citation is verified AND every number
 * in the claim text appears in one of its verified quotes' passages.
 */
export function checkClaims(claims: Claim[], passages: Map<string, Passage>): CheckedClaim[] {
  return claims.map((claim) => {
    const citations = claim.citations.map((c) => checkCitation(c, passages));
    const ok = citations.filter((c) => c.status === "exact" || c.status === "fuzzy");
    const supportNums = new Set(ok.flatMap((c) => numbers(passages.get(c.passageId)!.text)));
    const numbersBacked = numbers(claim.text).every((n) => supportNums.has(n));
    return { ...claim, citations, supported: ok.length > 0 && numbersBacked };
  });
}

export function indexPassages(docs: Doc[]): Map<string, Passage> {
  const m = new Map<string, Passage>();
  for (const d of docs) for (const p of toPassages(d)) m.set(p.passageId, p);
  return m;
}
