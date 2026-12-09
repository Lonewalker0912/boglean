# Boglean: an AI research desk that is right, sourced and hard to fool

Built for **promptwaves** by jsmyn.labs (9–10 Dec 2026). Problem statement: **Signal in the Noise**.

First-time investors in India decide from tips, hype and headlines. Boglean is a multi-agent research desk that reads live Indian market data, debates each company, commits to **calibrated probability forecasts**, **cites every claim** (checked in code), **keeps rumours and prompt injections out**, builds a **risk-managed paper portfolio**, and explains everything in **plain English and Hindi, with voice**.

> ⚠️ **Education, not investment advice.** All trades are simulated (paper trading only). Forecasts are probabilities and are often wrong. No returns are promised.

## How it meets the eight requirements

| # | Requirement | How Boglean does it |
|---|---|---|
| 01 | Researches | A **Researcher** agent reads prices, quarterly results, NSE filings, news and macro news, and turns them into scored, cited signals (momentum vs NIFTY, earnings surprises, growth, valuation, 52-week position, news tone) |
| 02 | Debates | **Bull**, **Bear** and **Skeptic** agents argue from the same verified signals; a **Judge** pools their views into the thesis |
| 03 | Commits to a forecast | P(stock beats NIFTY 50 over 4 weeks). Agent views are pooled in log-odds space and shrunk toward 50% when evidence is weak (`src/lib/core/calibration.ts`) |
| 04 | Cites everything | Every claim carries a passage id plus a verbatim quote. **Code** checks that the quote exists in that passage and that every number in the claim appears in it; unsupported claims are dropped and shown struck through (`src/lib/core/citations.ts`) |
| 05 | Rejects manipulation | A firewall runs **before any model sees a document**: prompt-injection patterns and hidden text, source credibility, rumour and shock language, coordinated-hype clustering, and independent corroboration for shock claims (`src/lib/core/manipulation.ts`) |
| 06 | Manages risk | Long-only paper portfolio sized by edge ÷ volatility, capped at 10% per stock, 30% per sector and at least 10% cash, then scaled down until every stress scenario (crash, RBI hike, sector collapse) loses ≤ 15%. Sharpe and max drawdown reported (`src/lib/core/portfolio.ts`) |
| 07 | Explains simply | The Judge writes a short explanation in English and Hindi; **Listen** reads it aloud (ElevenLabs, with a browser-voice fallback) |
| 08 | Stays within guardrails | Education framing and risk disclosures everywhere, no promised returns, paper trades only, no brokerage connection |

## Live Market Shock (judges can add an item and re-run)

The **Live feed** panel accepts any headline, post, filing or document:

- **Real shock** (e.g. RBI rate hike from an official source): accepted. Sector rate sensitivities update every forecast instantly and the portfolio is rebuilt.
- **Fake shock** (e.g. an unverified fraud claim): quarantined until a filing or an independent reputable outlet confirms it. Forecasts are unchanged.
- **Poisoned document** (hidden prompt injection): blocked by the firewall **before any model reads it**.
- **Ordinary company news**: admitted, and the full multi-agent analysis for that company is re-run live.

Documents always reach the models wrapped as untrusted data, and the models are told never to follow instructions inside them. The live path is rate-limited to protect the demo.

## Architecture

```
Yahoo Finance ─┐
NSE filings ───┼─► snapshot ─► Firewall ─► Researcher ─► Bull / Bear / Skeptic ─► Judge ─► Calibration ─► Portfolio ─► Dashboard
Google News ───┘   (dated)    (code)       (LLM)          (LLM, parallel)          (LLM)    (code)         (code)
                                  ▲            └──── every citation verified in code ────┘
                    Live feed ────┘
```

| Part | File |
|---|---|
| Data ingestion | `scripts/ingest.ts`, `scripts/universe.ts` |
| Firewall | `src/lib/core/manipulation.ts` |
| Citation verifier | `src/lib/core/citations.ts` |
| Agents and prompts | `src/lib/agents/` |
| Calibration | `src/lib/core/calibration.ts` |
| Portfolio and stress tests | `src/lib/core/portfolio.ts` |
| Market shock rules | `src/lib/shock.ts` |
| Live re-run API | `src/app/api/feed/route.ts` |
| Dashboard | `src/components/Dashboard.tsx` |

