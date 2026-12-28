import { stripe } from "@/lib/stripe";
import { listExpenses } from "./expense-store";
import { stripeCosts } from "./expenses";
import { byDay, byTwoHours, countBy, endDates, ended, leaving, monthlyRevenue, payers, payments, revenue, startDates, started, upcoming } from "./money";
import { onboardingQuery, onboardingRange, parseOnboarding } from "./onboarding";
import { daysOf, isOneDay, periodRange, previousRange, type PeriodKey, type Range } from "./periods";
import { hogql, inTurn } from "./posthog";
import { findPriority } from "./priority";
import * as q from "./queries";
import { canceledSubscriptions, chargesIn, movesIn, subscriptionsIn } from "./stripe-lists";
import { gainsSince, lastReadings } from "./tiktok-store";
import { buildTikTok } from "./tiktok";
import { buildFixes, buildProblems, buildReasons, parseActivation, parseDaily, parseFunnel, parsePages } from "./site";

/** The screens load in parts, so that one slow or broken source does not hide the others. */

export async function loadMoney(period: PeriodKey, now: Date) {
  if (!stripe) throw new Error("clé Stripe absente");
  const range = periodRange(period, now);
  const before = previousRange(period, now);
  const page = { limit: 100 } as const;
  const all = { limit: 10_000 } as const;

  const [charges, active, late, created, canceled] = await Promise.all([
    chargesIn({ start: before.start, end: range.end }),
    stripe.subscriptions.list({ status: "active", ...page }).autoPagingToArray(all),
    stripe.subscriptions.list({ status: "past_due", ...page }).autoPagingToArray(all),
    subscriptionsIn({ start: before.start, end: range.end }),
    canceledSubscriptions(now),
  ]);

  const at = Math.floor(now.getTime() / 1000);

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
    startedLine: countBy(startDates(created), range, isOneDay(period)),
    endedLine: countBy(endDates(canceled), range, isOneDay(period)),
    start: range.start,
    active: active.length,
    leaving: active.filter(leaving).length,
    late: late.length,
    // Late payments count, as in Stripe: the bank is still being asked.
    perMonth: monthlyRevenue([...active, ...late]),
    renewals: { week: upcoming(active, at, 7), month: upcoming(active, at, 30) },
    latest: charges
      .filter((c) => c.status === "succeeded" && c.created >= range.start)
      .slice(0, 7)
      .map((c) => ({
        id: c.id,
        amount: (c.amount - c.amount_refunded) / 100,
        refunded: c.amount_refunded > 0,
        at: c.created,
        who: c.billing_details?.email ?? c.receipt_email ?? c.billing_details?.name ?? null,
      })),
  };
}

/** What the profit is made of. The screen does the subtraction, to follow at once an expense just typed. */
export async function loadProfit(period: PeriodKey, now: Date) {
  if (!stripe) throw new Error("clé Stripe absente");
  const range = periodRange(period, now);
  const [charges, moves, created, expenses] = await Promise.all([
    chargesIn(range),
    movesIn(range),
    subscriptionsIn(range),
    listExpenses(),
  ]);
  return { range, revenue: revenue(charges, range), stripe: stripeCosts(moves), started: started(created, range), expenses };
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
  const funnelBefore = parseFunnel(beforeRows);
  const pages = parsePages(pageRows, exits);
  return {
    funnel,
    visitorsBefore: funnelBefore.visitors,
    priority: findPriority(funnel, funnelBefore),
    line: parseDaily(daily, range),
    start: range.start,
    pages: pages.slice(0, 10),
    fixes: buildFixes(pages, parseActivation(activation)),
  };
}

/** The steps from visit to purchase alone: the home page asks for them on each period. */
export async function loadVisits(period: PeriodKey, now: Date) {
  const [rows, beforeRows] = await inTurn([
    () => hogql(q.funnelQuery(periodRange(period, now)), "tunnel"),
    () => hogql(q.funnelQuery(previousRange(period, now)), "tunnel avant"),
  ] as const);
  return { now: parseFunnel(rows), before: parseFunnel(beforeRows) };
}

export async function loadDetails(period: PeriodKey, now: Date) {
  const range = periodRange(period, now);
  const path = onboardingRange(range);
  const [onboarding, reasons, problems] = await inTurn([
    () => hogql(onboardingQuery(path), "onboarding"),
    () => hogql(q.reasonsQuery(range), "raisons"),
    () => hogql(q.problemsQuery(range), "bugs"),
  ] as const);
  return {
    onboarding: { ...parseOnboarding(onboarding), since: path.start > range.start ? path.start : null },
    exits: buildReasons(reasons, "checkout_exit_reason"),
    cancels: buildReasons(reasons, "cancel_reason_selected"),
    problems: buildProblems(problems).slice(0, 8),
  };
}

export async function loadTikTok(period: PeriodKey, now: Date) {
  const range = periodRange(period, now);
  const [readings, gains] = await Promise.all([lastReadings(), gainsSince(daysOf(range)[0])]);
  return buildTikTok(readings, gains, range);
}

export type Money = Awaited<ReturnType<typeof loadMoney>>;
export type Profit = Awaited<ReturnType<typeof loadProfit>>;
export type Site = Awaited<ReturnType<typeof loadSite>>;
export type Visits = Awaited<ReturnType<typeof loadVisits>>;
export type Details = Awaited<ReturnType<typeof loadDetails>>;
