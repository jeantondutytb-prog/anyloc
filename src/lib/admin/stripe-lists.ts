import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import type { Range } from "./periods";

/**
 * Stripe gives 100 lines at a time, each page waiting for the one before: 60 days of
 * payments took 11 s. Cut in short ranges read side by side, they take about one page.
 */

const DAY = 86_400;
/** The checkout uses the same Stripe account: the dashboard must never use up what Stripe allows. */
const AT_ONCE = 8;
/** Before the first subscription. */
const LAUNCH = Date.UTC(2026, 8, 1) / 1000;

/** The range in pieces of `days`, the latest first, as Stripe sorts its lists. */
export function pieces({ start, end }: Range, days: number): Range[] {
  const out: Range[] = [];
  for (let to = end; to > start; to -= days * DAY) out.push({ start: Math.max(start, to - days * DAY), end: to });
  return out;
}

/** Runs at most `max` tasks at once, whoever asks: two open screens share it. */
export function queue(max: number) {
  const waiting: (() => void)[] = [];
  let running = 0;
  return async <T>(task: () => Promise<T>): Promise<T> => {
    // The one that ends hands its place over, so `running` does not move.
    if (running >= max) await new Promise<void>((go) => waiting.push(go));
    else running++;
    try {
      return await task();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else running--;
    }
  };
}
const inQueue = queue(AT_ONCE);

const created = (r: Range) => ({ created: { gte: r.start, lt: r.end }, limit: 100 });
const all = { limit: 10_000 };

function client() {
  if (!stripe) throw new Error("clé Stripe absente");
  return stripe;
}

export async function chargesIn(range: Range): Promise<Stripe.Charge[]> {
  const api = client();
  // About 30 a day, declined ones included: 3 days fit in one page.
  return (await Promise.all(pieces(range, 3).map((r) => inQueue(() => api.charges.list(created(r)).autoPagingToArray(all))))).flat();
}

/** Every subscription created in the range, whatever became of it. */
export async function subscriptionsIn(range: Range): Promise<Stripe.Subscription[]> {
  const api = client();
  return (await Promise.all(pieces(range, 7).map((r) => inQueue(() => api.subscriptions.list({ status: "all", ...created(r) }).autoPagingToArray(all))))).flat();
}

/** Every move on the Stripe balance in the range. */
export async function movesIn(range: Range): Promise<Stripe.BalanceTransaction[]> {
  const api = client();
  return (await Promise.all(pieces(range, 7).map((r) => inQueue(() => api.balanceTransactions.list(created(r)).autoPagingToArray(all))))).flat();
}

/** All of them: one that stops today may have started months ago. */
export async function canceledSubscriptions(now: Date): Promise<Stripe.Subscription[]> {
  const api = client();
  const since = { start: LAUNCH, end: Math.floor(now.getTime() / 1000) + 1 };
  return (await Promise.all(pieces(since, 30).map((r) => inQueue(() => api.subscriptions.list({ status: "canceled", ...created(r) }).autoPagingToArray(all))))).flat();
}
