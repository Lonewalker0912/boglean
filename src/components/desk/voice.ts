/**
 * Read-aloud for explanations: ElevenLabs audio from /api/tts when available,
 * falling back to the browser's own speech synthesis.
 */

function browserSpeak(text: string, lang: "en-IN" | "hi-IN") {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  const v = window.speechSynthesis.getVoices().find((x) => x.lang === lang);
  if (v) u.voice = v;
  window.speechSynthesis.speak(u);
}
const audioCache = new Map<string, string>();
let current: HTMLAudioElement | null = null;

export async function speak(company: string, lang: "en" | "hi", text: string, live: boolean) {
  current?.pause();
  if (typeof window !== "undefined") window.speechSynthesis?.cancel();
  if (!live) {
    const id = `${company}:${lang}`;
    try {
      let url = audioCache.get(id);
      if (!url) {
        const r = await fetch("/api/tts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ company, lang }) });
        if (!r.ok) throw new Error(String(r.status));
        url = URL.createObjectURL(await r.blob());
        audioCache.set(id, url);
      }
      current = new Audio(url);
      await current.play();
      return;
    } catch {
      /* fall back to the browser voice */
    }
  }
  browserSpeak(text, lang === "hi" ? "hi-IN" : "en-IN");
}
