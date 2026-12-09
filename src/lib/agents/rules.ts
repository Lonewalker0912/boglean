/**
 * Deterministic research desk: the same Researcher → Bull / Bear / Skeptic → Judge flow,
 * but every agent is a transparent rule set over the data. No model calls, so it is instant,
 * free, reproducible and immune to prompt injection. Every claim cites a passage and is
 * verified by the same citation checker as the LLM pipeline.
 */
import type { Claim, Doc, Passage } from "../core/types";
import { checkClaims, type CheckedClaim } from "../core/citations";
import { calibrate, clamp, poolLogOdds } from "../core/calibration";
import { assessCorpus, type ItemAssessment } from "../core/manipulation";
import { buildEvidence } from "./evidence";
import { HORIZON_WEEKS } from "./prompts";
import type { CompanyAnalysis, DebateResult } from "./pipeline";

export interface Signal {
  key: string;
  label: string;
  value: number; // standardised score, roughly -1..1 (positive = bullish)
  weight: number;
  claim: Claim;
}

const POS = /\b(surge[sd]?|soar\w*|rall(y|ies|ied)|jump(s|ed)?|gain(s|ed)?|rise[sn]?|rising|climb\w*|beat(s)?|record|upgrade[sd]?|outperform\w*|strong|robust|wins?|bags?|secures?|order|expan\w+|growth|buy rating|bullish|top gainer|high|boost\w*|approval|profit (rises|up|jumps))\b/i;
const NEG = /\b(fall(s|en)?|fell|slip(s|ped)?|drop(s|ped)?|plunge[sd]?|slump\w*|tumble[sd]?|declin\w+|downgrade[sd]?|miss(es|ed)?|weak\w*|loss(es)?|cut(s)?|probe|resign\w*|sell rating|bearish|top loser|low|concern\w*|pressure|penalty|fine[sd]?|lawsuit|delay\w*|crash\w*)\b/i;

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
  const text = (id: string) => passages.filter((p) => p.docId === id).map((p) => p.text).join("\n");

  // Momentum vs index (1 month and 3 months).
  for (const [k, months, w] of [["1", "1-month", 1.0], ["3", "3-month", 0.6]] as const) {
    const c = cite(passages, P, new RegExp(`^${months} return`));
    const m = c?.quote.match(/(-?\d+(?:\.\d+)?)% versus NIFTY 50 (-?\d+(?:\.\d+)?)%/);
    if (c && m) {
      const rel = (num(m[1]) - num(m[2])) / 100;
      signals.push({
        key: `mom${k}`, label: `${months} momentum vs NIFTY`, value: clamp(rel / 0.08, -1, 1), weight: w,
        claim: { text: `${months[0].toUpperCase()}${months.slice(1)} return of ${m[1]}% against ${m[2]}% for the NIFTY 50, so it ${rel >= 0 ? "outperformed" : "lagged"} the index.`, citations: [c] },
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
        key: "range", label: "position in 52-week range", value: clamp((pos - 0.5) * 1.2, -0.6, 0.6), weight: 0.3,
        claim: { text: `The latest close of ₹${close.quote.match(/₹(\d+(?:\.\d+)?)/)?.[1]} is near the ${pos > 0.66 ? "top" : pos < 0.33 ? "bottom" : "middle"} of its 52-week range of ₹${range.quote.match(/₹(\d+(?:\.\d+)?)/)?.[1]} to ₹${range.quote.match(/to ₹(\d+(?:\.\d+)?)/)?.[1]}.`, citations: [close, range] },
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
      key: "eps", label: "earnings vs analyst estimates", value: clamp(avg / 0.1, -1, 1), weight: 0.8,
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
        key: "growth", label: "revenue and earnings growth", value: clamp((g - 0.1) / 0.15, -1, 1), weight: 0.5,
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
      key: "valuation", label: "valuation (P/E)", value: clamp((30 - v) / 40, -0.6, 0.6), weight: 0.3,
      claim: { text: `Trailing P/E of ${v.toFixed(1)}${v > 45 ? ", which is expensive" : v < 18 ? ", which is inexpensive" : ""}.`, citations: [pe] },
    });
  }

  // News tone: only documents the firewall admitted, weighted by credibility; unverified counts half.
  const news = admitted.filter((a) => a.doc.company === company && (a.doc.type === "news" || a.doc.type === "social" || a.doc.type === "filing" && a.doc.id.startsWith("LIVE-")));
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
    const examples = toned.sort((x, y) => Number(y.a.doc.id.startsWith("LIVE-")) - Number(x.a.doc.id.startsWith("LIVE-")) || y.a.assessment.credibility - x.a.assessment.credibility).slice(0, 3);
    const citations = examples
      .map(({ a }) => passages.find((p) => p.docId === a.doc.id))
      .filter((p): p is Passage => Boolean(p))
      .map((p) => ({ passageId: p.passageId, quote: p.text.split("\n")[0].slice(0, 160) }));
    signals.push({
      key: "news", label: "news tone", value: clamp(score * 2, -1, 1), weight: 0.6,
      claim: {
        text: `Recent coverage from admitted sources is ${score > 0.1 ? "mostly positive" : score < -0.1 ? "mostly negative" : "mixed"}, for example the headlines cited here.`,
        citations,
      },
    });
  }

  return signals;
}

