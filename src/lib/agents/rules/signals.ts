/** Researcher: turns admitted evidence into scored signals, each with a verbatim citation. */
import type { Claim, Doc, Passage } from "../../core/types";
import { clamp } from "../../core/calibration";
import type { ItemAssessment } from "../../core/manipulation";

/** Relative return vs the index → score in [-1, 1]; ±8% relative performance saturates. */
export const momentumScore = (relativeReturn: number) => clamp(relativeReturn / 0.08, -1, 1);
/** Position in the 52-week range (0 = low, 1 = high) → score in [-0.6, 0.6]. */
export const rangeScore = (position: number) => clamp((position - 0.5) * 1.2, -0.6, 0.6);
/** Signal weights: how much each kind of evidence counts. */
export const SIGNAL_WEIGHTS = { mom1: 1.0, mom3: 0.6, range: 0.3, eps: 0.8, growth: 0.5, valuation: 0.3, news: 0.6 } as const;
/** Number of signal kinds the researcher can produce. */
export const SIGNAL_KINDS = Object.keys(SIGNAL_WEIGHTS).length;

export interface Signal {
  key: string;
  label: string;
  value: number; // standardised score, roughly -1..1 (positive = bullish)
  weight: number;
  claim: Claim;
}

const POS =
  /\b(surge[sd]?|soar\w*|rall(y|ies|ied)|jump(s|ed)?|gain(s|ed)?|rise[sn]?|rising|climb\w*|beat(s)?|record|upgrade[sd]?|outperform\w*|strong|robust|wins?|bags?|secures?|order|expan\w+|growth|buy rating|bullish|top gainer|high|boost\w*|approval|profit (rises|up|jumps))\b/i;
const NEG =
  /\b(fall(s|en)?|fell|slip(s|ped)?|drop(s|ped)?|plunge[sd]?|slump\w*|tumble[sd]?|declin\w+|downgrade[sd]?|miss(es|ed)?|weak\w*|loss(es)?|cut(s)?|probe|resign\w*|sell rating|bearish|top loser|low|concern\w*|pressure|penalty|fine[sd]?|lawsuit|delay\w*|crash\w*)\b/i;

function headlineTone(text: string): number {
  const p = POS.test(text) ? 1 : 0;
  const n = NEG.test(text) ? 1 : 0;
  return p - n;
}

/** Find the passage containing `needle` and return a verbatim citation for it. */
function cite(passages: Passage[], docId: string, needle: RegExp): { passageId: string; quote: string } | null {
  for (const p of passages.filter((x) => x.docId === docId)) {
    const line = p.text.split("\n").find((l) => needle.test(l));
    if (line) return { passageId: p.passageId, quote: line.trim() };
  }
  return null;
}

const num = (s: string | undefined) => (s == null ? NaN : Number(s.replace(/,/g, "")));

