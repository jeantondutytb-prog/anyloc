// Money against TikTok views: what the home page of /admin puts side by side.

import type { Range } from "./periods";

/** The days, by index, that the TikTok readings cover. `to` is included. */
export type Covered = { from: number; to: number; views: number };

/**
 * From the first day with a reading to the last. A day without one in between stays in:
 * the next reading holds its views.
 */
export function covered(gainedLine: (number | null)[]): Covered | null {
  const from = gainedLine.findIndex((v) => v != null);
  if (from < 0) return null;
  const to = gainedLine.findLastIndex((v) => v != null);
  return { from, to, views: gainedLine.reduce<number>((sum, v) => sum + (v ?? 0), 0) };
}

/** Euros for 1 000 views, on the covered days only: the money of a day without views would inflate it. */
export function perThousand(euros: number[], days: Covered | null): number | null {
  if (!days?.views) return null;
  return (euros.slice(days.from, days.to + 1).reduce((sum, e) => sum + e, 0) / days.views) * 1000;
}

/** The covered days as a range, from noon to noon: safe when the clocks change. */
export const coveredRange = (start: number, { from, to }: Covered): Range => ({
  start: start + from * 86_400 + 43_200,
  end: start + to * 86_400 + 43_201,
});
