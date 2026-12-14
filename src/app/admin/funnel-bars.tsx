"use client";

export function FunnelBars({
  steps,
}: {
  steps: { step: string; count: number }[];
}) {
  if (!steps.length) return null;

  const max = steps[0].count || 1;

  return (
    <div className="space-y-3 rounded-2xl bg-zinc-900 p-5">
      {steps.map((s, i) => {
        const pct = max > 0 ? (s.count / max) * 100 : 0;
        const convPct = i > 0 && steps[i - 1].count > 0
          ? ((s.count / steps[i - 1].count) * 100).toFixed(1)
          : null;

        return (
          <div key={s.step}>
            <div className="mb-1 flex items-center justify-between text-sm">
              <span className="text-zinc-300">{s.step}</span>
              <span className="text-zinc-400">
                {s.count.toLocaleString("fr-FR")}
                {convPct && (
                  <span className="ml-2 text-xs text-zinc-500">({convPct}%)</span>
                )}
              </span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${pct}%`,
                  background: `linear-gradient(90deg, #a855f7, #ec4899)`,
                  opacity: 1 - i * 0.15,
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
