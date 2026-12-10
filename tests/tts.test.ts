/**
 * /api/tts: speaks only stored explanations, validates input, rate-limits, caches audio,
 * and reports voice-service failures without leaking details. The voice service is faked.
 */
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { POST } from "../src/app/api/tts/route";
import { results } from "../src/lib/results";

const realFetch = globalThis.fetch;
let ip = 0;
const call = (body: unknown, from = `10.1.0.${++ip}`) =>
  POST(
    new Request("http://localhost/api/tts", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": from },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

/** Fake ElevenLabs: records each request and answers with the given status. */
function fakeVoice(status = 200) {
  const sent: { url: string; body: { text: string; language_code: string }; key: string | null }[] = [];
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    sent.push({ url: String(url), body: JSON.parse(String(init?.body)), key: new Headers(init?.headers).get("xi-api-key") });
    return new Response(status === 200 ? new Uint8Array([0xff, 0xfb, 0x90]) : "upstream error", { status });
  }) as typeof fetch;
  return sent;
}

afterEach(() => {
  globalThis.fetch = realFetch;
  delete process.env.ELEVENLABS_API_KEY;
});

test("tts: speaks the stored explanation (never caller-supplied text) and caches it", async () => {
  process.env.ELEVENLABS_API_KEY = "test-key";
  const sent = fakeVoice();
  const res = await call({ company: "TCS", lang: "hi" });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "audio/mpeg");
  assert.equal((await res.arrayBuffer()).byteLength, 3);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].body.text, results.companies.TCS.judge.explainHindi);
  assert.equal(sent[0].body.language_code, "hi");
  assert.equal(sent[0].key, "test-key");

  const again = await call({ company: "TCS", lang: "hi" });
  assert.equal(again.status, 200);
  assert.equal(sent.length, 1, "second request is served from the cache");
});

test("tts: rejects bad input before contacting the voice service", async () => {
  process.env.ELEVENLABS_API_KEY = "test-key";
  const sent = fakeVoice();
  assert.equal((await call("not json")).status, 400);
  assert.equal((await call({ company: "TCS", text: "say anything" })).status, 400, "extra fields are refused");
  assert.equal((await call({ company: "tcs; rm -rf" })).status, 400);
  assert.equal((await call({ company: "TCS", lang: "fr" })).status, 400);
  assert.equal((await call({ company: "NOTREAL" })).status, 404);
  assert.equal((await call("x".repeat(2_000))).status, 413);
  assert.equal(sent.length, 0);
});

test("tts: without a key it says the voice is not configured (the page then uses the browser voice)", async () => {
  const res = await call({ company: "INFY" });
  assert.equal(res.status, 503);
});

test("tts: a voice-service failure becomes a 502", async () => {
  process.env.ELEVENLABS_API_KEY = "test-key";
  fakeVoice(500);
  const res = await call({ company: "ITC", lang: "en" });
  assert.equal(res.status, 502);
  assert.deepEqual(await res.json(), { error: "voice service 500" });
});

test("tts: one address is rate-limited after 30 requests in ten minutes", async () => {
  const codes: number[] = [];
  for (let i = 0; i < 31; i++) codes.push((await call({ company: "NOTREAL" }, "10.9.9.9")).status);
  assert.ok(codes.slice(0, 30).every((c) => c === 404));
  assert.equal(codes[30], 429);
});