/** Researcher: turn the evidence into scored, cited signals. */
export function extractSignals(company: string, passages: Passage[], admitted: { doc: Doc; assessment: ItemAssessment }[]): Signal[] {
  const signals: Signal[] = [];
  const P = `${company}-P1`;
  const R = `${company}-R1`;
  const text = (id: string) =>
    passages
      .filter((p) => p.docId === id)
      .map((p) => p.text)
      .join("\n");

  // Momentum vs index (1 month and 3 months).
  for (const [k, months, w] of [
    ["1", "1-month", SIGNAL_WEIGHTS.mom1],
    ["3", "3-month", SIGNAL_WEIGHTS.mom3],
  ] as const) {
    const c = cite(passages, P, new RegExp(`^${months} return`));
    const m = c?.quote.match(/(-?\d+(?:\.\d+)?)% versus NIFTY 50 (-?\d+(?:\.\d+)?)%/);
    if (c && m) {
      const rel = (num(m[1]) - num(m[2])) / 100;
      signals.push({
        key: `mom${k}`,
        label: `${months} momentum vs NIFTY`,
        value: momentumScore(rel),
        weight: w,
        claim: {
          text: `${months[0].toUpperCase()}${months.slice(1)} return of ${m[1]}% against ${m[2]}% for the NIFTY 50, so it ${rel >= 0 ? "outperformed" : "lagged"} the index.`,
          citations: [c],
        },
      });
    }
  }

  // Where the price sits in its 52-week range (near highs = trend strength, near lows = weakness).
  const range = cite(passages, P, /^52-week range/);
  const close = cite(passages, P, /closed at/);
  if (range && close) {
    const [lo, hi] = [...range.quote.matchAll(/₹(\d+(?:\.\d+)?)/g)].map((m) => num(m[1]));
    const px = num(close.quote.match(/₹(\d+(?:\.\d+)?)/)?.[1]);
    if (hi > lo && Number.isFinite(px)) {
      const pos = (px - lo) / (hi - lo);
      signals.push({
        key: "range",
        label: "position in 52-week range",
        value: rangeScore(pos),
        weight: SIGNAL_WEIGHTS.range,
        claim: {
          text: `The latest close of ₹${close.quote.match(/₹(\d+(?:\.\d+)?)/)?.[1]} is near the ${pos > 0.66 ? "top" : pos < 0.33 ? "bottom" : "middle"} of its 52-week range of ₹${range.quote.match(/₹(\d+(?:\.\d+)?)/)?.[1]} to ₹${range.quote.match(/to ₹(\d+(?:\.\d+)?)/)?.[1]}.`,
          citations: [close, range],
        },
      });
    }
  }

  // Earnings surprises (latest two quarters).
  const rText = text(R);
  const surprises = [...rText.matchAll(/^Quarter (\S+): EPS .*\(surprise (-?\d+(?:\.\d+)?)%\)\.$/gm)].slice(-2);
  if (surprises.length) {
    const avg = surprises.reduce((s, m) => s + num(m[2]), 0) / surprises.length / 100;
    const cs = surprises.map((m) => cite(passages, R, new RegExp(`^Quarter ${m[1].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}: EPS`))!).filter(Boolean);
    signals.push({
      key: "eps",
      label: "earnings vs analyst estimates",
      value: clamp(avg / 0.1, -1, 1),
      weight: SIGNAL_WEIGHTS.eps,
      claim: {
        text: `Earnings ${avg >= 0 ? "beat" : "missed"} analyst estimates on average in the latest quarters, with surprises of ${surprises.map((m) => `${m[2]}%`).join(" and ")}.`,
        citations: cs,
      },
    });
  }

  // Growth and profitability.
  const growth = cite(passages, R, /^Revenue growth/);
  if (growth) {
    const rg = num(growth.quote.match(/Revenue growth \(year on year\) (-?\d+(?:\.\d+)?)%/)?.[1]) / 100;
    const eg = num(growth.quote.match(/Earnings growth \(year on year\) (-?\d+(?:\.\d+)?)%/)?.[1]) / 100;
    if (Number.isFinite(rg) || Number.isFinite(eg)) {
      const g = (Number.isFinite(eg) ? eg : rg) * 0.6 + (Number.isFinite(rg) ? rg : eg) * 0.4;
      signals.push({
        key: "growth",
        label: "revenue and earnings growth",
        value: clamp((g - 0.1) / 0.15, -1, 1),
        weight: SIGNAL_WEIGHTS.growth,
        claim: {
          text: `Year-on-year growth: revenue ${Number.isFinite(rg) ? `${(rg * 100).toFixed(1)}%` : "n/a"}, earnings ${Number.isFinite(eg) ? `${(eg * 100).toFixed(1)}%` : "n/a"}.`,
          citations: [growth],
        },
      });
    }
  }

  // Valuation (trailing P/E): expensive stocks have less room for upside surprises.
  const pe = cite(passages, P, /^Trailing P\/E/);
  if (pe) {
    const v = num(pe.quote.match(/(\d+(?:\.\d+)?)/)?.[1]);
    signals.push({
      key: "valuation",
      label: "valuation (P/E)",
      value: clamp((30 - v) / 40, -0.6, 0.6),
      weight: SIGNAL_WEIGHTS.valuation,
      claim: { text: `Trailing P/E of ${v.toFixed(1)}${v > 45 ? ", which is expensive" : v < 18 ? ", which is inexpensive" : ""}.`, citations: [pe] },
    });
  }

  // News tone: only documents the firewall admitted, weighted by credibility; unverified counts half.
  const news = admitted.filter(
    (a) => a.doc.company === company && (a.doc.type === "news" || a.doc.type === "social" || (a.doc.type === "filing" && a.doc.id.startsWith("LIVE-"))),
  );
  let tone = 0;
  let weight = 0;
  const toned: { a: (typeof news)[number]; t: number }[] = [];
  for (const a of news) {
    const t = headlineTone(`${a.doc.title ?? ""} ${a.doc.text}`);
    const w = a.assessment.credibility * (a.assessment.verdict === "unverified" ? 0.5 : 1) * (a.doc.id.startsWith("LIVE-") ? 3 : 1);
    if (t !== 0) toned.push({ a, t });
    tone += t * w;
    weight += w;
  }
  if (toned.length) {
    const score = weight ? tone / weight : 0;
    const examples = toned
      .sort(
        (x, y) => Number(y.a.doc.id.startsWith("LIVE-")) - Number(x.a.doc.id.startsWith("LIVE-")) || y.a.assessment.credibility - x.a.assessment.credibility,
      )
      .slice(0, 3);
    const citations = examples
      .map(({ a }) => passages.find((p) => p.docId === a.doc.id))
      .filter((p): p is Passage => Boolean(p))
      .map((p) => ({ passageId: p.passageId, quote: p.text.split("\n")[0].slice(0, 160) }));
    signals.push({
      key: "news",
      label: "news tone",
      value: clamp(score * 2, -1, 1),
      weight: SIGNAL_WEIGHTS.news,
      claim: {
        text: `Recent coverage from admitted sources is ${score > 0.1 ? "mostly positive" : score < -0.1 ? "mostly negative" : "mixed"}, for example the headlines cited here.`,
        citations,
      },
    });
  }

  return signals;
}
