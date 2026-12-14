"use client";

export function MetricCard({
  label,
  value,
  change,
  sub,
}: {
  label: string;
  value: string;
  change?: number;
  sub?: string;
}) {
  return (
    <div className="rounded-xl bg-zinc-900/80 px-4 py-3.5">
      <span className="text-[13px] font-medium tracking-wide text-zinc-500">
        {label}
      </span>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="text-2xl font-semibold tracking-tight text-white">
          {value}
        </span>
        {change !== undefined && change !== 0 && (
          <span
            className={`text-xs font-medium ${change > 0 ? "text-emerald-400" : "text-red-400"}`}
          >
            {change > 0 ? "+" : ""}
            {change}%
          </span>
        )}
      </div>
      {sub && (
        <span className="mt-0.5 block text-[11px] text-zinc-600">{sub}</span>
      )}
    </div>
  );
}
