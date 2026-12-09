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
  const html = renderToStaticMarkup(createElement(Tag, { tone: "saffron", children: "Quarantined" }));
  assert.match(html, />Quarantined</);
});
