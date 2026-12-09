/** Text helpers shared by the citation checker and the firewall. */

/** Zero-width and invisible formatting characters that can hide text. */
export const ZERO_WIDTH = /[\u200B-\u200F\u2060-\u2064\uFEFF]/g;

/** Lower-case, strip invisible characters and punctuation, collapse spaces: for robust matching. */
export function normalize(s: string): string {
  return s
    .replace(ZERO_WIDTH, "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[“”"'‘’`]/g, "")
    .replace(/[^\p{L}\p{N}%.₹$\-\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Normalised words. */
export function tokens(s: string): string[] {
  return normalize(s).split(" ").filter(Boolean);
}

/** Numbers that appear in a string, normalised ("1,200.50" -> "1200.5", "12%" -> "12"). */
export function numbers(s: string): string[] {
  const out: string[] = [];
  // Skip labels glued to letters (Q2, 3Q2026, FY27) and calendar years: they are dates, not figures.
  for (const m of s.matchAll(/(?<![A-Za-z\d.])-?\d[\d,]*(?:\.\d+)?(?![A-Za-z\d])/g)) {
    if (/^(19|20)\d\d$/.test(m[0])) continue;
    const n = Number(m[0].replace(/,/g, ""));
    if (Number.isFinite(n)) out.push(String(n));
  }
  return out;
}

/** Word shingles for near-duplicate detection. */
export function shingles(s: string, k = 3): Set<string> {
  const t = tokens(s);
  const set = new Set<string>();
  for (let i = 0; i + k <= t.length; i++) set.add(t.slice(i, i + k).join(" "));
  if (set.size === 0 && t.length) set.add(t.join(" "));
  return set;
}

/** Overlap of two sets, 0 (nothing shared) to 1 (identical). */
export function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size && !b.size) return 1;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}
