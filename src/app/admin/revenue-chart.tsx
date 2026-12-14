"use client";

import { useId, useState } from "react";

export function RevenueChart({
  data,
  label,
}: {
  data: { date: string; amount: number }[];
  label: string;
}) {
  const id = useId();
  const gradientId = `chart-${id}`;
  const lineGradientId = `line-${id}`;
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  if (!data.length) {
    return (
      <div className="flex h-[200px] items-center justify-center text-sm text-zinc-500">
        Pas de données
      </div>
    );
  }

  const maxAmount = Math.max(...data.map((d) => d.amount), 1);
  const padding = { top: 20, right: 16, bottom: 32, left: 56 };
  const width = 600;
  const height = 200;
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;

  const points = data.map((d, i) => ({
    x: padding.left + (data.length === 1 ? chartW / 2 : (i / (data.length - 1)) * chartW),
    y: padding.top + chartH - (d.amount / maxAmount) * chartH,
  }));

  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");

  const areaPath = `${linePath} L ${points[points.length - 1].x} ${padding.top + chartH} L ${points[0].x} ${padding.top + chartH} Z`;

  const yTicks = [0, maxAmount / 2, maxAmount];

  const shortDate = (d: string) => {
    const parts = d.split("-");
    return `${parts[2]}/${parts[1]}`;
  };

  const xLabelStep = Math.max(1, Math.ceil(data.length / 6));

  return (
    <div className="w-full">
      <p className="mb-2 text-sm text-zinc-400">{label}</p>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full"
        style={{ maxHeight: "200px" }}
        onMouseLeave={() => setHoveredIndex(null)}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#a855f7" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#a855f7" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={lineGradientId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#a855f7" />
            <stop offset="100%" stopColor="#ec4899" />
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
              <text x={padding.left - 8} y={y + 4} textAnchor="end" className="fill-zinc-500 text-[10px]">
                {tick >= 1000 ? `${(tick / 1000).toFixed(1)}k` : tick.toFixed(0)}€
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill={`url(#${gradientId})`} />
        <path d={linePath} fill="none" stroke={`url(#${lineGradientId})`} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

        {points.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={hoveredIndex === i ? 5 : 3} fill={hoveredIndex === i ? "#ec4899" : "#a855f7"} />
        ))}

        {data.map((d, i) =>
          i % xLabelStep === 0 ? (
            <text key={i} x={points[i].x} y={height - 4} textAnchor="middle" className="fill-zinc-500 text-[10px]">
              {shortDate(d.date)}
            </text>
          ) : null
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
              x={points[hoveredIndex].x - 40}
              y={points[hoveredIndex].y - 32}
              width="80"
              height="24"
              rx="6"
              fill="#18181b"
              stroke="#3f3f46"
              strokeWidth="1"
            />
            <text
              x={points[hoveredIndex].x}
              y={points[hoveredIndex].y - 16}
              textAnchor="middle"
              className="fill-white text-[11px] font-medium"
            >
              {data[hoveredIndex].amount.toFixed(2)}€
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
