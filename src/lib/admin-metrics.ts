import { stripe } from "@/lib/stripe";
import { createAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/admin";

export type AdminMetrics = {
  period: string;
  revenue: {
    total: number;
    currency: string;
    byDay: { date: string; amount: number }[];
  };
  mrr: number;
  subscriptions: { active: number; new: number; churned: number };
  users: { total: number; new: number; ios: number; android: number };
  visitors: { total: number; byDay: { date: string; count: number }[] };
  funnel: { step: string; count: number }[];
};

// ---------------------------------------------------------------------------
// Period helpers (Europe/Paris)
// ---------------------------------------------------------------------------

function midnightParis(d: Date): Date {
  const dateStr = d.toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
  const noonUtc = new Date(dateStr + "T12:00:00Z");
  const parisHour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Paris",
      hour: "numeric",
      hour12: false,
    }).format(noonUtc)
  );
  const offsetHours = parisHour - 12;
  return new Date(new Date(dateStr + "T00:00:00Z").getTime() - offsetHours * 3_600_000);
}

function startOfToday(): Date {
  return midnightParis(new Date());
}

export function getPeriodRange(period: string): { from: Date; to: Date } {
  const now = new Date();
  const today = startOfToday();

  switch (period) {
    case "yesterday": {
      const from = new Date(today.getTime() - 86_400_000);
      const to = new Date(today.getTime() - 1);
      return { from, to };
    }
    case "week": {
      const dow = today.getDay();
      const diff = dow === 0 ? 6 : dow - 1;
      const monday = new Date(today.getTime() - diff * 86_400_000);
      return { from: monday, to: now };
    }
    case "30d": {
      const from = new Date(today.getTime() - 30 * 86_400_000);
      return { from, to: now };
    }
    case "90d": {
      const from = new Date(today.getTime() - 90 * 86_400_000);
      return { from, to: now };
    }
    default: {
      return { from: today, to: now };
    }
  }
}

function toUnix(d: Date): number {
  return Math.floor(d.getTime() / 1000);
}

function formatDate(d: Date): string {
  return d.toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });
}

// ---------------------------------------------------------------------------
// Stripe
// ---------------------------------------------------------------------------

export async function fetchStripeMetrics(from: Date, to: Date) {
  if (!stripe) {
    return {
      revenue: { total: 0, currency: "eur", byDay: [] as { date: string; amount: number }[] },
      mrr: 0,
      subscriptions: { active: 0, new: 0, churned: 0 },
    };
  }

  const gte = toUnix(from);
  const lte = toUnix(to);

  const [charges, activeSubs, newSubs, canceledSubs] = await Promise.all([
    stripe.charges
      .list({ created: { gte, lte }, limit: 100 })
      .autoPagingToArray({ limit: 10_000 }),
    stripe.subscriptions.list({ status: "active", limit: 100 }).autoPagingToArray({ limit: 10_000 }),
    stripe.subscriptions
      .list({ created: { gte, lte }, limit: 100 })
      .autoPagingToArray({ limit: 10_000 }),
    stripe.subscriptions
      .list({ status: "canceled", limit: 100 })
      .autoPagingToArray({ limit: 10_000 }),
  ]);

  const succeededCharges = charges.filter((c) => c.status === "succeeded");

  const byDayMap = new Map<string, number>();
  let total = 0;
  for (const c of succeededCharges) {
    const day = formatDate(new Date(c.created * 1000));
    byDayMap.set(day, (byDayMap.get(day) ?? 0) + c.amount / 100);
    total += c.amount / 100;
  }

  const byDay = [...byDayMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, amount]) => ({ date, amount: Math.round(amount * 100) / 100 }));

  const churned = canceledSubs.filter((s) => {
    const canceledAt = s.canceled_at ?? 0;
    return canceledAt >= gte && canceledAt <= lte;
  }).length;

  let mrr = 0;
  for (const sub of activeSubs) {
    const price = sub.items.data[0]?.price;
    if (!price?.unit_amount) continue;
    const interval = price.recurring?.interval;
    if (interval === "month") {
      mrr += price.unit_amount / 100;
    } else if (interval === "year") {
      mrr += price.unit_amount / 100 / 12;
    } else if (interval === "week") {
      mrr += (price.unit_amount / 100) * (52 / 12);
    }
  }

  return {
    revenue: {
      total: Math.round(total * 100) / 100,
      currency: "eur",
      byDay,
    },
    mrr: Math.round(mrr * 100) / 100,
    subscriptions: {
      active: activeSubs.length,
      new: newSubs.length,
      churned,
    },
  };
}

