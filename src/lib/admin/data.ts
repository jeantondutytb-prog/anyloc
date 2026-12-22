import { stripe } from "@/lib/stripe";
import { byDay, byTwoHours, ended, monthlyRevenue, payers, payments, revenue, started } from "./money";
import { isOneDay, periodRange, previousRange, type PeriodKey, type Range } from "./periods";
import { hogql, inTurn } from "./posthog";
import * as q from "./queries";
import { buildFixes, buildProblems, buildReasons, parseActivation, parseDaily, parseFunnel, parsePages } from "./site";

/** The screen loads in three parts, so that one slow or broken source does not hide the others. */

export async function loadMoney(period: PeriodKey, now: Date) {
  if (!stripe) throw new Error("clé Stripe absente");
  const range = periodRange(period, now);
  const before = previousRange(period, now);
  const page = { limit: 100 } as const;
  const all = { limit: 10_000 } as const;

  const [charges, active, created, canceled] = await Promise.all([
    stripe.charges.list({ created: { gte: before.start, lt: range.end }, ...page }).autoPagingToArray(all),
    stripe.subscriptions.list({ status: "active", ...page }).autoPagingToArray(all),
    stripe.subscriptions.list({ status: "all", created: { gte: before.start, lt: range.end }, ...page }).autoPagingToArray(all),
    stripe.subscriptions.list({ status: "canceled", ...page }).autoPagingToArray(all),
  ]);

  const figures = (r: Range) => ({
    revenue: revenue(charges, r),
    payments: payments(charges, r),
    payers: payers(charges, r),
    started: started(created, r),
    ended: ended(canceled, r),
  });
  return {
    now: figures(range),
    before: figures(before),
    line: (isOneDay(period) ? byTwoHours : byDay)(charges, range),
    start: range.start,
    active: active.length,
    perMonth: monthlyRevenue(active),
    latest: charges
      .filter((c) => c.status === "succeeded" && c.created >= range.start)
      .slice(0, 6)
      .map((c) => ({
        id: c.id,
        amount: (c.amount - c.amount_refunded) / 100,
        refunded: c.amount_refunded > 0,
        at: c.created,
        who: c.billing_details?.email ?? c.receipt_email ?? c.billing_details?.name ?? null,
      })),
  };
}

export async function loadSite(period: PeriodKey, now: Date) {
  const range = periodRange(period, now);
  const [funnelRows, beforeRows, daily, pageRows, exits, activation] = await inTurn([
    () => hogql(q.funnelQuery(range), "tunnel"),
    () => hogql(q.funnelQuery(previousRange(period, now)), "tunnel avant"),
    () => hogql(q.dailyQuery(range), "visiteurs par jour"),
    () => hogql(q.pagesQuery(range), "pages"),
    () => hogql(q.exitsQuery(range), "sorties"),
    () => hogql(q.activationQuery(range), "après achat"),
  ] as const);

  const funnel = parseFunnel(funnelRows);
  const pages = parsePages(pageRows, exits);
  return {
    funnel,
    visitorsBefore: parseFunnel(beforeRows).visitors,
    line: parseDaily(daily, range),
    start: range.start,
    pages: pages.slice(0, 10),
    fixes: buildFixes(pages, parseActivation(activation)),
  };
}

export async function loadDetails(period: PeriodKey, now: Date) {
  const range = periodRange(period, now);
  const [reasons, problems] = await inTurn([
    () => hogql(q.reasonsQuery(range), "raisons"),
    () => hogql(q.problemsQuery(range), "bugs"),
  ] as const);
  return {
    exits: buildReasons(reasons, "checkout_exit_reason"),
    cancels: buildReasons(reasons, "cancel_reason_selected"),
    problems: buildProblems(problems).slice(0, 8),
  };
}

export type Money = Awaited<ReturnType<typeof loadMoney>>;
export type Site = Awaited<ReturnType<typeof loadSite>>;
export type Details = Awaited<ReturnType<typeof loadDetails>>;
