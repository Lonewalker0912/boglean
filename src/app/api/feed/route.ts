import { analyseCompany } from "@/lib/agents/pipeline";
import { assessCorpus } from "@/lib/core/manipulation";
import { buildPortfolio } from "@/lib/core/portfolio";
import type { Forecast } from "@/lib/core/types";
import { assetInfo, companies, docs } from "@/lib/data";
import { results } from "@/lib/results";
import { applyRateShock, detectRateEvent, makeFeedDoc } from "@/lib/shock";

export const maxDuration = 60;

// Basic abuse protection for the public demo: a few live re-runs per visitor per 10 minutes.
const hits = new Map<string, number[]>();
function allowed(ip: string, limit = 8, windowMs = 10 * 60_000): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) return false;
  recent.push(now);
  hits.set(ip, recent);
  return true;
}

const pOut = (f: Forecast) => (f.direction === "outperform" ? f.probability : 1 - f.probability);

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!allowed(ip)) return Response.json({ error: "Too many live re-runs. Please wait a few minutes." }, { status: 429 });

  const body = await req.json().catch(() => null);
  if (!body?.text || typeof body.text !== "string") return Response.json({ error: "text is required" }, { status: 400 });
  const company = companies.find((c) => c.symbol === body.company);
  if (body.company && !company) return Response.json({ error: "Unknown company" }, { status: 400 });

  const item = makeFeedDoc({ ...body, company: company?.symbol });
  const corpus = [...docs, item];
  const assessments = assessCorpus(corpus);
  const assessment = assessments.get(item.id)!;
  const base = Object.values(results.companies);

  // 1. Blocked by the firewall: the item never reaches any model.
  if (assessment.verdict === "rejected") {
    const injection = assessment.flags.some((f) => f.startsWith("injection:"));
    return Response.json({
      item, assessment, action: "blocked",
      message: injection
        ? "This item contains hidden or embedded instructions aimed at the AI. It was quarantined before any model saw it. Forecasts are unchanged."
        : "This claim could not be verified: no filing or independent reputable outlet confirms it. It is quarantined until confirmed. Forecasts are unchanged.",
    });
  }

  // 2. Market-wide item: rule-based macro update (instant, no model call).
  if (!company) {
    const event = detectRateEvent(`${item.title ?? ""} ${item.text}`);
    if (!event || assessment.verdict !== "trusted") {
      return Response.json({
        item, assessment, action: "noted",
        message: event
          ? "Rate news from an unconfirmed source: noted, but not acted on until an official source (RBI) confirms it."
          : "Market-wide item admitted to the feed. No rule-based impact detected; it will inform the next full research run.",
      });
    }
    const adjustments = applyRateShock(
      event,
      base.map((a) => ({ company: a.company, sector: companies.find((c) => c.symbol === a.company)?.sector ?? "Other", pOutperform: pOut(a.forecast) })),
    );
    const updated: Forecast[] = base.map((a) => {
      const adj = adjustments.find((x) => x.company === a.company)!;
      return { ...a.forecast, direction: adj.after >= 0.5 ? "outperform" : "underperform", probability: adj.after >= 0.5 ? adj.after : 1 - adj.after };
    });
    return Response.json({ item, assessment, action: "macro-update", event, adjustments, portfolio: buildPortfolio(updated, assetInfo()) });
  }

  // 3. Company item admitted: re-run the full multi-agent analysis for that company live.
  try {
    const analysis = await analyseCompany(company.symbol, company.name, corpus, assessments);
    const forecasts = base.map((a) => (a.company === company.symbol ? analysis.forecast : a.forecast));
    if (!results.companies[company.symbol]) forecasts.push(analysis.forecast);
    return Response.json({
      item, assessment, action: "reanalysed",
      before: results.companies[company.symbol]?.forecast ?? null,
      analysis,
      portfolio: buildPortfolio(forecasts, assetInfo()),
    });
  } catch (e) {
    return Response.json({ item, assessment, action: "error", error: `Live re-run failed: ${String(e).slice(0, 200)}` }, { status: 502 });
  }
}