// ---------------------------------------------------------------------------
// Supabase
// ---------------------------------------------------------------------------

export async function fetchSupabaseMetrics(from: Date) {
  if (!isSupabaseAdminConfigured()) {
    return { users: { total: 0, new: 0, ios: 0, android: 0 } };
  }

  const admin = createAdminClient();

  const [totalRes, newRes, iosRes, androidRes] = await Promise.all([
    admin.from("profiles").select("id", { count: "exact", head: true }),
    admin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .gte("created_at", from.toISOString()),
    admin
      .from("device_tokens")
      .select("user_id", { count: "exact", head: true })
      .eq("platform", "ios"),
    admin
      .from("device_tokens")
      .select("user_id", { count: "exact", head: true })
      .eq("platform", "android"),
  ]);

  const ios = iosRes.count ?? 0;
  const android = androidRes.count ?? 0;

  return {
    users: {
      total: totalRes.count ?? 0,
      new: newRes.count ?? 0,
      ios,
      android,
    },
  };
}

// ---------------------------------------------------------------------------
// PostHog
// ---------------------------------------------------------------------------

function getPostHogApiHost(): string {
  const ingestion = process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://eu.i.posthog.com";
  return ingestion.replace(".i.", ".");
}

export async function fetchPostHogMetrics(from: Date, to: Date) {
  const apiKey = process.env.PERSONAL_API_KEY_POSTHOG;
  if (!apiKey) {
    return {
      visitors: { total: 0, byDay: [] as { date: string; count: number }[] },
      funnel: [] as { step: string; count: number }[],
    };
  }

  const host = getPostHogApiHost();
  const dateFrom = formatDate(from);
  const dateTo = formatDate(to);
  const headers = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };

  const [visitors, funnel] = await Promise.all([
    fetchVisitorTrend(host, headers, dateFrom, dateTo),
    fetchFunnel(host, headers, dateFrom, dateTo),
  ]);

  return { visitors, funnel };
}

async function fetchVisitorTrend(
  host: string,
  headers: Record<string, string>,
  dateFrom: string,
  dateTo: string
) {
  try {
    const params = new URLSearchParams({
      events: JSON.stringify([{ id: "$pageview", type: "events" }]),
      date_from: dateFrom,
      date_to: dateTo,
      interval: "day",
    });

    const res = await fetch(`${host}/api/projects/@current/insights/trend?${params}`, {
      headers,
      signal: AbortSignal.timeout(15_000),
    });

    if (!res.ok) return { total: 0, byDay: [] as { date: string; count: number }[] };

    const data = await res.json();
    const result = data.result?.[0];
    if (!result?.days || !result?.data) {
      return { total: 0, byDay: [] };
    }

    const byDay = (result.days as string[]).map((day: string, i: number) => ({
      date: day,
      count: result.data[i] ?? 0,
    }));

    const total = byDay.reduce((sum: number, d: { count: number }) => sum + d.count, 0);
    return { total, byDay };
  } catch {
    return { total: 0, byDay: [] };
  }
}

async function fetchFunnel(
  host: string,
  headers: Record<string, string>,
  dateFrom: string,
  dateTo: string
) {
  try {
    const res = await fetch(`${host}/api/projects/@current/insights/funnel`, {
      method: "POST",
      headers,
      signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({
        events: [
          { id: "$pageview", type: "events", order: 0 },
          { id: "onboarding_started", type: "events", order: 1 },
          { id: "onboarding_completed", type: "events", order: 2 },
          { id: "paywall_viewed", type: "events", order: 3 },
          { id: "purchase_completed", type: "events", order: 4 },
        ],
        date_from: dateFrom,
        date_to: dateTo,
        funnel_window_days: 14,
      }),
    });

    if (!res.ok) return [];

    const data = await res.json();
    const steps = data.result ?? [];

    const labels: Record<string, string> = {
      $pageview: "Visiteurs",
      onboarding_started: "Onboarding",
      onboarding_completed: "Onboarding terminé",
      paywall_viewed: "Paywall",
      purchase_completed: "Achat",
    };

    return steps.map((s: { action_id: string; count: number; name?: string }) => ({
      step: labels[s.action_id] ?? s.name ?? s.action_id,
      count: s.count ?? 0,
    }));
  } catch {
    return [];
  }
}
