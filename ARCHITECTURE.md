# Architecture

Boglean is a Next.js app with a pure-TypeScript research engine. The engine has no UI or network code, so every rule can be unit-tested.

```mermaid
flowchart LR
  subgraph Ingest["scripts/ingest.ts (offline)"]
    Y[Yahoo Finance] --> S[(data/snapshot)]
    N[NSE announcements] --> S
    G[Google News RSS] --> S
  end
  S --> FW[Firewall<br/>core/manipulation.ts]
  FW -- admitted --> R[Researcher<br/>rules/signals.ts]
  FW -- rejected --> Q[Quarantine<br/>never reaches a model]
  R --> B[Bull]
  R --> Be[Bear]
  R --> Sk[Skeptic]
  B & Be & Sk --> J[Judge<br/>log-odds pooling + calibration]
  J --> C[Citation checker<br/>core/citations.ts]
  C --> P[Paper portfolio + stress tests<br/>core/portfolio.ts]
  C --> E[Plain English and Hindi<br/>rules/explain.ts]
  F[Live feed item] --> FW
```

## Layers

| Folder | What it holds | Depends on |
|---|---|---|
| `src/lib/config.ts` | Every threshold: horizon, noise band, probability floor, portfolio rules, feed limits | nothing |
| `src/lib/core/` | Pure logic: text, citations, firewall, calibration, portfolio, backtest | `config` |
| `src/lib/agents/rules/` | Deterministic desk: `signals` (researcher), `debate` (bull, bear, skeptic), `explain`, `index` (judge) | `core` |
| `src/lib/agents/` (other) | Optional Gemini engine (`pipeline`, `prompts`, `llm`), zod validation of every reply (`validate`), and the one-call `narrate` with a timeout | `core` |
| `src/lib/feed.ts` | Live feed: firewall, then a macro or company re-run, then a new portfolio | `core`, `agents` |
| `src/lib/api/` | Request schemas (zod), body-size cap and rate limiter | `config` |
| `src/lib/liveState.ts` | Pure reducer that folds a feed result into the browser's state (re-scored companies, previous values, portfolio) | types only |
| `src/lib/clientData.ts` | Slims data for the first load (only rendered fields and cited sources) and builds rebased price history | `core` types |
| `src/app/api/` | Thin HTTP handlers: rate-limit, validate, delegate | `lib` |
| `src/components/` | UI: `Dashboard` (views and state), `desk/*` (list, sheet, claims, price chart, voice), `PortfolioPanel`, `TrackRecord`, `HowItWorks`, `ShockLab`, `ui` | `lib` types |
| `src/app/` | The page, API routes, error and 404 pages, icon, social image, sitemap, robots and manifest | everything |

## Key design decisions

- **The firewall runs before any model.** Rejected items are never placed in a prompt, so a prompt injection has nothing to act on.
- **Citations are checked in code, not trusted.** A claim survives only if its quote appears in the cited passage and every number in the claim appears there too.
- **Calibration over confidence.** The three agents are pooled in log-odds space, then shrunk toward 50% by evidence strength, and clamped to 10–90%. The backtest (`core/backtest.ts`) shows why: price signals alone have no reliable 4-week edge.
- **Rules first, model optional.** The default engine makes zero model calls, so it is instant, free and reproducible. Gemini is used only for the optional full LLM run and a one-line "what changed" narration. Every path falls back to rules.
- **Model output is untrusted too.** Replies are schema-validated and clamped before use, and the live narration times out after 8 seconds.
- **Small first load.** The page ships only what it renders, which keeps mobile Lighthouse performance in the mid-90s.
- **One source of truth for numbers.** UI copy, the portfolio builder and the explanations all read `config.ts`.

## Testing

`npm run check` runs typecheck, lint (including `jsx-a11y` rules as errors), the Prettier check and the tests. Tests live in `tests/`:

- `core.test.ts`: citations, firewall, calibration, portfolio
- `shock.test.ts`: rate events, feed sanitising, injection variants
- `engine.test.ts`: the full engine on the real snapshot, determinism, portfolio property tests, and a no-look-ahead check on the backtest
- `api.test.ts`: the HTTP handlers end to end, including validation, size limits and rate limiting
- `state.test.ts`: live-state reducer (explanations stay in sync with numbers), model-reply validation, attribute escaping, client data slimming
- `ui.test.ts`: formatting, and server rendering of the page and every component (landmarks, a single `h1`, text alternatives, table captions)
- `interaction.test.ts`: the page in happy-dom with Testing Library; clicks, keys and typing, with `/api/feed` served in-process by the real handler
- `agents.test.ts`: the Gemini client (validation, retries, timeouts) and live narration, against a scripted model via `setModelClient`
- `pipeline.test.ts`: the five-call LLM desk end to end, with honest and fabricated quotes
- `tts.test.ts`: the voice route with a fake voice service
- `app.test.ts`: page, error and 404 pages, metadata routes

Coverage is measured with `c8` (`npm run test:coverage`), and CI enforces the thresholds in `.c8rc.json`.
