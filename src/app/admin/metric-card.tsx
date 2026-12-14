"use client";

import type { ReactNode } from "react";

export function MetricCard({
  label,
  value,
  icon,
  change,
  color,
}: {
  label: string;
  value: string;
  icon: ReactNode;
  change?: number;
  color: string;
}) {
  return (
    <div className="rounded-2xl bg-zinc-900 p-5">
      <div className="mb-3 flex items-center gap-3">
        <div
          className="flex h-10 w-10 items-center justify-center rounded-xl text-lg"
          style={{ backgroundColor: `${color}20`, color }}
        >
          {icon}
        </div>
        <span className="text-sm text-zinc-400">{label}</span>
      </div>
      <div className="flex items-end gap-2">
        <span className="text-3xl font-bold text-white">{value}</span>
        {change !== undefined && change !== 0 && (
          <span
            className={`text-sm font-medium ${change > 0 ? "text-emerald-400" : "text-red-400"}`}
          >
            {change > 0 ? "+" : ""}
            {change}%
          </span>
        )}
      </div>
    </div>
  );
}
