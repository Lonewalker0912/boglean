/** Shared artwork for the generated social preview and app icons (rendered by next/og). */
export const INK = "#14213d";
export const SIGNAL = "#0b7259";
export const PAPER = "#eef1f5";
export const SAFFRON = "#f2b705";

/** The logo mark: an ink tile, the hatched "too close to call" band, and a signal dot. */
export function Mark({ size }: { size: number }) {
  const u = size / 64;
  return (
    <div style={{ width: size, height: size, borderRadius: 15 * u, background: INK, display: "flex", position: "relative" }}>
      <div
        style={{
          position: "absolute",
          left: 12 * u,
          top: 12 * u,
          width: 40 * u,
          height: 40 * u,
          borderRadius: 5 * u,
          background: "repeating-linear-gradient(135deg, #c9d1de 0 2px, #ffffff 2px 7px)",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: 26 * u,
          top: 18 * u,
          width: 28 * u,
          height: 28 * u,
          borderRadius: 999,
          background: SIGNAL,
          border: `${4 * u}px solid ${INK}`,
        }}
      />
    </div>
  );
}
