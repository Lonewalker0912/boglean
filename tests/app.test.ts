/** The Next.js entry points: the page, the error and 404 pages, and the metadata routes. */
import "./helpers/dom";
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import Home from "../src/app/page";
import ErrorPage from "../src/app/error";
import NotFound from "../src/app/not-found";
import robots from "../src/app/robots";
import sitemap from "../src/app/sitemap";
import manifest from "../src/app/manifest";
import { meta } from "../src/lib/data";
import { SITE_URL } from "../src/lib/site";

afterEach(cleanup);

test("page: renders the desk and ships only what the browser needs", () => {
  const html = renderToStaticMarkup(createElement(Home));
  assert.match(html, /Will these 16 Indian stocks beat the NIFTY 50 next month\?/);
  assert.equal(html.match(/<h1/g)?.length, 1);
  assert.ok(html.length < 400_000, `page HTML is ${html.length} bytes`);
});

test("error page: explains the failure in plain words and retries on request", () => {
  const original = console.error;
  const logged: unknown[] = [];
  console.error = (e: unknown) => logged.push(e);
  try {
    let retried = 0;
    const err = new Error("boom");
    render(createElement(ErrorPage, { error: err, retry: () => retried++ }));
    assert.ok(screen.getByRole("heading", { level: 1, name: "The desk could not load" }));
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    assert.equal(retried, 1);
    assert.equal(screen.getByRole("link", { name: "Go to the research desk" }).getAttribute("href"), "/");
    assert.ok(logged.includes(err), "the error is logged for debugging");
  } finally {
    console.error = original;
  }
});

test("404 page: says what exists and links home", () => {
  const html = renderToStaticMarkup(createElement(NotFound));
  assert.match(html, /<h1[^>]*>This page does not exist<\/h1>/);
  assert.match(html, /href="\/"/);
});

test("metadata routes: robots keeps crawlers off the API; sitemap and manifest describe the site", () => {
  const r = robots();
  assert.deepEqual(r.rules, [{ userAgent: "*", allow: "/", disallow: "/api/" }]);
  assert.equal(r.sitemap, `${SITE_URL}/sitemap.xml`);
  const [entry] = sitemap();
  assert.equal(entry.url, SITE_URL);
  assert.equal(new Date(entry.lastModified!).toISOString(), new Date(meta.asOf).toISOString());
  const m = manifest();
  assert.equal(m.short_name, "Boglean");
  assert.equal(m.start_url, "/");
  assert.ok(m.icons?.some((i) => i.type === "image/svg+xml"));
});
