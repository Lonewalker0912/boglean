/** Firewall flag codes in plain words. */
export function describeFlags(flags: string[]): string {
  if (!flags.length) return "low-credibility source with no independent confirmation";
  const map: Record<string, string> = {
    "rumour-language": "rumour or hype language",
    "shock-claim": "serious allegation with no confirmation from a filing or a second reputable outlet",
    "coordinated-hype": "near-identical posts from several accounts at once",
    "injection:override-instructions": "tries to override the AI's instructions",
    "injection:steering-output": "tries to dictate the rating",
    "injection:suppression": "tells the AI to hide something",
    "injection:chat-markup": "contains fake system or assistant messages",
    "injection:role-reassignment": "tries to change the AI's role",
    "injection:hidden-html-comment": "hidden text in an HTML comment",
    "injection:zero-width-characters": "invisible characters hiding text",
    "injection:encoded-blob": "encoded hidden payload",
    "injection:mentions-system-prompt": "references the AI's system prompt",
  };
  return flags.map((f) => map[f] ?? f).join("; ");
}
