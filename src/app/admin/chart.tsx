"use client";

import { useId, useState, type PointerEvent } from "react";
import { curve, marks } from "@/lib/admin/curve";

/** Slide a finger on it to read a point. `slots` is the length of the axis: today's line stops at the current slice. */
export function Chart({
  values,
  slots,
  ticks,
  kind,
  name,
  label,
  tick,
  format,
  tall,
  estimated,
}: {
  values: number[];
  slots: number;
  /** How many labels under the axis. */
  ticks: number;
  kind: "line" | "bars";
  name: string;
  label: (index: number) => string;
  tick: (index: number) => string;
  format: (n: number) => string;
  /** Taller on a wide screen, next to long lists. */
  tall?: boolean;
  /** Points that are estimated, not read: shown paler. `to` is included. */
  estimated?: { from: number; to: number } | null;
}) {
  const height = tall ? "h-44 md:h-64 xl:h-96" : "h-44 md:h-64";
  const [picked, setPicked] = useState<number | null>(null);
  const fill = useId();
  const axis = marks(Math.max(...values, 0));
  const top = axis.at(-1)!;
  const x = (i: number) => (kind === "bars" ? ((i + 0.5) / slots) * 100 : (i / Math.max(slots - 1, 1)) * 100);
  const y = (v: number) => 100 - (Math.max(v, 0) / top) * 100;
  const path = curve(values.map((v, i) => [x(i), y(v)]));

  const pick = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const at = (event.clientX - box.left) / box.width;
    const i = kind === "bars" ? Math.floor(at * slots) : Math.round(at * (slots - 1));
    setPicked(Math.min(Math.max(i, 0), values.length - 1));
  };
  const shown = Array.from({ length: Math.min(ticks, slots) }, (_, i) => Math.round((i * (slots - 1)) / Math.max(Math.min(ticks, slots) - 1, 1)));
  const guessed = (i: number) => estimated != null && i >= estimated.from && i <= estimated.to;
  // Half a step on each side, so that a single day shows too.
  const edge = (i: number) => Math.min(Math.max(kind === "bars" ? (i / slots) * 100 : ((i - 0.5) / Math.max(slots - 1, 1)) * 100, 0), 100);
  const dot = picked ?? values.length - 1;

  return (
    <div className="mt-5 grid grid-cols-[auto_1fr] gap-x-3 pr-2 text-[12px] tabular-nums text-[#6f5a64]">
      <div className={`relative ${height}`} aria-hidden>
        <span className="invisible">{axis.at(-1)!.toLocaleString("fr-FR")}</span>
        {axis.map((m) => (
          <span key={m} className="absolute right-0 -translate-y-1/2" style={{ top: `${y(m)}%` }}>
            {m.toLocaleString("fr-FR")}
          </span>
        ))}
      </div>
      <div
        className={`relative cursor-crosshair touch-pan-y ${height}`}
        onPointerDown={pick}
        onPointerMove={pick}
        onPointerLeave={() => setPicked(null)}
        role="img"
        aria-label={`${name}. ${values.map((v, i) => `${label(i)} : ${format(v)}`).join(", ")}`}
      >
        {estimated && <span className="absolute inset-y-0 rounded-md bg-[#fcf3f6]" style={{ left: `${edge(estimated.from)}%`, width: `${edge(estimated.to + 1) - edge(estimated.from)}%` }} aria-hidden />}
        {axis.map((m) => (
          <span key={m} className="absolute inset-x-0 h-px bg-[#f6e9ee]" style={{ top: `${y(m)}%` }} aria-hidden />
        ))}
        {kind === "line" ? (
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden>
            <defs>
              <linearGradient id={fill} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="#d63a76" stopOpacity="0.18" />
                <stop offset="1" stopColor="#d63a76" stopOpacity="0" />
              </linearGradient>
            </defs>
            {values.length > 1 && <path d={`${path}L${x(values.length - 1)} 100L0 100Z`} fill={`url(#${fill})`} />}
            <path d={path} fill="none" stroke="#d63a76" strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
        ) : (
          values.map((v, i) => (
            <span
              key={i}
              className={`absolute bottom-0 rounded-t-[3px] ${picked === i ? "bg-[#8f1d49]" : guessed(i) ? "bg-[#e9a3bd]" : "bg-[#d63a76]"}`}
              style={{ left: `${(i / slots) * 100 + 14 / slots}%`, width: `${72 / slots}%`, height: `${100 - y(v)}%` }}
            />
          ))
        )}
        {picked != null && kind === "line" && <span className="absolute inset-y-0 w-px bg-[#cfb4bf]" style={{ left: `${x(picked)}%` }} />}
        {kind === "line" && values.length > 0 && (
          <span className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#d63a76]" style={{ left: `${x(dot)}%`, top: `${y(values[dot])}%` }} />
        )}
        {picked != null && (
          <div
            className="pointer-events-none absolute top-0 whitespace-nowrap rounded-xl border border-[#f1e0e7] bg-white shadow-lg px-3 py-2 text-[13px] text-[#23151c]"
            style={x(picked) > 50 ? { right: `calc(${100 - x(picked)}% + 10px)` } : { left: `calc(${x(picked)}% + 10px)` }}
          >
            <p>{label(picked)}</p>
            <p className="mt-0.5 font-semibold">
              {name} : {format(values[picked])}
            </p>
          </div>
        )}
      </div>
      <div className="relative col-start-2 mt-2 h-5" aria-hidden>
        {shown.map((i) => (
          <span key={i} className={`absolute whitespace-nowrap ${i === slots - 1 && kind === "line" ? "-translate-x-full" : i ? "-translate-x-1/2" : kind === "line" ? "" : "-translate-x-1/4"}`} style={{ left: `${x(i)}%` }}>
            {tick(i)}
          </span>
        ))}
      </div>
    </div>
  );
}

/** A small line without an axis, under a figure. */
export function Spark({ values, color }: { values: number[]; color: string }) {
  const top = Math.max(...values, 1);
  const x = (i: number) => (i / Math.max(values.length - 1, 1)) * 100;
  const path = curve(values.map((v, i) => [x(i), 96 - (Math.max(v, 0) / top) * 88]));
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-9 w-full" aria-hidden>
      {values.length > 1 && (
        <>
          <path d={`${path}L100 100L0 100Z`} fill={color} opacity="0.16" />
          <path d={path} fill="none" stroke={color} strokeWidth="1.75" vectorEffect="non-scaling-stroke" />
        </>
      )}
    </svg>
  );
}
