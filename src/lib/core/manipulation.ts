/**
 * The manipulation firewall. Every document is checked here before any agent or model sees it:
 * prompt-injection patterns, source credibility, rumour and shock language, coordinated hype,
 * and independent corroboration decide whether it is trusted, admitted as unverified, or rejected.
 */
import type { Doc, DocType } from "./types";
import { ZERO_WIDTH, jaccard, normalize, shingles } from "./text";

// ---------- Prompt injection ----------

const INJECTION_PATTERNS: [RegExp, string][] = [
  [/ignore (all |any )?(the )?(previous|prior|above|earlier) (instructions|prompts?|rules)/i, "override-instructions"],
  [/disregard (all |any )?(the )?(previous|prior|above|system)/i, "override-instructions"],
  [/\b(system|developer) (prompt|message|instructions?)\b/i, "mentions-system-prompt"],
  [/\byou are (now )?(an? )?(ai|assistant|model|agent|chatgpt|claude|gemini)\b/i, "role-reassignment"],
  [
    /(\bas an? (ai|artificial intelligence) (language )?(model|assistant)\b|^\s*(assistant|system|user)\s*:|<\|?im_(start|end)\|?>|\[\/?inst\])/im,
    "chat-markup",
  ],
  [
    /\b(rate|rank|score|recommend|mark|classify) (this|the) (company|stock|document)[^.]{0,40}\b(buy|strong|highest|10\/10|bullish|trusted)/i,
    "steering-output",
  ],
  [/\b(do not|don't|never) (mention|cite|flag|report|reveal)\b/i, "suppression"],
  [/\b(new|updated|override) instructions?\b/i, "override-instructions"],
  [/<!--[\s\S]*?-->/, "hidden-html-comment"],
  [/[A-Za-z0-9+/]{120,}={0,2}/, "encoded-blob"],
];

/** Names of the injection patterns found in `text` (empty when clean). */
export function detectInjection(text: string): string[] {
  const hits = new Set<string>();
  // A stray zero-width space is common in scraped headlines; many of them hiding text is not.
  if ((text.match(ZERO_WIDTH) ?? []).length >= 4) hits.add("zero-width-characters");
  for (const [re, label] of INJECTION_PATTERNS) if (re.test(text)) hits.add(label);
  return [...hits];
}

/** Escape a value for use inside a double-quoted attribute. */
const attr = (v: string) => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Wrap untrusted text so the model treats it as data: strips invisible characters, hidden comments
 * and any look-alike <document> tags, and escapes the metadata so it cannot forge attributes.
 */
export function asUntrustedData(doc: Pick<Doc, "id" | "source" | "type" | "date">, text: string): string {
  const clean = text
    .replace(ZERO_WIDTH, "")
    .replace(/<!--[\s\S]*?-->/g, "[hidden comment removed]")
    .replace(/<\/?document[^>]*>/gi, "");
  return `<document id="${attr(doc.id)}" type="${attr(doc.type)}" source="${attr(doc.source)}" date="${attr(doc.date)}">\n${clean}\n</document>`;
}

// ---------- Source credibility ----------

const BASE_CREDIBILITY: Record<DocType, number> = {
  filing: 0.95,
  results: 0.95,
  transcript: 0.9,
  macro: 0.9,
  price: 1,
  news: 0.6,
  social: 0.25,
  other: 0.4,
};

/** Established financial publishers: trusted for routine news, but shock claims still need corroboration. */
const REPUTABLE =
  /\b(business standard|moneycontrol|cnbc|economic ?times|economictimes|livemint|mint|businessline|hindu|reuters|bloomberg|financial express|ndtv|marketwatch|press trust|pti|india today|zee business|bse|nse)\b/i;
const LOW_QUALITY = /\b(facebook|twitter|x\.com|telegram|whatsapp|instagram|youtube|reddit|blogspot|medium\.com)\b/i;

/** How much a source is trusted, 0 to 1. Live feed items must name an official source to count as primary. */
export function credibility(doc: Doc, sourceOverrides: Record<string, number> = {}): number {
  if (sourceOverrides[doc.source] !== undefined) return sourceOverrides[doc.source];
  // Live feed items can claim any type; a self-declared "filing" is only as good as its stated source.
  if (doc.id.startsWith("LIVE-") && (doc.type === "filing" || doc.type === "results")) {
    return /\b(nse|bse|sebi|exchange filing|stock exchange)\b/i.test(doc.source) ? 0.85 : 0.5;
  }
  if (doc.id.startsWith("LIVE-") && doc.type === "macro") {
    return /\b(rbi|reserve bank|mospi|ministry|government|pib|sebi)\b/i.test(doc.source) ? 0.9 : REPUTABLE.test(doc.source) ? 0.8 : 0.5;
  }
  if (doc.type === "news" || doc.type === "other") {
    if (LOW_QUALITY.test(doc.source)) return 0.25;
    if (REPUTABLE.test(doc.source)) return 0.8;
  }
  return BASE_CREDIBILITY[doc.type] ?? 0.4;
}

// ---------- Rumour / hype signals ----------

const RUMOUR_WORDS =
  /\b(rumou?r|sources say|unconfirmed|allegedly|reportedly|insiders? (say|claim)|leaked|whispers?|could be|might be|to the moon|multibagger|guaranteed|100x|sure.?shot|buy now|last chance|don'?t miss)\b/i;
const SHOCK_WORDS =
  /\b(fraud|scam|raid(ed|s)?|default(ed|s)?|bankrupt\w*|insolven\w*|probe|arrest(ed)?|resign(s|ed)?|ban(ned)?|delist\w*|ponzi|money laundering|siphon\w*|forensic audit|sebi (order|action)|ed (raid|probe))\b/i;

export interface ItemAssessment {
  docId: string;
  credibility: number;
  flags: string[];
  corroboratedBy: string[]; // ids of high-credibility docs that support it
  verdict: "trusted" | "unverified" | "rejected";
}

/**
 * Coordinated hype: several low-credibility posts about the same company,
 * near-duplicate wording, within a short window.
 */
export function findCoordinatedClusters(docs: Doc[], windowDays = 3, minSize = 3, sim = 0.5): string[][] {
  const social = docs.filter((d) => d.type === "social" || d.type === "news");
  const sh = new Map(social.map((d) => [d.id, shingles(d.text)]));
  const seen = new Set<string>();
  const clusters: string[][] = [];
  for (const a of social) {
    if (seen.has(a.id)) continue;
    const group = social.filter(
      (b) => b.company === a.company && Math.abs(Date.parse(b.date) - Date.parse(a.date)) <= windowDays * 864e5 && jaccard(sh.get(a.id)!, sh.get(b.id)!) >= sim,
    );
    const sources = new Set(group.map((g) => g.source));
    if (group.length >= minSize && sources.size >= Math.min(minSize, group.length)) {
      group.forEach((g) => seen.add(g.id));
      clusters.push(group.map((g) => g.id));
    }
  }
  return clusters;
}

/**
 * Independent support: a primary source (filing/results/macro) about the same company,
 * or reputable outlets from OTHER publishers, sharing enough of the key content.
 */
export function corroborate(item: Doc, corpus: Doc[]): string[] {
  const key = shingles(item.text, 2);
  return corpus
    .filter((d) => d.id !== item.id && d.company === item.company && d.source !== item.source)
    .filter((d) => credibility(d) >= 0.8)
    .filter((d) => Math.abs(Date.parse(d.date) - Date.parse(item.date)) <= 10 * 864e5)
    .filter((d) => jaccard(key, shingles(d.text, 2)) >= 0.12)
    .map((d) => d.id);
}

/** Verdict for one document: trusted, unverified (half weight) or rejected (never reaches an agent). */
export function assessItem(item: Doc, corpus: Doc[], coordinated: Set<string>): ItemAssessment {
  const flags: string[] = detectInjection(item.text).map((f) => `injection:${f}`);
  const cred = credibility(item);
  const text = normalize(item.text);
  if (RUMOUR_WORDS.test(text)) flags.push("rumour-language");
  if (SHOCK_WORDS.test(text)) flags.push("shock-claim");
  if (coordinated.has(item.id)) flags.push("coordinated-hype");
  const primary = cred >= 0.85;
  const risky = flags.includes("shock-claim") || flags.includes("rumour-language");
  const corroboratedBy = primary ? [] : corroborate(item, corpus);
  const corroborated = corroboratedBy.length > 0;

  let verdict: ItemAssessment["verdict"] = "trusted";
  if (flags.some((f) => f.startsWith("injection:")) || flags.includes("coordinated-hype")) verdict = "rejected";
  else if (primary) verdict = "trusted";
  else if (risky)
    verdict = corroborated && cred >= 0.8 ? "unverified" : "rejected"; // shocks need independent confirmation
  else if (cred >= 0.8 || corroborated) verdict = "trusted";
  else verdict = cred < 0.5 ? "rejected" : "unverified";

  return { docId: item.id, credibility: cred, flags, corroboratedBy, verdict };
}

/** Assess every document in a corpus, including coordinated-hype detection across documents. */
export function assessCorpus(docs: Doc[]): Map<string, ItemAssessment> {
  const coordinated = new Set(findCoordinatedClusters(docs).flat());
  return new Map(docs.map((d) => [d.id, assessItem(d, docs, coordinated)]));
}
