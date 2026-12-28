// Stripe objects in, the money of /admin out.

import { daysOf, parisDay, parisHour, type Range } from "./periods";

export type ChargeLike = { status: string; created: number; amount: number; amount_refunded: number; customer?: string | { id: string } | null };
export type SubscriptionLike = {
  status: string;
  created: number;
  canceled_at: number | null;
  cancel_at?: number | null;
  cancel_at_period_end?: boolean;
  items: { data: { quantity?: number; current_period_end?: number; price: { unit_amount: number | null; recurring: { interval: string; interval_count: number } | null } }[] };
};

const inside = (at: number, range: Range) => at >= range.start && at < range.end;

const paidIn = (charges: ChargeLike[], range: Range) => charges.filter((c) => c.status === "succeeded" && inside(c.created, range));

/** Paid minus refunded, on the day of the payment. Stripe's fees are not removed. */
export const revenue = (charges: ChargeLike[], range: Range) =>
  paidIn(charges, range).reduce((sum, c) => sum + c.amount - c.amount_refunded, 0) / 100;

export const payments = (charges: ChargeLike[], range: Range) => paidIn(charges, range).length;

/** People who paid, each counted once. A payment without a customer counts as one person. */
export const payers = (charges: ChargeLike[], range: Range) =>
  new Set(paidIn(charges, range).map((c) => (typeof c.customer === "string" ? c.customer : c.customer?.id) ?? c)).size;

/** Money and number of payments, one point per part of the period. */
export type Point = { revenue: number; payments: number };

export const byDay = (charges: ChargeLike[], range: Range): Point[] =>
  daysOf(range).map((day) => point(charges.filter((c) => parisDay(new Date(c.created * 1000)) === day), range));

/** Of one day, by slices of 2 hours in Paris: 0 h, 2 h… up to the slice of the end. */
export const byTwoHours = (charges: ChargeLike[], range: Range): Point[] =>
  Array.from({ length: Math.floor(parisHour(new Date((range.end - 1) * 1000)) / 2) + 1 }, (_, i) =>
    point(charges.filter((c) => Math.floor(parisHour(new Date(c.created * 1000)) / 2) === i), range));

/** How many dates fall in each day of the range, or in each slice of 2 hours. Same slices as the money. */
export function countBy(dates: number[], range: Range, oneDay: boolean): number[] {
  const inRange = dates.filter((at) => inside(at, range)).map((at) => new Date(at * 1000));
  if (!oneDay) return daysOf(range).map((day) => inRange.filter((at) => parisDay(at) === day).length);
  const last = Math.floor(parisHour(new Date((range.end - 1) * 1000)) / 2);
  return Array.from({ length: last + 1 }, (_, i) => inRange.filter((at) => Math.floor(parisHour(at) / 2) === i).length);
}

const point = (charges: ChargeLike[], range: Range): Point => ({ revenue: revenue(charges, range), payments: payments(charges, range) });

const PER_MONTH: Record<string, number> = { day: 365 / 12, week: 52 / 12, month: 1, year: 1 / 12 };

/** Still running, but already set to stop. */
export const leaving = (sub: SubscriptionLike) => Boolean(sub.cancel_at_period_end || sub.cancel_at);

/** What subscriptions bring in per month, at list price. A quarterly plan counts for a third of its price. Those set to stop are left out, as Stripe does. */
export function monthlyRevenue(subscriptions: SubscriptionLike[]): number {
  let cents = 0;
  for (const sub of subscriptions) {
    if (leaving(sub)) continue;
    for (const { price, quantity } of sub.items.data) {
      if (!price.unit_amount || !price.recurring) continue;
      cents += (price.unit_amount * (quantity ?? 1) * (PER_MONTH[price.recurring.interval] ?? 0)) / price.recurring.interval_count;
    }
  }
  return Math.round(cents) / 100;
}

/** Renewals due in the next days, at list price: some payments will fail. Those set to stop are left out. */
export function upcoming(subscriptions: SubscriptionLike[], now: number, days: number): { count: number; amount: number } {
  let count = 0;
  let cents = 0;
  for (const sub of subscriptions) {
    if (leaving(sub)) continue;
    const due = sub.items.data.filter(({ current_period_end: end }) => end != null && end > now && end <= now + days * 86_400);
    if (due.length) count++;
    for (const { price, quantity } of due) cents += (price.unit_amount ?? 0) * (quantity ?? 1);
  }
  return { count, amount: cents / 100 };
}

/** A subscription whose first payment never went through did not start. */
const NEVER_STARTED = new Set(["incomplete", "incomplete_expired"]);

export const startDates = (subscriptions: SubscriptionLike[]) => subscriptions.filter((s) => !NEVER_STARTED.has(s.status)).map((s) => s.created);
export const endDates = (canceled: SubscriptionLike[]) => canceled.flatMap((s) => (s.canceled_at == null ? [] : [s.canceled_at]));

export const started = (subscriptions: SubscriptionLike[], range: Range) => startDates(subscriptions).filter((at) => inside(at, range)).length;
export const ended = (canceled: SubscriptionLike[], range: Range) => endDates(canceled).filter((at) => inside(at, range)).length;
