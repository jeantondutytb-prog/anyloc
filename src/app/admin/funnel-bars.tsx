"use client";

export function FunnelBars({
  steps,
}: {
  steps: { step: string; count: number }[];
}) {
  if (!steps.length) return null;

  const max = steps[0].count || 1;

  return (
    <div className="space-y-2.5 rounded-xl bg-zinc-900/80 px-4 py-3.5">
      {steps.map((s, i) => {
        const pct = max > 0 ? (s.count / max) * 100 : 0;
        const convPct =
          i > 0 && steps[i - 1].count > 0
            ? ((s.count / steps[i - 1].count) * 100).toFixed(0)
            : null;

        return (
          <div key={s.step}>
            <div className="mb-1 flex items-center justify-between text-[13px]">
              <span className="text-zinc-400">{s.step}</span>
              <span className="tabular-nums text-zinc-500">
                {s.count.toLocaleString("fr-FR")}
                {convPct && (
                  <span className="ml-1.5 text-[11px] text-zinc-600">
                    {convPct}%
                  </span>
                )}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full rounded-full bg-white transition-all duration-500"
                style={{
                  width: `${pct}%`,
                  opacity: 1 - i * 0.2,
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
