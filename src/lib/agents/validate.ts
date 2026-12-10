/**
 * Model output is untrusted too. Every structured reply is parsed through these schemas:
 * probabilities are forced into [0, 1], text is length-capped, and missing arrays become empty,
 * so a malformed or adversarial reply can never produce NaN forecasts or oversized UI text.
 */
import { z } from "zod";

const text = (max: number) =>
  z
    .string()
    .catch("")
    .transform((s) => s.trim().slice(0, max));
/** A probability in [0, 1]. Numbers and numeric strings are accepted; anything else means "no view" (50%). */
const probability = z
  .unknown()
  .optional()
  .transform((v) => {
    const p = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
    return Number.isFinite(p) ? Math.min(1, Math.max(0, p)) : 0.5;
  });
const list = <T extends z.ZodType>(item: T, max: number) =>
  z
    .array(item)
    .catch([])
    .transform((a) => a.slice(0, max));

const citation = z.object({ passageId: text(80), quote: text(600) });
const claim = z.object({ text: text(500), citations: list(citation, 6) });

export const ResearchReply = z.object({ facts: list(claim, 20), manipulationNotes: list(text(300), 10) });
export const DebateReply = z.object({ argument: text(1500), probability, claims: list(claim, 12) });
export const JudgeReply = z.object({
  thesis: text(1500),
  probability,
  evidenceStrength: probability,
  keyRisks: list(text(300), 8),
  claims: list(claim, 12),
  explainEnglish: text(1500),
  explainHindi: text(2000),
});
export const NarrationReply = z.object({ whatChanged: text(600).pipe(z.string().min(1)), whatChangedHindi: text(800).pipe(z.string().min(1)) });

export type ResearchReply = z.infer<typeof ResearchReply>;
export type DebateReply = z.infer<typeof DebateReply>;
export type JudgeReply = z.infer<typeof JudgeReply>;
export type NarrationReply = z.infer<typeof NarrationReply>;
