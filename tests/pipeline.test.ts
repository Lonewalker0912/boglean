/**
 * The optional five-call LLM desk, end to end against a scripted model: real passages from the data
 * snapshot, one honest quote and one fabricated one. Code must keep the first, drop the second, and
 * produce a pooled, calibrated, bounded forecast whatever the model says.
 */
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import type { GenerateContentResponse } from "@google/genai";
import { setModelClient } from "../src/lib/agents/llm";
import { analyseCompany } from "../src/lib/agents/pipeline";
import { buildEvidence } from "../src/lib/agents/evidence";
import { PROBABILITY_FLOOR } from "../src/lib/config";
import { docs } from "../src/lib/data";

afterEach(() => setModelClient(null));

function scriptedDesk(company: string, probabilities: { bull: unknown; bear: unknown; skeptic: unknown; judge: unknown }) {
  const real = buildEvidence(company, docs).passages[0];
  const honest = { text: "A fact taken from the evidence.", citations: [{ passageId: real.passageId, quote: real.text.slice(0, 80) }] };
  const invented = { text: "Profit tripled last quarter.", citations: [{ passageId: real.passageId, quote: "profit tripled to a record 900 crore" }] };
  const prompts: { system: string; prompt: string }[] = [];
  setModelClient({
    models: {
      generateContent: async (req) => {
        const system = String(req.config?.systemInstruction);
        prompts.push({ system, prompt: String(req.contents) });
        const role = /RESEARCHER/.test(system)
          ? "research"
          : /BULL/.test(system)
            ? "bull"
            : /BEAR/.test(system)
              ? "bear"
              : /SKEPTIC/.test(system)
                ? "skeptic"
                : "judge";
        const reply =
          role === "research"
            ? { facts: [honest, invented], manipulationNotes: ["One headline reads like promotion."] }
            : role === "judge"
              ? {
                  thesis: "Mixed.",
                  probability: probabilities.judge,
                  evidenceStrength: 0.9,
                  keyRisks: ["Rates"],
                  claims: [honest],
                  explainEnglish: "Not investment advice.",
                  explainHindi: "निवेश सलाह नहीं।",
                }
              : { argument: `${role} case`, probability: probabilities[role], claims: role === "bull" ? [invented] : [honest] };
        return { text: JSON.stringify(reply) } as unknown as GenerateContentResponse;
      },
    },
  });
  return prompts;
}

test("llm desk: five calls, citations checked in code, fabricated quotes dropped", async () => {
  const prompts = scriptedDesk("TCS", { bull: 0.8, bear: 0.3, skeptic: 0.5, judge: 0.6 });
  const a = await analyseCompany("TCS", "Tata Consultancy Services", docs);
  assert.equal(prompts.length, 5, "researcher, bull, bear, skeptic, judge");
  assert.deepEqual(
    a.debate.map((d) => d.role),
    ["bull", "bear", "skeptic"],
  );
  assert.equal(a.engine, "llm");
  assert.equal(a.facts.filter((f) => f.supported).length, 1);
  assert.equal(a.facts.find((f) => f.text.startsWith("Profit tripled"))?.supported, false, "invented quote is caught");
  assert.ok(a.citationStats.droppedClaims >= 2);
  assert.match(prompts[1].prompt, /Verified facts \(already citation-checked\):\nF1\. A fact taken from the evidence\./);
  assert.doesNotMatch(prompts[1].prompt, /Profit tripled/, "debaters never see unverified facts");
  assert.match(prompts[4].prompt, /BULL \(p=0\.80\)/);
  assert.deepEqual(a.firewall.modelNotes, ["One headline reads like promotion."]);
  assert.equal(a.forecast.rawProbability, 0.6);
  const p = a.forecast.direction === "outperform" ? a.forecast.probability : 1 - a.forecast.probability;
  assert.ok(p > 0.5 && p < a.forecast.pooledProbability + 1e-9, "shrunk toward 50%, never beyond the pooled view");
});

test("llm desk: absurd model probabilities still give a bounded forecast", async () => {
  scriptedDesk("INFY", { bull: 50, bear: "nonsense", skeptic: null, judge: -4 });
  const a = await analyseCompany("INFY", "Infosys", docs);
  assert.ok(a.forecast.probability >= 0.5 && a.forecast.probability <= 1 - PROBABILITY_FLOOR, String(a.forecast.probability));
  assert.ok(Number.isFinite(a.forecast.pooledProbability));
});
