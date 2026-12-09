/** Request schemas for the public API. Anything that does not match is rejected with a 400. */
import { z } from "zod";
import { FEED_LIMITS } from "../config";

const symbol = z.string().regex(/^[A-Z0-9&-]{1,20}$/, "Use an NSE symbol such as TCS");

export const FeedItemSchema = z
  .object({
    text: z.string().trim().min(1, "Text is required").max(FEED_LIMITS.maxText),
    company: z.union([symbol, z.literal("")]).optional(),
    type: z.enum(["news", "social", "filing", "macro", "other"]).default("news"),
    source: z.string().trim().max(FEED_LIMITS.maxSource).optional(),
    title: z.string().trim().max(FEED_LIMITS.maxTitle).optional(),
  })
  .strict();
export type FeedItemInput = z.infer<typeof FeedItemSchema>;

export const TtsRequestSchema = z.object({ company: symbol, lang: z.enum(["en", "hi"]).default("en") }).strict();
export type TtsRequest = z.infer<typeof TtsRequestSchema>;

/** First validation problem in plain words, for the error response. */
export function describeIssue(error: z.ZodError): string {
  const issue = error.issues[0];
  return issue ? `${issue.path.join(".") || "body"}: ${issue.message}` : "Invalid request";
}

/**
 * Reads a JSON body with a hard size cap (checked on the bytes actually received, not only the
 * Content-Length header). Returns null for oversized or malformed bodies.
 */
export async function readJson(
  req: Request,
  maxBytes: number = FEED_LIMITS.maxBodyBytes,
): Promise<{ ok: true; value: unknown } | { ok: false; status: 400 | 413; error: string }> {
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > maxBytes) return { ok: false, status: 413, error: "Request body is too large" };
  const raw = await req.text();
  if (new TextEncoder().encode(raw).length > maxBytes) return { ok: false, status: 413, error: "Request body is too large" };
  try {
    return { ok: true, value: JSON.parse(raw) };
  } catch {
    return { ok: false, status: 400, error: "Body must be valid JSON" };
  }
}
