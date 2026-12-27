"use client";

import { useEffect, useSyncExternalStore } from "react";
import { createParts, type Part } from "@/lib/admin/parts";
import type { PeriodKey } from "@/lib/admin/periods";

export const parts = createParts(async (part, period) => {
  const response = await fetch(`/api/admin/metrics?part=${part}&period=${period}`, { cache: "no-store" });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) throw new Error(body?.error ?? `erreur ${response.status}`);
  return body;
});

/** One block of figures. While another period loads, the figures of the previous one are not shown. */
export function usePart<T>(part: Part, period: PeriodKey) {
  const read = () => parts.get(part, period);
  const { data, error, loading } = useSyncExternalStore(parts.subscribe, read, read);
  useEffect(() => void parts.load(part, period), [part, period]);
  return { data: data as T | null, error, loading, reload: () => void parts.load(part, period, true) };
}