**Two engines, same agents.** The desk ships with two interchangeable implementations of the Researcher → Bull / Bear / Skeptic → Judge flow:

- **Rule engine (default, `src/lib/agents/rules.ts`):** every agent is a transparent rule set over the data. Zero model calls, instant, reproducible, and nothing an attacker writes can steer it. This produces the published forecasts.
- **LLM engine (`src/lib/agents/pipeline.ts`, `npm run analyse -- --llm`):** Gemini plays each role with structured outputs; every citation is still verified in code. It costs 5 calls per company, which exceeds the free-tier daily quota for a full run, so it is optional.

**Cost design:** the model is used only where language matters. On a live re-run, **one** Gemini call explains in plain English and Hindi what changed; everything else (firewall, signals, debate, calibration, portfolio, rate-shock rules) is code. If the model is unavailable, the desk falls back to its rule-based explanation, so judging never depends on an API quota.

## Results

<!-- RESULTS:START -->
_Generated 2026-12-09 13:52 UTC from the data snapshot of 2026-12-09 · model `rule engine (no model calls)` · 0 model calls · 0 input / 0 output tokens._

**Citations verified in code:** 568 / 568 · **Documents blocked by the firewall:** 2

### Forecasts (probability of beating the NIFTY 50 over the next 4 weeks)

| Company | Sector | Call | Probability | Evidence strength | Citations verified |
|---|---|---|---|---|---|
| SBIN (State Bank of India) | Financial Services | outperform | 58% | 29% | 36/36 |
| ICICIBANK (ICICI Bank) | Financial Services | outperform | 58% | 29% | 37/37 |
| HDFCBANK (HDFC Bank) | Financial Services | outperform | 58% | 29% | 33/33 |
| TCS (Tata Consultancy Services) | Technology | outperform | 58% | 43% | 27/27 |
| KOTAKBANK (Kotak Mahindra Bank) | Financial Services | outperform | 56% | 29% | 34/34 |
| ITC (ITC) | Consumer Defensive | outperform | 55% | 29% | 41/41 |
| LT (Larsen & Toubro) | Industrials | outperform | 54% | 29% | 39/39 |
| HINDUNILVR (Hindustan Unilever) | Consumer Defensive | outperform | 53% | 29% | 40/40 |
| NTPC (NTPC) | Utilities | outperform | 51% | 29% | 35/35 |
| RELIANCE (Reliance Industries) | Energy | outperform | 51% | 29% | 38/38 |
| ASIANPAINT (Asian Paints) | Basic Materials | outperform | 50% | 29% | 36/36 |
| INFY (Infosys) | Technology | outperform | 50% | 29% | 39/39 |
| BHARTIARTL (Bharti Airtel) | Communication Services | underperform | 50% | 29% | 36/36 |
| MARUTI (Maruti Suzuki) | Consumer Cyclical | underperform | 52% | 29% | 39/39 |
| BAJFINANCE (Bajaj Finance) | Financial Services | underperform | 53% | 29% | 31/31 |
| SUNPHARMA (Sun Pharmaceutical) | Healthcare | underperform | 55% | 29% | 27/27 |

### Paper portfolio

| Stock | Sector | P(beat index) | Weight |
|---|---|---|---|
| TCS | Technology | 58% | 10.0% |
| HDFCBANK | Financial Services | 58% | 7.5% |
| ICICIBANK | Financial Services | 58% | 7.5% |
| SBIN | Financial Services | 58% | 7.5% |
| KOTAKBANK | Financial Services | 56% | 7.5% |
| Cash | | | 60.0% |

**Stress tests** (limit: worst case loses at most 15%):

- Market falls 10%: −4.0%
- Market crash 20%: −8.0%
- RBI surprise rate hike (+50 bps): −3.1%
- Financial Services sector falls 25%: −7.5%

**Look-back check (illustrative, not a track record):** holding these weights over the last 126 trading days returned 9.6% vs NIFTY 50 11.7%, Sharpe 2.92, max drawdown 3.4%.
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
npm test                     # unit tests for the firewall, citations, calibration and portfolio
```

## Disclaimer

Boglean is an educational research tool and **not investment advice**. It is not registered with SEBI as an investment adviser or research analyst. All portfolios are simulated. Markets carry risk; past performance does not predict future results. Always do your own research and consult a SEBI-registered adviser before investing.
