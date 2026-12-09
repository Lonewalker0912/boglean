import { results } from "@/lib/results";

// POST /api/tts { company, lang: "en" | "hi" } -> audio/mpeg
// Only speaks the stored plain-language explanations (never arbitrary text), so the voice credits can't be abused.
const VOICE = process.env.ELEVENLABS_VOICE_ID ?? "Xb7hH8MSUJpSbSDYk0k2"; // "Alice - Clear, Engaging Educator" (premade)
const MODEL = process.env.ELEVENLABS_MODEL_ID ?? "eleven_flash_v2_5"; // multilingual, supports Hindi, half-cost

const cache = new Map<string, ArrayBuffer>();

export async function POST(req: Request) {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) return Response.json({ error: "voice not configured" }, { status: 503 });
  const { company, lang } = (await req.json().catch(() => ({}))) as { company?: string; lang?: string };
  const a = company ? results.companies[company] : undefined;
  if (!a) return Response.json({ error: "unknown company" }, { status: 404 });
  const text = lang === "hi" ? a.judge.explainHindi : a.judge.explainEnglish;

  const id = `${company}:${lang}`;
  let audio = cache.get(id);
  if (!audio) {
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE}?output_format=mp3_44100_64`, {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({ text, model_id: MODEL, language_code: lang === "hi" ? "hi" : "en" }),
    });
    if (!res.ok) return Response.json({ error: `voice service ${res.status}` }, { status: 502 });
    audio = await res.arrayBuffer();
    cache.set(id, audio);
  }
  return new Response(audio, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "public, max-age=86400" } });
}
