# Signal Desk: an AI research desk that is right, sourced and hard to fool

Built for **promptwaves** (jsmyn.labs), 9–10 Dec 2026. Problem statement: *Signal in the Noise*.

> 🚧 In progress during the hackathon.

## What it does

A multi-agent research desk over the provided anonymised NSE dataset:

1. **Researches**: reads filings, prices, news and sentiment for each company.
2. **Debates**: bull, bear and skeptic agents argue; a judge agent forms the thesis.
3. **Forecasts**: a direction with a calibrated probability (e.g. "62% to beat the index in 4 weeks").
4. **Cites everything**: every claim links to a document passage; citations are verified in code and unsupported claims are dropped.
5. **Rejects manipulation**: prompt-injection detection, source credibility, coordinated-hype clustering and corroboration checks before anything reaches the agents.
6. **Manages risk**: a long-only paper portfolio with position, sector and cash limits, de-risked until it passes stress tests.
7. **Explains simply**: plain language for first-time investors.
8. **Stays within guardrails**: education, not advice. Paper trades only.

## Architecture

| Module | File | Role |
|---|---|---|
| Citation verifier | `src/lib/core/citations.ts` | Splits docs into passages; checks each quote exists verbatim (numbers must match exactly) |
| Manipulation firewall | `src/lib/core/manipulation.ts` | Injection patterns, hidden text, rumour/shock language, hype clusters, corroboration |
| Calibration | `src/lib/core/calibration.ts` | Log-odds pooling of agent views, shrinkage toward base rate, Brier score |
| Portfolio engine | `src/lib/core/portfolio.ts` | Edge/vol sizing, caps, stress tests, Sharpe, max drawdown, backtest |

## Run locally

```bash
npm install
cp .env.example .env.local   # add API keys
npm run dev
npm test
```

## Disclosure

- **AI coding assistant:** this project was built with **Claude Code** (Anthropic, Claude Opus 5.5), directed by the participant.
- **Models used at runtime:** _to be filled in_.
- **Data:** only the organiser-provided dataset is used for market facts. No external market data; no attempt to de-anonymise companies or dates.

## ⚠️ Disclaimer

This is an educational research tool, **not investment advice**. All trades are simulated (paper trading). Forecasts are probabilistic and can be wrong. Past performance does not guarantee future results.
