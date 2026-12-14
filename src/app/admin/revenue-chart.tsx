"use client";

import { useId, useState } from "react";

export function RevenueChart({
  data,
}: {
  data: { date: string; amount: number }[];
}) {
  const id = useId();
  const gradientId = `fill-${id}`;
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  if (!data.length) {
    return (
      <div className="flex h-[140px] items-center justify-center text-[13px] text-zinc-600">
        Pas de donnees
      </div>
    );
  }

  const maxAmount = Math.max(...data.map((d) => d.amount), 1);
  const padding = { top: 16, right: 8, bottom: 28, left: 48 };
  const width = 600;
  const height = 160;
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;

  const points = data.map((d, i) => ({
    x:
      padding.left +
      (data.length === 1 ? chartW / 2 : (i / (data.length - 1)) * chartW),
    y: padding.top + chartH - (d.amount / maxAmount) * chartH,
  }));

  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`)
    .join(" ");

  const areaPath = `${linePath} L ${points[points.length - 1].x} ${padding.top + chartH} L ${points[0].x} ${padding.top + chartH} Z`;

  const yTicks = [0, maxAmount / 2, maxAmount];
  const shortDate = (d: string) => {
    const parts = d.split("-");
    return `${parts[2]}/${parts[1]}`;
  };
  const xLabelStep = Math.max(1, Math.ceil(data.length / 5));

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full"
      style={{ maxHeight: "160px" }}
      onMouseLeave={() => setHoveredIndex(null)}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>

      {yTicks.map((tick) => {
        const y = padding.top + chartH - (tick / maxAmount) * chartH;
        return (
          <g key={tick}>
            <line
              x1={padding.left}
              y1={y}
              x2={width - padding.right}
              y2={y}
              stroke="#27272a"
              strokeWidth="1"
            />
            <text
              x={padding.left - 8}
              y={y + 4}
              textAnchor="end"
              className="fill-zinc-600 text-[10px]"
            >
              {tick >= 1000
                ? `${(tick / 1000).toFixed(1)}k`
                : tick.toFixed(0)}
            </text>
          </g>
        );
      })}

      <path d={areaPath} fill={`url(#${gradientId})`} />
      <path
        d={linePath}
        fill="none"
        stroke="#ffffff"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.7"
      />

      {points.map((p, i) => (
        <circle
          key={i}
          cx={p.x}
          cy={p.y}
          r={hoveredIndex === i ? 4 : 2}
          fill={hoveredIndex === i ? "#ffffff" : "transparent"}
          stroke={hoveredIndex === i ? "#ffffff" : "transparent"}
          strokeWidth="1"
        />
      ))}

      {data.map((d, i) =>
        i % xLabelStep === 0 ? (
          <text
            key={i}
            x={points[i].x}
            y={height - 4}
            textAnchor="middle"
            className="fill-zinc-600 text-[10px]"
          >
            {shortDate(d.date)}
          </text>
        ) : null,
      )}

      {points.map((p, i) => (
        <rect
          key={`hover-${i}`}
          x={p.x - chartW / data.length / 2}
          y={padding.top}
          width={chartW / data.length}
          height={chartH}
          fill="transparent"
          onMouseEnter={() => setHoveredIndex(i)}
          onTouchStart={() => setHoveredIndex(i)}
        />
      ))}

      {hoveredIndex !== null && (
        <g>
          <rect
            x={points[hoveredIndex].x - 36}
            y={points[hoveredIndex].y - 28}
            width="72"
            height="22"
            rx="4"
            fill="#18181b"
            stroke="#3f3f46"
            strokeWidth="0.5"
          />
          <text
            x={points[hoveredIndex].x}
            y={points[hoveredIndex].y - 13}
            textAnchor="middle"
            className="fill-white text-[11px] font-medium"
          >
            {data[hoveredIndex].amount.toFixed(2)}
          </text>
        </g>
      )}
    </svg>
  );
}
