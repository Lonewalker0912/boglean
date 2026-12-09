import { GoogleGenAI } from "@google/genai";

export const MODEL = process.env.GEMINI_MODEL ?? "gemini-flash-latest";

let client: GoogleGenAI | null = null;
function ai(): GoogleGenAI {
  if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set");
  client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return client;
}

export interface Usage {
  calls: number;
  inputTokens: number;
  outputTokens: number;
}
export const usage: Usage = { calls: 0, inputTokens: 0, outputTokens: 0 };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One structured call. The response is forced to match `schema` (JSON Schema). Retries rate limits. */
export async function generateJSON<T>(system: string, prompt: string, schema: object, attempts = 5): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await ai().models.generateContent({
        model: MODEL,
        contents: prompt,
        config: {
          systemInstruction: system,
          responseMimeType: "application/json",
          responseJsonSchema: schema,
          temperature: 0.2,
        },
      });
      usage.calls++;
      usage.inputTokens += res.usageMetadata?.promptTokenCount ?? 0;
      usage.outputTokens += res.usageMetadata?.candidatesTokenCount ?? 0;
      const text = res.text ?? "";
      return JSON.parse(text) as T;
    } catch (e) {
      lastErr = e;
      const msg = String(e);
      const retryable = /429|RESOURCE_EXHAUSTED|503|UNAVAILABLE|500|overloaded|JSON/i.test(msg);
      if (!retryable) break;
      const hinted = Number(msg.match(/retry in (\d+(?:\.\d+)?)s/i)?.[1]);
      await sleep(Number.isFinite(hinted) ? hinted * 1000 + 500 : 2000 * 2 ** i);
    }
  }
  throw lastErr;
}
