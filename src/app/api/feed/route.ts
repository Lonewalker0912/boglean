import { FEED_LIMITS } from "@/lib/config";
import { processFeedItem } from "@/lib/feed";
import { clientIp, createRateLimiter } from "@/lib/api/rateLimit";
import { FeedItemSchema, describeIssue, readJson } from "@/lib/api/schemas";

export const maxDuration = 60;

const allow = createRateLimiter(FEED_LIMITS.rateLimit, FEED_LIMITS.rateWindowMs);

/** POST /api/feed: add an item to the news feed and re-run whatever it affects. */
export async function POST(req: Request) {
  if (!allow(clientIp(req))) return Response.json({ error: "Too many live re-runs. Please wait a few minutes." }, { status: 429 });

  const body = await readJson(req);
  if (!body.ok) return Response.json({ error: body.error }, { status: body.status });
  const parsed = FeedItemSchema.safeParse(body.value);
  if (!parsed.success) return Response.json({ error: describeIssue(parsed.error) }, { status: 400 });

  const outcome = await processFeedItem(parsed.data);
  if (outcome.action === "error") return Response.json({ error: outcome.error }, { status: outcome.status });
  return Response.json(outcome);
}
