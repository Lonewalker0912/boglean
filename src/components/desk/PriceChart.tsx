"use client";

import { useId, useState } from "react";
import { pct } from "../ui";

const W = 640;
const H = 220;
const PAD = { l: 44, r: 92, t: 12, b: 28 };

const fmtDate = (d: string, long = false) =>
  new Date(d).toLocaleDateString("en-IN", long ? { day: "numeric", month: "short", year: "numeric" } : { month: "short" });

/**
 * The company against the NIFTY 50 over the last six months, both rebased to 100.
 * Lines are labelled at their ends; hovering, or focusing and using the arrow keys, shows the values for a day.
 */
export default function PriceChart({ name, dates, stock, index }: { name: string; dates: string[]; stock: number[]; index: number[] }) {
  const [at, setAt] = useState<number | null>(null);
  // Values are announced to screen readers only when read with the keyboard, not on every mouse move.
  const [viaKey, setViaKey] = useState(false);
  const titleId = useId();
  const n = dates.length;
  const all = [...stock, ...index];
  const lo = Math.floor(Math.min(...all) / 5) * 5;
  const hi = Math.ceil(Math.max(...all) / 5) * 5;
  const x = (i: number) => PAD.l + (i / (n - 1)) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + (1 - (v - lo) / (hi - lo || 1)) * (H - PAD.t - PAD.b);
  const path = (s: number[]) => s.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const step = (hi - lo) / 5 >= 10 ? 10 : 5;
  const ticks: number[] = [];
  for (let v = lo; v <= hi; v += step) ticks.push(v);
  const months = dates.map((d, i) => ({ d, i })).filter(({ d }, i) => i > 0 && d.slice(5, 7) !== dates[i - 1].slice(5, 7));

  const sEnd = stock[n - 1];
  const iEnd = index[n - 1];
  // Keep the two end labels at least 14 units apart so they never collide.
  let ys = y(sEnd);
  let yi = y(iEnd);
  if (Math.abs(ys - yi) < 14) {
    const mid = (ys + yi) / 2;
    const up = sEnd >= iEnd ? -7 : 7;
    ys = mid + up;
    yi = mid - up;
  }

  const sRet = sEnd / 100 - 1;
  const iRet = iEnd / 100 - 1;
  const summary = `Over the last six months ${name} ${sRet >= 0 ? "rose" : "fell"} ${pct(Math.abs(sRet), 1)} while the NIFTY 50 ${iRet >= 0 ? "rose" : "fell"} ${pct(Math.abs(iRet), 1)}.`;

  const pick = (clientX: number, rect: DOMRect) => {
    const sx = ((clientX - rect.left) / rect.width) * W;
    setViaKey(false);
    setAt(Math.max(0, Math.min(n - 1, Math.round(((sx - PAD.l) / (W - PAD.l - PAD.r)) * (n - 1)))));
  };
  const onKey = (e: React.KeyboardEvent) => {
    const cur = at ?? n - 1;
    const next = { ArrowLeft: cur - 1, ArrowRight: cur + 1, Home: 0, End: n - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    setViaKey(true);
    setAt(Math.max(0, Math.min(n - 1, next)));
  };

  return (
    <figure className="rounded-xl border border-line p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id={titleId} className="font-semibold">
          Last six months against the NIFTY 50
        </h3>
        <ul className="flex gap-4 text-sm" aria-hidden="true">
          <li className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded bg-series-1" />
            {name}
          </li>
          <li className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded border-t-2 border-dashed border-series-2" />
            NIFTY 50
          </li>
        </ul>
      </div>
      <p className="mt-0.5 text-sm text-muted">Both start at 100, so the gap between the lines is the difference in return.</p>
      <div className="relative mt-3">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full touch-none select-none"
          role="img"
          aria-labelledby={titleId}
          aria-describedby={`${titleId}-desc`}
          tabIndex={0}
          onKeyDown={onKey}
          onPointerMove={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())}
          onPointerDown={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())}
          onPointerLeave={() => setAt(null)}
          onBlur={() => setAt(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke={t === 100 ? "var(--color-muted)" : "var(--color-line)"} strokeWidth={1} />
              <text x={PAD.l - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--color-muted)">
                {t}
              </text>
            </g>
          ))}
          {months.map(({ d, i }) => (
            <text key={d} x={x(i)} y={H - 8} textAnchor="middle" fontSize={11} fill="var(--color-muted)">
              {fmtDate(d)}
            </text>
          ))}
          <path d={path(index)} fill="none" stroke="var(--color-series-2)" strokeWidth={2} strokeDasharray="6 4" strokeLinejoin="round" />
          <path d={path(stock)} fill="none" stroke="var(--color-series-1)" strokeWidth={2} strokeLinejoin="round" />
          <text x={W - PAD.r + 8} y={ys} dy="0.32em" fontSize={12} fontWeight={600} fill="var(--color-ink)">
            {sRet >= 0 ? "+" : "−"}
            {pct(Math.abs(sRet), 1)}
          </text>
          <text x={W - PAD.r + 8} y={yi} dy="0.32em" fontSize={12} fill="var(--color-muted)">
            NIFTY {iRet >= 0 ? "+" : "−"}
            {pct(Math.abs(iRet), 1)}
          </text>
          {at !== null && (
            <g aria-hidden="true">
              <line x1={x(at)} x2={x(at)} y1={PAD.t} y2={H - PAD.b} stroke="var(--color-ink)" strokeOpacity={0.35} strokeWidth={1} />
              <circle cx={x(at)} cy={y(index[at])} r={4.5} fill="var(--color-series-2)" stroke="#fff" strokeWidth={2} />
              <circle cx={x(at)} cy={y(stock[at])} r={4.5} fill="var(--color-series-1)" stroke="#fff" strokeWidth={2} />
            </g>
          )}
        </svg>
        {at !== null && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 rounded-lg border border-line bg-sheet px-3 py-2 text-xs shadow-sm"
            style={{ left: `${(x(at) / W) * 100}%`, transform: `translateX(${x(at) > W / 2 ? "calc(-100% - 10px)" : "10px"})` }}
          >
            <p className="font-medium">{fmtDate(dates[at], true)}</p>
            <p className="tabular-nums">
              {name}: {stock[at].toFixed(1)}
            </p>
            <p className="text-muted tabular-nums">NIFTY 50: {index[at].toFixed(1)}</p>
          </div>
        )}
      </div>
      <p className="sr-only" aria-live="polite">
        {viaKey && at !== null ? `${fmtDate(dates[at], true)}: ${name} ${stock[at].toFixed(1)}, NIFTY 50 ${index[at].toFixed(1)}` : ""}
      </p>
      <figcaption id={`${titleId}-desc`} className="mt-2 text-sm">
        {summary} <span className="sr-only">Focus the chart and use the arrow keys to read values for each day.</span>
      </figcaption>
    </figure>
  );
}