/** z-score → probability of beating the index over the horizon. Short horizons are close to a coin flip. */
const toProb = (z: number) => 0.5 + 0.22 * Math.tanh(z);

function weighted(signals: Signal[], filter: (s: Signal) => boolean) {
  const sel = signals.filter(filter);
  const tw = signals.reduce((s, x) => s + x.weight, 0) || 1;
  return { sel, z: sel.reduce((s, x) => s + x.value * x.weight, 0) / tw * 2.2 };
}

const list = (ss: Signal[]) => ss.map((s) => s.label).join(", ");

export function debate(name: string, signals: Signal[], blockedCount: number, evidenceDocs: number): DebateResult[] {
  const bull = weighted(signals, (s) => s.value > 0.05);
  const bear = weighted(signals, (s) => s.value < -0.05);
  const net = weighted(signals, () => true);
  const coverage = Math.min(1, signals.length / 6);
  const conflict = bull.sel.length && bear.sel.length ? Math.min(bull.z, -bear.z) / Math.max(bull.z, -bear.z, 1e-9) : 0;
  const skepticZ = net.z * coverage * (1 - 0.5 * conflict) * (blockedCount > 2 ? 0.7 : 1);

  return [
    {
      role: "bull",
      probability: toProb(bull.z),
      argument: bull.sel.length
        ? `${name} has real tailwinds: ${list(bull.sel)}. ${bull.sel.map((s) => s.claim.text).slice(0, 2).join(" ")}`
        : `I cannot make a strong bull case for ${name}: none of the signals is clearly positive.`,
      claims: [],
    },
    {
      role: "bear",
      probability: toProb(bear.z),
      argument: bear.sel.length
        ? `The risks for ${name} are concrete: ${list(bear.sel)}. ${bear.sel.map((s) => s.claim.text).slice(0, 2).join(" ")}`
        : `The bear case for ${name} is weak: no signal is clearly negative, though short-term moves are noisy.`,
      claims: [],
    },
    {
      role: "skeptic",
      probability: toProb(skepticZ),
      argument: `${signals.length} usable signals from ${evidenceDocs} admitted documents${blockedCount ? `; ${blockedCount} item(s) were blocked as unreliable or manipulative` : ""}. ${
        conflict > 0.5 ? "Bull and bear evidence roughly cancel out, so confidence should stay low." : "The evidence leans one way, but a 4-week horizon is mostly noise."
      } Headline tone is weak evidence on its own.`,
      claims: [],
    },
  ];
}

const HI_SECTOR: Record<string, string> = {
  Technology: "आईटी", "Financial Services": "बैंकिंग और वित्त", Energy: "ऊर्जा", "Communication Services": "दूरसंचार",
  "Consumer Defensive": "रोज़मर्रा के उपभोक्ता सामान", Industrials: "इंजीनियरिंग और निर्माण", "Consumer Cyclical": "ऑटो और उपभोक्ता",
  Healthcare: "दवा और स्वास्थ्य", "Basic Materials": "पेंट और कच्चा माल", Utilities: "बिजली",
};

export function explain(name: string, sector: string, p: number, top: Signal[], weakest: Signal[]) {
  const pct = Math.round(p * 100);
  const lean = p >= 0.55 ? "a slight edge to do better than" : p <= 0.45 ? "a slight risk of doing worse than" : "roughly a coin-flip chance against";
  const en = [
    `${name} is a ${sector.toLowerCase()} company. Our desk estimates a ${pct}% chance it beats the NIFTY 50 over the next ${HORIZON_WEEKS} weeks, which means ${lean} the overall market.`,
    top.length ? `What helps: ${top.map((s) => s.label).join(" and ")}.` : "",
    weakest.length ? `What hurts: ${weakest.map((s) => s.label).join(" and ")}.` : "",
    `Over just ${HORIZON_WEEKS} weeks, prices move a lot for reasons nobody can predict, so treat this as a learning tool, not a signal to buy or sell.`,
    "This is education, not investment advice.",
  ].filter(Boolean).join(" ");

  const hiLean = p >= 0.55 ? "बाज़ार से थोड़ा बेहतर करने की संभावना" : p <= 0.45 ? "बाज़ार से थोड़ा पीछे रहने का जोखिम" : "बाज़ार के बराबर रहने जैसी, यानी सिक्का उछालने जैसी संभावना";
  const hi = [
    `${name} ${HI_SECTOR[sector] ?? sector} क्षेत्र की कंपनी है।`,
    `हमारे अनुमान से अगले ${HORIZON_WEEKS} हफ़्तों में इसके NIFTY 50 से बेहतर करने की संभावना ${pct}% है, यानी ${hiLean}।`,
    top.length ? `सकारात्मक बातें: ${top.map((s) => HI_LABEL[s.key] ?? s.label).join(" और ")}।` : "",
    weakest.length ? `नकारात्मक बातें: ${weakest.map((s) => HI_LABEL[s.key] ?? s.label).join(" और ")}।` : "",
    "कुछ ही हफ़्तों में शेयर की कीमतें अनपेक्षित कारणों से बहुत बदलती हैं, इसलिए इसे सीखने का साधन समझें, खरीदने या बेचने का संकेत नहीं।",
    "यह शिक्षा के लिए है, निवेश सलाह नहीं।",
  ].filter(Boolean).join(" ");
  return { en, hi };
}

