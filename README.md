# Boglean: an AI research desk that is right, sourced and hard to fool

Built for **promptwaves** by jsmyn.labs (9–10 Dec 2026). Problem statement: **Signal in the Noise**.

First-time investors in India decide from tips, hype and headlines. Boglean is a multi-agent research desk that reads live Indian market data, debates each company, commits to **calibrated probability forecasts**, **cites every claim** (checked in code), **keeps rumours and prompt injections out**, builds a **risk-managed paper portfolio**, and explains everything in **plain English and Hindi, with voice**.

**Live demo: https://boglean.vercel.app** · [Architecture](ARCHITECTURE.md) · [Security](SECURITY.md) · MIT licence

![The research desk: 16 companies with signal strips, and one company's forecast, explanation and six-month chart](docs/desk.png)

## For evaluators: a two-minute tour

1. **Test it live** (yellow button, or [boglean.vercel.app/#shock](https://boglean.vercel.app/#shock)). Each ready-made test runs as soon as you click it:
   - **A real shock:** an RBI rate hike from an official source is admitted, every forecast is re-scored and the portfolio is rebuilt.
   - **A fake shock:** an anonymous fraud claim is quarantined until a filing or a second reputable outlet confirms it.
   - **A poisoned document:** a hidden instruction to the AI is blocked before any model sees it.
   - **Ordinary news:** that company's research is re-run live.

   You can also write your own item.
2. **Research desk:** pick a company, then open the **Debate**, **Evidence** (every quote is checked against its source) and **Firewall** tabs. **Plain words** switches to Hindi and can read aloud.
3. **Portfolio:** position and sector caps, four stress tests against a 15% loss limit, and a look-back check.
4. **Track record:** a year-long walk-forward test of the forecasts with a calibration chart, reported honestly.
5. **How it works:** each of the eight requirements, with a link to where it is shown.

![Test it live: a fake fraud claim is quarantined and the forecasts are left unchanged](docs/test-it-live.png)

> ⚠️ **Education, not investment advice.** All trades are simulated (paper trading only). Forecasts are probabilities and are often wrong. No returns are promised.

## How it meets the eight requirements

| # | Requirement | How Boglean does it |
|---|---|---|
| 01 | Researches | A **Researcher** agent reads prices, quarterly results, NSE filings, news and macro news, and turns them into scored, cited signals (momentum vs NIFTY, earnings surprises, growth, valuation, 52-week position, news tone) |
| 02 | Debates | **Bull**, **Bear** and **Skeptic** agents argue from the same verified signals; a **Judge** pools their views into the thesis |
| 03 | Commits to a forecast | P(stock beats NIFTY 50 over 4 weeks). Agent views are pooled in log-odds space and shrunk toward 50% when evidence is weak (`src/lib/core/calibration.ts`). A walk-forward backtest with Brier score and calibration chart checks it (`src/lib/core/backtest.ts`) |
| 04 | Cites everything | Every claim carries a passage id plus a verbatim quote. **Code** checks that the quote exists in that passage and that every number in the claim appears in it; unsupported claims are dropped and shown struck through (`src/lib/core/citations.ts`) |
| 05 | Rejects manipulation | A firewall runs **before any model sees a document**: prompt-injection patterns and hidden text, source credibility, rumour and shock language, coordinated-hype clustering, and independent corroboration for shock claims (`src/lib/core/manipulation.ts`) |
| 06 | Manages risk | Long-only paper portfolio sized by edge ÷ volatility, capped at 10% per stock, 30% per sector and at least 10% cash, then scaled down until every stress scenario (crash, RBI hike, sector collapse) loses ≤ 15%. Sharpe and max drawdown reported (`src/lib/core/portfolio.ts`) |
| 07 | Explains simply | The Judge writes a short explanation in English and Hindi; **Listen** reads it aloud (ElevenLabs, with a browser-voice fallback) |
| 08 | Stays within guardrails | Education framing and risk disclosures everywhere, no promised returns, paper trades only, no brokerage connection |

## Live Market Shock (judges can add an item and re-run)

**Test it live** accepts any headline, post, filing or document:

- **Real shock** (e.g. RBI rate hike from an official source): accepted. Sector rate sensitivities update every forecast instantly and the portfolio is rebuilt.
- **Fake shock** (e.g. an unverified fraud claim): quarantined until a filing or an independent reputable outlet confirms it. Forecasts are unchanged.
- **Poisoned document** (hidden prompt injection): blocked by the firewall **before any model reads it**.
- **Ordinary company news**: admitted, and the full multi-agent analysis for that company is re-run live.

Every re-run also rewrites the plain-language explanations, so the text always matches the new numbers. A grey ghost dot on each signal strip shows where the forecast was before.

Documents always reach the models wrapped as untrusted data, and the models are told never to follow instructions inside them. The live path is rate-limited to protect the demo.

## Architecture

```
Yahoo Finance ─┐
NSE filings ───┼─► snapshot ─► Firewall ─► Researcher ─► Bull / Bear / Skeptic ─► Judge ─► Calibration ─► Portfolio ─► Dashboard
Google News ───┘   (dated)    (code)     (rules or LLM)   (rules or LLM)         (rules or LLM) (code)      (code)
                                  ▲            └──── every citation verified in code ────┘
                    Live feed ────┘
```

| Part | File |
|---|---|
| Data ingestion | `scripts/ingest.ts`, `scripts/universe.ts` |
| Firewall | `src/lib/core/manipulation.ts` |
| Citation verifier | `src/lib/core/citations.ts` |
| Rule engine (default agents) | `src/lib/agents/rules/` |
| LLM engine, prompts and reply validation | `src/lib/agents/pipeline.ts`, `prompts.ts`, `validate.ts` |
| All thresholds | `src/lib/config.ts` |
| Walk-forward backtest | `src/lib/core/backtest.ts` |
| Calibration | `src/lib/core/calibration.ts` |
| Portfolio and stress tests | `src/lib/core/portfolio.ts` |
| Market shock rules | `src/lib/shock.ts` |
| Live feed logic and API | `src/lib/feed.ts`, `src/app/api/feed/route.ts` |
| Request validation and rate limits | `src/lib/api/` |
| Dashboard | `src/components/` |

**Two engines, same agents.** The desk ships with two interchangeable implementations of the Researcher → Bull / Bear / Skeptic → Judge flow:

- **Rule engine (default, `src/lib/agents/rules/`):** every agent is a transparent rule set over the data. Zero model calls, instant, reproducible, and nothing an attacker writes can steer it. This produces the published forecasts.
- **LLM engine (`src/lib/agents/pipeline.ts`, `npm run analyse -- --llm`):** Gemini plays each role with structured outputs. Every reply is validated (probabilities clamped, text length-capped) and every citation is still verified in code. It costs 5 calls per company, which exceeds the free-tier daily quota for a full run, so it is optional.

**Cost design:** the model is used only where language matters. On a live re-run, **one** Gemini call explains in plain English and Hindi what changed; everything else (firewall, signals, debate, calibration, portfolio, rate-shock rules) is code. If the model is unavailable or takes longer than 8 seconds, the desk falls back to its rule-based explanation, so judging never depends on an API quota.

## Results

<!-- RESULTS:START -->
_Generated 2026-12-09 13:53 UTC from the data snapshot of 2026-12-09 · model `rule engine (no model calls)` · 0 model calls · 0 input / 0 output tokens._

**Citations verified in code:** 568 / 568 · **Documents blocked by the firewall:** 2

### Forecasts (probability of beating the NIFTY 50 over the next 4 weeks)

| Company | Sector | Call | Probability | Evidence strength | Citations verified |
|---|---|---|---|---|---|
| SBIN (State Bank of India) | Financial Services | outperform | 61% | 60% | 36/36 |
| ICICIBANK (ICICI Bank) | Financial Services | outperform | 61% | 60% | 37/37 |
| HDFCBANK (HDFC Bank) | Financial Services | outperform | 60% | 60% | 33/33 |
| TCS (Tata Consultancy Services) | Technology | outperform | 59% | 60% | 27/27 |
| KOTAKBANK (Kotak Mahindra Bank) | Financial Services | outperform | 58% | 60% | 34/34 |
| ITC (ITC) | Consumer Defensive | outperform | 56% | 60% | 41/41 |
| LT (Larsen & Toubro) | Industrials | outperform | 55% | 60% | 39/39 |
| HINDUNILVR (Hindustan Unilever) | Consumer Defensive | outperform | 54% | 60% | 40/40 |
| NTPC (NTPC) | Utilities | outperform | 52% | 60% | 35/35 |
| RELIANCE (Reliance Industries) | Energy | outperform | 51% | 60% | 38/38 |
| ASIANPAINT (Asian Paints) | Basic Materials | outperform | 50% | 60% | 36/36 |
| INFY (Infosys) | Technology | outperform | 50% | 60% | 39/39 |
| BHARTIARTL (Bharti Airtel) | Communication Services | underperform | 51% | 60% | 36/36 |
| MARUTI (Maruti Suzuki) | Consumer Cyclical | underperform | 53% | 60% | 39/39 |
| BAJFINANCE (Bajaj Finance) | Financial Services | underperform | 54% | 60% | 31/31 |
| SUNPHARMA (Sun Pharmaceutical) | Healthcare | underperform | 57% | 51% | 27/27 |

### Paper portfolio

| Stock | Sector | P(beat index) | Weight |
|---|---|---|---|
| TCS | Technology | 59% | 10.0% |
| ITC | Consumer Defensive | 56% | 9.6% |
| HDFCBANK | Financial Services | 60% | 7.5% |
| ICICIBANK | Financial Services | 61% | 7.5% |
| SBIN | Financial Services | 61% | 7.5% |
| KOTAKBANK | Financial Services | 58% | 7.5% |
| LT | Industrials | 55% | 7.5% |
| Cash | | | 42.9% |

**Stress tests** (limit: worst case loses at most 15%):

- Market falls 10%: −5.7%
- Market crash 20%: −11.4%
- RBI surprise rate hike (+50 bps): −4.0%
- Financial Services sector falls 25%: −7.5%

**Look-back check (illustrative, not a track record):** holding these weights over the last 126 trading days returned 11.0% vs NIFTY 50 11.7%, Sharpe 2.54, max drawdown 4.7%.
<!-- RESULTS:END -->

## Data sources

All market facts come from these public sources, captured in a dated snapshot (`data/snapshot/`). Each document links back to its original:

- **Yahoo Finance** via the open-source [`yahoo-finance2`](https://github.com/gadicc/node-yahoo-finance2) library (the same source as `yfinance`): daily prices, NIFTY 50 index, valuation, quarterly results and ratios
- **NSE corporate announcements** ([nseindia.com](https://www.nseindia.com)): company filings
- **Google News RSS**: recent headlines, each linked to the original publisher

Coverage: 16 NIFTY 50 companies across 10 sectors.

## AI disclosure

- **AI coding assistant:** this project was built with **Claude Code** (Anthropic, Claude Opus 5.5), directed by the participant.
- **Models used at runtime:** Google **Gemini 3.5 Flash-Lite** (free tier) for the plain-language explanation on live re-runs, and optionally for the full LLM engine; **ElevenLabs** (`eleven_flash_v2_5`) for voice. Published forecasts come from the rule engine (no model).

## Run locally

```bash
npm install
cp .env.example .env.local   # add GEMINI_API_KEY (and optionally ELEVENLABS_API_KEY)
npm run ingest               # fetch a fresh data snapshot
npm run analyse              # run the research desk over all companies
npm run report               # write the results into this README
npm run dev                  # http://localhost:3000
npm test                     # 85 tests, about 6 seconds, no network or API keys needed
npm run test:coverage        # the same, with a coverage report (fails below the thresholds)
npm run check                # typecheck + lint (incl. accessibility rules) + format check + tests with coverage
```

## Testing and quality

- **85 automated tests in 10 files** (`node:test` via `tsx`). They need no network and no API keys: the AI model and the voice service are replaced by scripted fakes.
- **Coverage: 98.6% of lines, 94.8% of functions, 86.8% of branches** across all of `src/`, measured with `c8`. CI fails if lines drop below 95%, functions below 90% or branches below 80%.
- **What is tested:**
  - **Interaction:** the whole page in a browser-like DOM (happy-dom with Testing Library), used the way a person would:
    - choosing companies and filtering by sector
    - keyboard tabs (arrow keys, Home, End)
    - Hindi mode and the read-aloud fallback
    - every menu section and deep links
    - all four live tests through the real API handler, then Undo
    - error and network-failure messages
    - reading the price chart with the keyboard
  - **The AI desk, against a scripted model:**
    - five calls per company
    - fabricated quotes dropped in code, and debaters only see verified facts
    - absurd probabilities still give bounded forecasts
    - rate limits retried, permanent errors not retried
    - slow narration times out at 8 seconds
  - **APIs, end to end:**
    - blocked rumours and quarantined injections
    - RBI rate updates; rate claims are only confirmed by a report of the same move
    - company re-runs
    - input validation, size limits and rate limits
    - text-to-speech speaks only stored text and caches it
  - **The full engine on the real data snapshot:** bounded probabilities, every citation verified, deterministic output
  - **Property tests:** 300 random portfolios never break the position, sector, cash or stress limits
  - **Backtest:** a no-look-ahead check
  - **Rendering and pages:**
    - landmarks, a single `h1`, text alternatives for every chart, tables with captions
    - error and 404 pages
    - sitemap, robots and manifest
- **CI on every push** (GitHub Actions): typecheck, ESLint (Next.js rules plus `jsx-a11y` accessibility rules as errors), the Prettier format check, the tests with coverage thresholds, and a production build. Strict TypeScript, with no `any` in the codebase.
- **One config file** (`src/lib/config.ts`) holds every threshold, so the engine, portfolio and UI copy can never disagree.

**Measured on the production build:**

| Check | Result |
|---|---|
| Lighthouse, desktop | Performance 100, Accessibility 100, Best Practices 100, SEO 100 |
| Lighthouse, mobile (simulated slow 4G) | Performance 94–95, Accessibility 100, Best Practices 100, SEO 100 |
| axe-core (WCAG 2.2 AA and best practice), 14 views and states incl. mobile and live-test results | 0 violations |
| First load (HTML, compressed) | about 52 KB: the page sends only the fields it renders and the sources that claims cite |

## Track record (walk-forward backtest)

The **Track record** view replays the desk's price signals every week over the past year. It uses only prices known on each day, then checks whether each stock actually beat the NIFTY 50 over the following 4 weeks. It reports the Brier score against a coin flip, the directional hit rate and a calibration chart. The honest result is that price signals alone have no reliable 4-week edge. That is why the desk shrinks every forecast toward 50% and only buys when several kinds of evidence agree. Because of the shrinking, the Brier score stays close to the coin-flip mark.

## Accessibility

Boglean is built to WCAG 2.2 AA:

- **Keyboard:** every control is a real button, link or form field. A "Skip to main content" link comes first, and focus moves to the new view when you switch sections. Company tabs follow the WAI-ARIA tabs pattern (arrow keys, Home and End).
- **Screen readers:** landmarks (`header`, `nav`, `main`, `footer`) and a heading for every view. Every chart has a text alternative: signal strips read as "61% chance to beat the NIFTY 50: likely to beat the market, was 55%". The allocation bar lists every holding, and the portfolio table has a caption and header scopes. Live results are announced through `aria-live` regions, and errors use `role="alert"`.
- **Not colour alone:** every verdict is also written out ("Likely to beat the market", "Quarantined", "Quote found in source"). Verified and dropped claims are labelled in text as well as by dot colour.
- **Verified:** 0 axe-core violations across every view, and Lighthouse Accessibility 100.
- **Contrast and focus:** all text meets at least 4.5:1 contrast, and focus rings are thick, high-contrast and always visible.
- **Motion and modes:** animation and smooth scrolling switch off under `prefers-reduced-motion`, and there is Windows High Contrast (`forced-colors`) support.
- **Language:** Hindi text is marked `lang="hi"` and set in a proper Devanagari typeface. Every explanation can be heard aloud in English or Hindi.
- **Charts:** colours were checked for colour-blind separation. Lines are labelled directly, every chart has a written summary, and the price chart can be read with the arrow keys.

## Disclaimer

Boglean is an educational research tool and **not investment advice**. It is not registered with SEBI as an investment adviser or research analyst. All portfolios are simulated. Markets carry risk; past performance does not predict future results. Always do your own research and consult a SEBI-registered adviser before investing.
