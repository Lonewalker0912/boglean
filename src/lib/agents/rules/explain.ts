/** Plain-language explanations in English and Hindi, built from templates (no model call). */
import { HORIZON_WEEKS, NOISE_BAND } from "../../config";
import type { Signal } from "./signals";

const HI_SECTOR: Record<string, string> = {
  Technology: "आईटी",
  "Financial Services": "बैंकिंग और वित्त",
  Energy: "ऊर्जा",
  "Communication Services": "दूरसंचार",
  "Consumer Defensive": "रोज़मर्रा के उपभोक्ता सामान",
  Industrials: "इंजीनियरिंग और निर्माण",
  "Consumer Cyclical": "ऑटो और उपभोक्ता",
  Healthcare: "दवा और स्वास्थ्य",
  "Basic Materials": "पेंट और कच्चा माल",
  Utilities: "बिजली",
};

type Named = Pick<Signal, "key" | "label">;
type Scored = Pick<Signal, "key" | "label" | "value" | "weight">;

/** The two strongest supporting and two strongest opposing signals. */
export function rankSignals<T extends Scored>(signals: T[]): { top: T[]; weakest: T[] } {
  const sorted = [...signals].sort((a, b) => b.value * b.weight - a.value * a.weight);
  return {
    top: sorted.filter((s) => s.value > 0.05).slice(0, 2),
    weakest: sorted
      .filter((s) => s.value < -0.05)
      .reverse()
      .slice(0, 2),
  };
}

/** English and Hindi explanation for a first-time investor. */
export function explain(name: string, sector: string, p: number, top: Named[], weakest: Named[]) {
  const pct = Math.round(p * 100);
  const lean =
    p >= NOISE_BAND.high ? "a slight edge to do better than" : p <= NOISE_BAND.low ? "a slight risk of doing worse than" : "roughly a coin-flip chance against";
  const en = [
    `${name} is a ${sector.toLowerCase()} company. Our desk estimates a ${pct}% chance it beats the NIFTY 50 over the next ${HORIZON_WEEKS} weeks, which means ${lean} the overall market.`,
    top.length ? `What helps: ${top.map((s) => s.label).join(" and ")}.` : "",
    weakest.length ? `What hurts: ${weakest.map((s) => s.label).join(" and ")}.` : "",
    `Over just ${HORIZON_WEEKS} weeks, prices move a lot for reasons nobody can predict, so treat this as a learning tool, not a signal to buy or sell.`,
    "This is education, not investment advice.",
  ]
    .filter(Boolean)
    .join(" ");

  const hiLean =
    p >= NOISE_BAND.high
      ? "बाज़ार से थोड़ा बेहतर करने की संभावना"
      : p <= NOISE_BAND.low
        ? "बाज़ार से थोड़ा पीछे रहने का जोखिम"
        : "बाज़ार के बराबर रहने जैसी, यानी सिक्का उछालने जैसी संभावना";
  const hi = [
    `${name} ${HI_SECTOR[sector] ?? sector} क्षेत्र की कंपनी है।`,
    `हमारे अनुमान से अगले ${HORIZON_WEEKS} हफ़्तों में इसके NIFTY 50 से बेहतर करने की संभावना ${pct}% है, यानी ${hiLean}।`,
    top.length ? `सकारात्मक बातें: ${top.map((s) => HI_LABEL[s.key] ?? s.label).join(" और ")}।` : "",
    weakest.length ? `नकारात्मक बातें: ${weakest.map((s) => HI_LABEL[s.key] ?? s.label).join(" और ")}।` : "",
    "कुछ ही हफ़्तों में शेयर की कीमतें अनपेक्षित कारणों से बहुत बदलती हैं, इसलिए इसे सीखने का साधन समझें, खरीदने या बेचने का संकेत नहीं।",
    "यह शिक्षा के लिए है, निवेश सलाह नहीं।",
  ]
    .filter(Boolean)
    .join(" ");
  return { en, hi };
}

const HI_LABEL: Record<string, string> = {
  mom1: "पिछले एक महीने का प्रदर्शन",
  mom3: "पिछले तीन महीनों का प्रदर्शन",
  range: "52 हफ़्तों की रेंज में कीमत की स्थिति",
  eps: "अनुमान की तुलना में मुनाफ़ा",
  growth: "बिक्री और मुनाफ़े की बढ़त",
  valuation: "शेयर का मूल्यांकन (P/E)",
  news: "हाल की ख़बरों का रुख",
};
