import { ImageResponse } from "next/og";
import { INK, Mark, PAPER, SAFFRON, SIGNAL } from "./brand";

export const alt = "Boglean: an AI research desk for Indian stocks that cites every claim and blocks rumours";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Social preview: the question the site answers, and a signal strip leaning toward "beats market". */
export default function OpengraphImage() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", background: PAPER, display: "flex", flexDirection: "column", padding: 72, color: INK }}>
      <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
        <Mark size={72} />
        <div style={{ fontSize: 52, fontWeight: 800 }}>Boglean</div>
      </div>
      <div style={{ fontSize: 60, fontWeight: 800, lineHeight: 1.1, marginTop: 56, maxWidth: 980 }}>Will these Indian stocks beat the NIFTY 50 next month?</div>
      <div style={{ fontSize: 30, marginTop: 24, color: "#4d5569" }}>Sourced, calibrated forecasts. Rumours and planted instructions blocked.</div>
      <div style={{ display: "flex", position: "relative", marginTop: 64, height: 24, width: 1056, borderRadius: 12, background: "#d6dce6" }}>
        <div
          style={{
            position: "absolute",
            left: 396,
            width: 264,
            top: 0,
            bottom: 0,
            background: "repeating-linear-gradient(135deg, rgba(20,33,61,0.25) 0 2px, transparent 2px 10px)",
          }}
        />
        <div style={{ position: "absolute", left: 790, top: -12, width: 48, height: 48, borderRadius: 999, background: SIGNAL, border: "6px solid white" }} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", width: 1056, marginTop: 16, fontSize: 24, color: "#4d5569" }}>
        <span>Trails market</span>
        <span>Too close to call</span>
        <span style={{ color: SIGNAL, fontWeight: 700 }}>61% beats market</span>
      </div>
      <div style={{ display: "flex", marginTop: "auto", fontSize: 22, color: INK }}>
        <span style={{ background: SAFFRON, padding: "6px 14px", borderRadius: 8 }}>Education only. Paper trading. Not investment advice.</span>
      </div>
    </div>,
    size,
  );
}
