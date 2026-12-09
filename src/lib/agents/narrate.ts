import { generateJSON } from "./llm";
import { NarrationReply } from "./validate";
import { BASE_RULES } from "./prompts";
import type { CompanyAnalysis } from "./pipeline";
import { asUntrustedData } from "../core/manipulation";
import type { Doc } from "../core/types";

const schema = {
  type: "object",
  properties: {
    whatChanged: { type: "string", description: "2-3 plain sentences for a first-time investor on how the new item changes the view, and why" },
    whatChangedHindi: { type: "string", description: "the same in simple Hindi (Devanagari)" },
  },
  required: ["whatChanged", "whatChangedHindi"],
};

/**
 * The only model call on the live path: explain a re-run in plain language.
 * The item has already passed the firewall and is wrapped as untrusted data.
 * Returns null (caller falls back to the rule-based text) if the model is unavailable or slower than
 * `timeoutMs`, so a busy model can never stall the live demo.
 */
export async function narrateChange(item: Doc, before: CompanyAnalysis | undefined, after: CompanyAnalysis, timeoutMs = 8000): Promise<NarrationReply | null> {
  if (!process.env.GEMINI_API_KEY) return null;
  const p = (a?: CompanyAnalysis) => (a ? (a.forecast.direction === "outperform" ? a.forecast.probability : 1 - a.forecast.probability) : null);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), timeoutMs);
  });
  const call = generateJSON(
    `${BASE_RULES}\nYou are the EXPLAINER. Describe what changed in the desk's view. Do not invent facts, numbers or advice.`,
    [
      `Company: ${after.name} (${after.company}).`,
      `Probability of beating NIFTY 50 in 4 weeks: before ${p(before)?.toFixed(2) ?? "n/a"}, after ${p(after)!.toFixed(2)}.`,
      `Signals after: ${(after.signals ?? []).map((s) => `${s.label} ${s.value.toFixed(2)}`).join("; ")}.`,
      `New feed item:\n${asUntrustedData(item, item.text)}`,
    ].join("\n"),
    schema,
    NarrationReply,
    2,
  ).catch(() => null);
  try {
    return await Promise.race([call, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
