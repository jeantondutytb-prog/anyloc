// What the screens of /admin already loaded, kept while the tab stays open: going back to a
// page shows its figures at once, and fresh ones replace them when they arrive.

import type { PeriodKey } from "./periods";

export type Part = "money" | "profit" | "site" | "details" | "tiktok" | "visits";
export type Entry = { data: unknown; error: string | null; loading: boolean };

/** Figures younger than this are not asked for again. */
const FRESH = 60_000;
const NOTHING: Entry = { data: null, error: null, loading: true };

/** The period each page opens on. */
export const OPENS_ON = { money: "today", visits: "today", site: "7d", details: "7d", tiktok: "30d", profit: "30d" } as const satisfies Record<Part, PeriodKey>;

type Fetch = (part: Part, period: PeriodKey) => Promise<unknown>;

export function createParts(fetchPart: Fetch, clock: () => number = Date.now) {
  const entries = new Map<string, Entry>();
  const loadedAt = new Map<string, number>();
  /** The request that counts for each key: an older one still on its way is ignored. */
  const running = new Map<string, Promise<void>>();
  const listeners = new Set<() => void>();
  const keyOf = (part: Part, period: PeriodKey) => `${part}:${period}`;

  function set(key: string, entry: Entry) {
    entries.set(key, entry);
    listeners.forEach((tell) => tell());
  }

  function load(part: Part, period: PeriodKey, force = false): Promise<void> {
    const key = keyOf(part, period);
    const known = running.get(key);
    if (known && !force) return known;
    if (!force && clock() - (loadedAt.get(key) ?? -Infinity) < FRESH) return Promise.resolve();

    const data = entries.get(key)?.data ?? null;
    const run: Promise<void> = Promise.resolve()
      .then(() => fetchPart(part, period))
      .then(
        (fresh): Entry => {
          if (running.get(key) === run) loadedAt.set(key, clock());
          return { data: fresh, error: null, loading: false };
        },
        // The figures already there stay, under the message.
        (e: unknown): Entry => ({ data, error: e instanceof Error ? e.message : "erreur inconnue", loading: false }),
      )
      .then((entry) => {
        if (running.get(key) !== run) return;
        running.delete(key);
        set(key, entry);
      });
    running.set(key, run);
    set(key, { data, error: null, loading: true });
    return run;
  }

  return {
    load,
    get: (part: Part, period: PeriodKey) => entries.get(keyOf(part, period)) ?? NOTHING,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** After a change made by hand: every period shows it, and a request sent before it is ignored. */
    change<T>(part: Part, edit: (data: T) => T) {
      // A copy: loading again puts the key back at the end of the map, and the loop would never end.
      for (const [key, entry] of [...entries]) {
        if (!key.startsWith(`${part}:`)) continue;
        running.delete(key);
        if (entry.data) set(key, { data: edit(entry.data as T), error: null, loading: false });
        else {
          entries.delete(key);
          void load(part, key.slice(part.length + 1) as PeriodKey);
        }
      }
    },
    /** The other pages, one at a time, so that they open without waiting. */
    async warm() {
      for (const [part, period] of Object.entries(OPENS_ON) as [Part, PeriodKey][]) await load(part, period);
    },
  };
}
