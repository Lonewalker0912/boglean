# Security

## Threat model

Boglean reads untrusted text (news, social posts and items anyone can add to the live feed) and may pass some of it to a language model. The main risks are prompt injection, misinformation moving forecasts, abuse of the paid APIs, and leaking API keys.

## Controls

| Risk | Control | Where |
|---|---|---|
| Prompt injection | Pattern detection (instruction overrides, fake chat markup, role changes, hidden HTML comments, zero-width characters, encoded blobs). Flagged items are quarantined **before** any model call. Admitted text is wrapped as `<document>` data with instructions never to follow it. | `src/lib/core/manipulation.ts`, `src/lib/agents/prompts.ts` |
| Rumours and fake news | Source credibility, rumour and shock-word detection, coordinated-post clustering, and corroboration by an independent reputable source within 10 days | `src/lib/core/manipulation.ts` |
| Malformed or adversarial model replies | Every structured reply is parsed through zod schemas: probabilities are clamped to 0–1 (missing means 50%), text is length-capped, and missing lists become empty. The live narration has an 8-second timeout and falls back to rule-based text. | `src/lib/agents/validate.ts`, `src/lib/agents/narrate.ts` |
| Forged document metadata | Source, type and date are attribute-escaped when documents are wrapped for a model, so a source name cannot inject attributes or close the wrapper | `src/lib/core/manipulation.ts` (`asUntrustedData`) |
| Fabricated facts | Every claim needs a verbatim quote, and numbers are checked against the source. Failing claims are dropped. | `src/lib/core/citations.ts` |
| Malformed or hostile input | Strict zod schemas (unknown fields rejected), 16 KB body cap measured on received bytes, and length limits on every field | `src/lib/api/schemas.ts` |
| API cost abuse | Per-IP rate limits (feed: 8 per 10 minutes, voice: 30 per 10 minutes). Voice speaks only stored explanations, never user text. | `src/lib/api/rateLimit.ts`, `src/app/api/tts/route.ts` |
| Key leakage | Keys are read only on the server from environment variables, never sent to the browser and never committed (`.env*` is git-ignored). The full git history was scanned for secrets. | `.gitignore`, `src/lib/agents/llm.ts` |
| Browser attacks | Content-Security-Policy (self only, no framing, no plugins), HSTS, `nosniff`, `X-Frame-Options: DENY`, a strict referrer policy and Permissions-Policy | `next.config.ts` |
| Financial harm | Paper trading only, no order execution, education disclaimers on every explanation, and forecasts limited to 10–90% | `src/lib/config.ts`, UI |

## Confirming market-moving claims

A rate move from a non-official source only counts as confirmed when a reputable report in the snapshot describes the same move (the same direction and size). A blog claiming "RBI hikes 75 bps" is not confirmed by older coverage of a 50 bps hike. The tests in `tests/agents.test.ts` cover both cases.

## Known limitations

- **Live-feed sources are self-declared.** In the demo anyone can type "Reserve Bank of India" as the source, and that item is treated as official. A production system would verify items by fetching them from the official domain (rbi.org.in, nseindia.com) rather than trusting the label. Unconfirmed allegations still need independent corroboration whatever their source.
- **The rate limiter is in memory**, so it resets when a serverless instance restarts. A shared store such as Redis would make it global.
- **Pattern-based injection detection** catches known styles. The second line of defence is structural: the published forecasts come from the rule engine, which no text can instruct.

## Reporting

This is a hackathon project. Please report issues through the GitHub issue tracker of this repository.
