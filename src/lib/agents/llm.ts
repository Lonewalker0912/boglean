/** Thin Gemini client: structured JSON replies, validated, with retries and a fallback model. */
import { GoogleGenAI } from "@google/genai";
import type { z } from "zod";

export const MODEL = process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite";
/** Used when the main model is overloaded (503) for a couple of attempts in a row. */
export const FALLBACK_MODEL = process.env.GEMINI_FALLBACK_MODEL ?? "gemini-3.5-flash-lite";

/** The one method of the Gemini SDK this module uses, so another client (or a test double) can stand in. */
export type ModelClient = { models: Pick<GoogleGenAI["models"], "generateContent"> };

let client: ModelClient | null = null;
function ai(): ModelClient {
  if (client) return client;
  if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set");
  client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return client;
}

/** Replace the model client (used by tests to run without network access). Pass null to restore the default. */
export function setModelClient(c: ModelClient | null): void {
  client = c;
}

export interface Usage {
  calls: number;
  inputTokens: number;
  outputTokens: number;
}
export const usage: Usage & { fallbackCalls: number } = { calls: 0, inputTokens: 0, outputTokens: 0, fallbackCalls: 0 };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * One structured call. The model is asked to follow `schema` (JSON Schema), and the reply is then
 * validated with `validator`, so callers always get well-formed data. Retries rate limits and overloads.
 */
export async function generateJSON<S extends z.ZodType>(system: string, prompt: string, schema: object, validator: S, attempts = 7): Promise<z.output<S>> {
  let lastErr: unknown;
  let overloaded = 0;
  for (let i = 0; i < attempts; i++) {
    const model = overloaded >= 2 ? FALLBACK_MODEL : MODEL;
    try {
      const res = await ai().models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction: system,
          responseMimeType: "application/json",
          responseJsonSchema: schema,
          temperature: 0.2,
        },
      });
      usage.calls++;
      if (model !== MODEL) usage.fallbackCalls++;
      usage.inputTokens += res.usageMetadata?.promptTokenCount ?? 0;
      usage.outputTokens += res.usageMetadata?.candidatesTokenCount ?? 0;
      const text = res.text ?? "";
      return validator.parse(JSON.parse(text));
    } catch (e) {
      lastErr = e;
      const msg = String(e);
      const retryable = /429|RESOURCE_EXHAUSTED|503|UNAVAILABLE|500|overloaded|high demand|JSON/i.test(msg);
      if (!retryable) break;
      if (/503|UNAVAILABLE|high demand|overloaded/i.test(msg)) overloaded++;
      const hinted = Number(msg.match(/retry in (\d+(?:\.\d+)?)s/i)?.[1]);
      await sleep(Number.isFinite(hinted) ? hinted * 1000 + 500 : Math.min(30_000, 2000 * 2 ** i));
    }
  }
  throw lastErr;
}
