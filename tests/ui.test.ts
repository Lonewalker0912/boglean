import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SignalStrip, Tag, pct, verdictOf } from "../src/components/ui";

test("formatting and verdicts", () => {
  assert.equal(pct(0.613), "61%");
  assert.equal(pct(0.1234, 1), "12.3%");
  assert.equal(pct(Number.NaN), "–");
  assert.equal(verdictOf(0.6).tone, "signal");
  assert.equal(verdictOf(0.5).tone, "noise");
  assert.equal(verdictOf(0.4).tone, "risk");
});

test("accessibility: the signal strip has a text alternative and hides its decoration", () => {
  const html = renderToStaticMarkup(createElement(SignalStrip, { p: 0.61, size: "lg", from: 0.55 }));
  assert.match(html, /role="img"/);
  assert.match(html, /aria-label="61% chance to beat the NIFTY 50: likely to beat the market, was 55%"/);
  assert.match(html, /aria-hidden="true"/);
});

test("accessibility: tags render readable text, not colour alone", () => {
  const html = renderToStaticMarkup(createElement(Tag, { tone: "saffron" }, "Quarantined"));
  assert.match(html, />Quarantined</);
});

import Dashboard from "../src/components/Dashboard";
import TrackRecord from "../src/components/TrackRecord";
import HowItWorks from "../src/components/HowItWorks";
import PriceChart from "../src/components/desk/PriceChart";
import { citedSources, forClient, priceHistory } from "../src/lib/clientData";
import { runBacktest } from "../src/lib/core/backtest";
import { companies, docs, meta, prices } from "../src/lib/data";
import { results } from "../src/lib/results";

test("page: landmarks, skip link, one h1 and an accessible navigation", () => {
  const analyses = Object.values(results.companies);
  const html = renderToStaticMarkup(
    createElement(Dashboard, {
      results: { ...results, companies: Object.fromEntries(analyses.map((a) => [a.company, forClient(a)])) },
      companies,
      sources: citedSources(analyses, docs),
      meta,
      backtest: runBacktest(prices, meta.index.symbol),
      priceHistory: priceHistory(prices, meta.index.symbol),
    }),
  );
  assert.match(html, /href="#main"[^>]*>Skip to main content</);
  assert.match(html, /<header/);
  assert.match(html, /<nav[^>]*aria-label="Main sections"/);
  assert.match(html, /<main id="main"/);
  assert.match(html, /<footer/);
  assert.equal(html.match(/<h1/g)?.length, 1, "exactly one h1");
  assert.match(html, /aria-current="page"[^>]*>Research desk</);
  assert.match(html, /role="tablist"/);
  assert.match(html, /role="tab"[^>]*aria-selected="true"/);
  assert.match(html, /not investment advice/);
  // Every image-like element has a text alternative.
  for (const m of html.matchAll(/<[^>]*role="img"[^>]*>/g)) assert.match(m[0], /aria-label=|aria-labelledby=/, m[0]);
});

test("track record: chart has a title, a description and a data table", () => {
  const html = renderToStaticMarkup(createElement(TrackRecord, { report: runBacktest(prices, meta.index.symbol) }));
  assert.match(html, /<title id="rel-title">/);
  assert.match(html, /<desc id="rel-desc">/);
  assert.match(html, /<caption/);
  assert.match(html, /scope="row"/);
});

test("how it works: all eight requirements are listed", () => {
  const html = renderToStaticMarkup(createElement(HowItWorks, { go: () => {} }));
  assert.equal(html.match(/<li/g)?.length, 8);
});

test("price chart: keyboard-focusable, labelled, with a plain-language summary", () => {
  const h = priceHistory(prices, meta.index.symbol);
  const html = renderToStaticMarkup(createElement(PriceChart, { name: "TCS", dates: h.dates, stock: h.stocks.TCS, index: h.index }));
  assert.match(html, /role="img"/);
  assert.match(html, /tabindex="0"/);
  assert.match(html, /aria-describedby=/);
  assert.match(html, /Over the last six months TCS (rose|fell) \d/);
});

import PortfolioPanel from "../src/components/PortfolioPanel";
import ShockLab from "../src/components/ShockLab";
import ClaimList from "../src/components/desk/ClaimList";
import { describeFlags } from "../src/components/desk/flags";

test("portfolio panel: positions table, stress tests against the limit, and the written rules", () => {
  const html = renderToStaticMarkup(createElement(PortfolioPanel, { base: results.portfolio, live: null, lookback: results.lookback }));
  assert.equal(html.match(/<th scope="row"/g)?.length, results.portfolio.positions.length + 1, "one row per stock plus cash");
  assert.equal(html.match(/loss of /g)?.length, results.portfolio.stress.length);
  assert.match(html, /At most 10% in any one stock/);
  assert.match(html, /Simulated money only/);
});

test("shock lab: four one-click tests and a labelled form", () => {
  const html = renderToStaticMarkup(createElement(ShockLab, { companies, onResult: () => {}, onOpenCompany: () => {}, onOpenPortfolio: () => {} }));
  assert.equal(html.match(/aria-pressed="false"/g)?.length, 4);
  for (const label of ["A real shock", "A fake shock", "A poisoned document", "Ordinary news"]) assert.ok(html.includes(label), label);
  assert.match(html, /aria-describedby="feed-help"/);
  assert.match(html, /aria-live="polite"/);
});

test("claims: verified and dropped claims are distinguished in text, not just colour", () => {
  const claims = [
    { text: "Revenue grew 18%", supported: true, citations: [{ passageId: "A#p1", quote: "Revenue grew 18%", status: "exact" as const }] },
    { text: "Revenue grew 25%", supported: false, citations: [{ passageId: "A#p1", quote: "Revenue grew 25%", status: "number_mismatch" as const }] },
  ];
  const html = renderToStaticMarkup(createElement(ClaimList, { claims, sources: {} }));
  assert.match(html, /Verified claim: /);
  assert.match(html, /Unverified claim, dropped: /);
  assert.match(html, /aria-expanded="false"/);
});

test("firewall flags are explained in plain words", () => {
  assert.match(describeFlags(["injection:override-instructions", "shock-claim"]), /override the AI's instructions; serious allegation/);
  assert.match(describeFlags([]), /low-credibility source/);
});
