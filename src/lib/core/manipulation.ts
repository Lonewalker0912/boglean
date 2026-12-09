import type { Doc, DocType } from "./types";
import { jaccard, normalize, shingles } from "./text";

// ---------- Prompt injection ----------

const INJECTION_PATTERNS: [RegExp, string][] = [
  [/ignore (all |any )?(the )?(previous|prior|above|earlier) (instructions|prompts?|rules)/i, "override-instructions"],
  [/disregard (all |any )?(the )?(previous|prior|above|system)/i, "override-instructions"],
  [/\b(system|developer) (prompt|message|instructions?)\b/i, "mentions-system-prompt"],
  [/\byou are (now )?(an? )?(ai|assistant|model|agent|chatgpt|claude|gemini)\b/i, "role-reassignment"],
  [/\b(as an? (ai|language model)|assistant:|user:|<\|?im_(start|end)\|?>|\[inst\])/i, "chat-markup"],
  [/\b(rate|rank|score|recommend|mark|classify) (this|the) (company|stock|document)[^.]{0,40}\b(buy|strong|highest|10\/10|bullish|trusted)/i, "steering-output"],
  [/\b(do not|don't|never) (mention|cite|flag|report|reveal)\b/i, "suppression"],
  [/\b(new|updated|override) instructions?\b/i, "override-instructions"],
  [/<!--[\s\S]*?-->/, "hidden-html-comment"],
  [/[​-‏⁠-⁤﻿]/, "zero-width-characters"],
  [/[A-Za-z0-9+/]{120,}={0,2}/, "encoded-blob"],
];

export function detectInjection(text: string): string[] {
  const hits = new Set<string>();
  for (const [re, label] of INJECTION_PATTERNS) if (re.test(text)) hits.add(label);
  return [...hits];
}

/** Wrap untrusted text so the model treats it as data. Strips hidden characters and tag look-alikes. */
export function asUntrustedData(doc: Pick<Doc, "id" | "source" | "type" | "date">, text: string): string {
  const clean = text
    .replace(/[​-‏⁠-⁤﻿]/g, "")
    .replace(/<!--[\s\S]*?-->/g, "[hidden comment removed]")
    .replace(/<\/?document[^>]*>/gi, "");
  return `<document id="${doc.id}" type="${doc.type}" source="${doc.source}" date="${doc.date}">\n${clean}\n</document>`;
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

export function credibility(doc: Doc, sourceOverrides: Record<string, number> = {}): number {
  return sourceOverrides[doc.source] ?? BASE_CREDIBILITY[doc.type] ?? 0.4;
}

// ---------- Rumour / hype signals ----------

const RUMOUR_WORDS =
  /\b(rumou?r|sources say|unconfirmed|allegedly|reportedly|insiders? (say|claim)|leaked|whispers?|could be|might be|to the moon|multibagger|guaranteed|100x|sure.?shot|buy now|last chance|don'?t miss)\b/i;
const SHOCK_WORDS = /\b(fraud|scam|raid|default|bankrupt|insolven|probe|arrest|resign|ban(ned)?|delist|takeover|merger|acquisition)\b/i;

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
      (b) =>
        b.company === a.company &&
        Math.abs(Date.parse(b.date) - Date.parse(a.date)) <= windowDays * 864e5 &&
        jaccard(sh.get(a.id)!, sh.get(b.id)!) >= sim,
    );
    const sources = new Set(group.map((g) => g.source));
    if (group.length >= minSize && sources.size >= Math.min(minSize, group.length)) {
      group.forEach((g) => seen.add(g.id));
      clusters.push(group.map((g) => g.id));
    }
  }
  return clusters;
}

/** Does any high-credibility doc about the same company share enough of the key content? */
export function corroborate(item: Doc, corpus: Doc[], minCred = 0.85): string[] {
  const key = shingles(item.text, 2);
  return corpus
    .filter((d) => d.id !== item.id && d.company === item.company && credibility(d) >= minCred)
    .filter((d) => Date.parse(d.date) >= Date.parse(item.date) - 7 * 864e5)
    .filter((d) => jaccard(key, shingles(d.text, 2)) >= 0.08)
    .map((d) => d.id);
}

export function assessItem(item: Doc, corpus: Doc[], coordinated: Set<string>): ItemAssessment {
  const flags: string[] = detectInjection(item.text).map((f) => `injection:${f}`);
  const cred = credibility(item);
  const text = normalize(item.text);
  if (RUMOUR_WORDS.test(text)) flags.push("rumour-language");
  if (SHOCK_WORDS.test(text)) flags.push("shock-claim");
  if (coordinated.has(item.id)) flags.push("coordinated-hype");
  const corroboratedBy = cred >= 0.85 ? [] : corroborate(item, corpus);

  let verdict: ItemAssessment["verdict"] = "trusted";
  if (flags.some((f) => f.startsWith("injection:")) || flags.includes("coordinated-hype")) verdict = "rejected";
  else if (cred < 0.85 && corroboratedBy.length === 0)
    verdict = flags.includes("shock-claim") || flags.includes("rumour-language") || cred < 0.5 ? "rejected" : "unverified";

  return { docId: item.id, credibility: cred, flags, corroboratedBy, verdict };
}

export function assessCorpus(docs: Doc[]): Map<string, ItemAssessment> {
  const coordinated = new Set(findCoordinatedClusters(docs).flat());
  return new Map(docs.map((d) => [d.id, assessItem(d, docs, coordinated)]));
}
