# Security

## Threat model

Boglean reads untrusted text (news, social posts and items anyone can add to the live feed) and may pass some of it to a language model. The main risks are prompt injection, misinformation moving forecasts, abuse of the paid APIs, and leaking API keys.

## Controls

| Risk | Control | Where |
|---|---|---|
| Prompt injection | Pattern detection (instruction overrides, fake chat markup, role changes, hidden HTML comments, zero-width characters, encoded blobs). Flagged items are quarantined **before** any model call. Admitted text is wrapped as `<document>` data with instructions never to follow it. | `src/lib/core/manipulation.ts`, `src/lib/agents/prompts.ts` |
| Rumours and fake news | Source credibility, rumour and shock-word detection, coordinated-post clustering, and corroboration by an independent reputable source within 10 days | `src/lib/core/manipulation.ts` |
| Fabricated facts | Every claim needs a verbatim quote, and numbers are checked against the source. Failing claims are dropped. | `src/lib/core/citations.ts` |
| Malformed or hostile input | Strict zod schemas (unknown fields rejected), 16 KB body cap measured on received bytes, and length limits on every field | `src/lib/api/schemas.ts` |
| API cost abuse | Per-IP rate limits (feed: 8 per 10 minutes, voice: 30 per 10 minutes). Voice speaks only stored explanations, never user text. | `src/lib/api/rateLimit.ts`, `src/app/api/tts/route.ts` |
| Key leakage | Keys are read only on the server from environment variables, never sent to the browser and never committed (`.env*` is git-ignored). The full git history was scanned for secrets. | `.gitignore`, `src/lib/agents/llm.ts` |
| Browser attacks | Content-Security-Policy (self only, no framing, no plugins), HSTS, `nosniff`, `X-Frame-Options: DENY`, a strict referrer policy and Permissions-Policy | `next.config.ts` |
| Financial harm | Paper trading only, no order execution, education disclaimers on every explanation, and forecasts limited to 10–90% | `src/lib/config.ts`, UI |

## Reporting

This is a hackathon project. Please report issues through the GitHub issue tracker of this repository.