const HI_LABEL: Record<string, string> = {
  mom1: "पिछले एक महीने का प्रदर्शन", mom3: "पिछले तीन महीनों का प्रदर्शन", range: "52 हफ़्तों की रेंज में कीमत की स्थिति",
  eps: "अनुमान की तुलना में मुनाफ़ा", growth: "बिक्री और मुनाफ़े की बढ़त", valuation: "शेयर का मूल्यांकन (P/E)", news: "हाल की ख़बरों का रुख",
};

/** Full deterministic analysis for one company. */
export function analyseCompanyRules(
  company: string,
  name: string,
  sector: string,
  corpus: Doc[],
  assessments: Map<string, ItemAssessment> = assessCorpus(corpus),
): CompanyAnalysis {
  const ev = buildEvidence(company, corpus, assessments);
  const passages = new Map(ev.passages.map((p) => [p.passageId, p]));
  const signals = extractSignals(company, ev.passages, ev.admitted);
  const facts = checkClaims(signals.map((s) => s.claim), passages);

  const debates = debate(name, signals, ev.blocked.length, ev.admitted.length).map((d) => {
    const own = signals.filter((s) => (d.role === "bull" ? s.value > 0.05 : d.role === "bear" ? s.value < -0.05 : true));
    return { ...d, claims: checkClaims(own.map((s) => s.claim), passages) as CheckedClaim[] };
  });

  const pooled = poolLogOdds(debates.map((d) => d.probability), [1, 1, 1.5]);
  const supportRate = facts.length ? facts.filter((f) => f.supported).length / facts.length : 0;
  // Price, earnings and headline signals are weak predictors over 4 weeks, so strength is capped at 0.6.
  const strength = clamp(0.6 * Math.min(signals.length / 7, 1) * supportRate, 0, 0.6);
  const p = calibrate(pooled, { evidenceStrength: 0.4 + 0.6 * strength, floor: 0.1 });

  const sorted = [...signals].sort((a, b) => b.value * b.weight - a.value * a.weight);
  const top = sorted.filter((s) => s.value > 0.05).slice(0, 2);
  const weakest = sorted.filter((s) => s.value < -0.05).reverse().slice(0, 2);
  const ex = explain(name, sector, p, top, weakest);
  const thesis = `Net of all signals the desk leans ${p >= 0.5 ? "positive" : "negative"} but with low conviction (${Math.round(p * 100)}% to beat the NIFTY 50). ${
    top[0] ? `Strongest support: ${top[0].claim.text}` : ""
  } ${weakest[0] ? `Main risk: ${weakest[0].claim.text}` : ""}`.trim();
  const keyRisks = [
    ...weakest.map((s) => s.claim.text),
    "Short-horizon returns are dominated by market-wide moves and news nobody can foresee.",
  ];
  const judgeClaims = checkClaims([...top, ...weakest].map((s) => s.claim), passages);
  const citations = [...facts, ...debates.flatMap((d) => d.claims), ...judgeClaims].flatMap((c) => c.citations);

  return {
    company, name, asOf: new Date().toISOString(),
    forecast: {
      company, direction: p >= 0.5 ? "outperform" : "underperform", probability: p >= 0.5 ? p : 1 - p,
      horizonWeeks: HORIZON_WEEKS, thesis, claims: judgeClaims.filter((c) => c.supported),
      rawProbability: pooled, pooledProbability: pooled, evidenceStrength: strength,
    },
    facts,
    debate: debates,
    judge: { thesis, probability: p, evidenceStrength: strength, keyRisks, claims: judgeClaims, explainEnglish: ex.en, explainHindi: ex.hi },
    firewall: {
      admitted: ev.admitted.length,
      blocked: ev.blocked.map(({ doc, assessment }) => ({ id: doc.id, source: doc.source, title: doc.title, flags: assessment.flags, verdict: assessment.verdict })),
      unverified: ev.admitted.filter((a) => a.assessment.verdict === "unverified").map(({ doc, assessment }) => ({ id: doc.id, source: doc.source, title: doc.title, flags: assessment.flags })),
      modelNotes: [],
    },
    citationStats: {
      total: citations.length,
      verified: citations.filter((c) => c.status === "exact" || c.status === "fuzzy").length,
      droppedClaims: [...facts, ...judgeClaims].filter((c) => !c.supported).length,
    },
    engine: "rules",
    signals: signals.map(({ key, label, value, weight }) => ({ key, label, value, weight })),
  };
}
