"use client";

import { useEffect, useState } from "react";
import type { PeriodKey } from "@/lib/admin/periods";

type Loaded<T> = { key: string; data: T | null; error: string | null };

/** One block of figures. While another period loads, the previous figures are not shown. */
export function usePart<T>(part: "money" | "profit" | "site" | "details" | "tiktok", period: PeriodKey) {
  const [tries, setTries] = useState(0);
  const key = `${part}:${period}:${tries}`;
  const [loaded, setLoaded] = useState<Loaded<T> | null>(null);

  useEffect(() => {
    const abort = new AbortController();
    fetch(`/api/admin/metrics?part=${part}&period=${period}`, { signal: abort.signal, cache: tries ? "reload" : "default" })
      .then(async (response) => {
        const body = await response.json().catch(() => null);
        if (!response.ok || !body) throw new Error(body?.error ?? `erreur ${response.status}`);
        setLoaded({ key, data: body, error: null });
      })
      .catch((e: unknown) => {
        if (!abort.signal.aborted) setLoaded({ key, data: null, error: e instanceof Error ? e.message : "erreur inconnue" });
      });
    return () => abort.abort();
  }, [part, period, key, tries]);

  const current = loaded?.key === key ? loaded : null;
  return { data: current?.data ?? null, error: current?.error ?? null, reload: () => setTries((n) => n + 1) };
}
