import assert from "node:assert/strict";
import { test } from "node:test";
import { byDay, byTwoHours, countBy, ended, monthlyRevenue, payers, payments, revenue, started, type SubscriptionLike } from "./money";
import { daysOf, periodRange, previousRange } from "./periods";
import { curve, marks } from "./curve";
import { buildFixes, buildProblems, parseDaily, parsePages } from "./site";

const at = (iso: string) => Date.parse(iso) / 1000;
const TUESDAY = new Date("2026-12-22T09:30:00Z"); // 10:30 in Paris

test("7 j is seven days with today, whatever the weekday", () => {
  assert.deepEqual(periodRange("7d", TUESDAY), { start: at("2026-12-15T23:00:00Z"), end: at("2026-12-22T09:30:00Z") });
  assert.equal(daysOf(periodRange("7d", TUESDAY)).length, 7);
  assert.equal(daysOf(periodRange("30d", TUESDAY)).length, 30);
});

test("the period before has the same length and stops at the same time of day", () => {
  assert.deepEqual(previousRange("today", TUESDAY), { start: at("2026-12-20T23:00:00Z"), end: at("2026-12-21T09:30:00Z") });
  assert.deepEqual(previousRange("7d", TUESDAY), { start: at("2026-12-08T23:00:00Z"), end: at("2026-12-15T09:30:00Z") });
  assert.deepEqual(periodRange("yesterday", TUESDAY), { start: at("2026-12-20T23:00:00Z"), end: at("2026-12-21T23:00:00Z") });
  assert.deepEqual(previousRange("yesterday", TUESDAY), { start: at("2026-12-19T23:00:00Z"), end: at("2026-12-20T23:00:00Z") });
});

test("Paris midnight follows the change of hour", () => {
  const monday = new Date("2026-10-26T12:00:00Z"); // clocks went back on 25/10
  assert.equal(periodRange("today", monday).start, at("2026-10-25T23:00:00Z"));
  assert.deepEqual(periodRange("yesterday", monday), { start: at("2026-10-24T22:00:00Z"), end: at("2026-10-25T23:00:00Z") });
});

const range = { start: at("2026-12-20T23:00:00Z"), end: at("2026-12-22T09:30:00Z") };

const charge = (created: string, amount: number, amount_refunded = 0, status = "succeeded") => ({ created: at(created), amount, amount_refunded, status });

test("revenue leaves out refunds, failed payments and other days", () => {
  const charges = [
    charge("2026-12-21T10:00:00Z", 2000),
    charge("2026-12-21T11:00:00Z", 1500, 1500),
    charge("2026-12-22T08:00:00Z", 999, 0, "failed"),
    charge("2026-12-01T08:00:00Z", 5000),
  ];
  assert.equal(revenue(charges, range), 20);
  assert.equal(payments(charges, range), 2);
  assert.deepEqual(byDay(charges, range), [{ revenue: 20, payments: 2 }, { revenue: 0, payments: 0 }]);
});

test("a day is cut in slices of 2 hours, up to now", () => {
  const charges = [charge("2026-12-22T00:30:00Z", 1000), charge("2026-12-22T09:10:00Z", 500)];
  const line = byTwoHours(charges, periodRange("today", TUESDAY));
  assert.deepEqual(line.map((p) => p.revenue), [10, 0, 0, 0, 0, 5]); // 1 h 30 and 10 h 10 in Paris
  assert.equal(byTwoHours(charges, periodRange("yesterday", TUESDAY)).length, 12);
});

test("someone who pays twice is one person", () => {
  const paid = charge("2026-12-21T10:00:00Z", 1000);
  assert.equal(payers([{ ...paid, customer: "a" }, { ...paid, customer: { id: "a" } }, { ...paid, customer: "b" }, { ...paid, customer: null }], range), 3);
});

const sub = (interval: string, interval_count: number, unit_amount: number, more: Partial<SubscriptionLike> = {}): SubscriptionLike => ({
  status: "active",
  created: at("2026-12-21T10:00:00Z"),
  canceled_at: null,
  items: { data: [{ price: { unit_amount, recurring: { interval, interval_count } } }] },
  ...more,
});

test("a quarterly plan brings a third of its price per month", () => {
  assert.equal(monthlyRevenue([sub("month", 1, 1000), sub("month", 3, 3000), sub("year", 1, 12000)]), 30);
});

test("a subscription never paid did not start", () => {
  assert.equal(started([sub("month", 1, 1000), sub("month", 1, 1000, { status: "canceled" }), sub("month", 1, 1000, { status: "incomplete_expired" })], range), 2);
  assert.equal(ended([sub("month", 1, 1000, { canceled_at: at("2026-12-21T12:00:00Z") }), sub("month", 1, 1000, { canceled_at: at("2026-11-21T12:00:00Z") })], range), 1);
});

test("days without a visit show as 0", () => {
  assert.deepEqual(parseDaily([["2026-12-22", 5]], range), [0, 5]);
});

test("what to fix: the buyers without a location, then the slowest pages", () => {
  const pages = parsePages([["/checkout", 906, 441, 551, 3409, 110, 112, 129], ["/dashboard", 425, 96, 177, 1636, 131, 3298, 104], ["/app", 25, 9, 15, 9000, 3, 0, 0]], []);
  assert.deepEqual(buildFixes(pages, { paid: 26, located: 12 }), [
    { label: "Acheteurs sans loc appliquée", value: "14 sur 26" },
    { label: "Espace client : lent à réagir", value: "3,3 s" },
    { label: "Paiement : lent à s'afficher", value: "3,4 s" },
  ]);
  assert.deepEqual(buildFixes([], { paid: 0, located: 0 }), []);
});

test("the same problem seen twice is one line", () => {
  const [p, ...rest] = buildProblems([["error", "", 'x\\nAppNotInstalledError: No app', 3, 5], ["error", null, "AppNotInstalledError: No app", 2, 4]]);
  assert.deepEqual([p.page, p.label, p.times, p.people, rest.length], ["App ordinateur", "AppNotInstalledError: No app", 5, 5, 0]);
});

test("the axis stops just above the highest value, on round numbers", () => {
  assert.deepEqual(marks(6400), [0, 2000, 4000, 6000, 8000]);
  assert.deepEqual(marks(19), [0, 5, 10, 15, 20]);
  assert.deepEqual(marks(3), [0, 1, 2, 3]);
  assert.deepEqual(marks(0), [0, 1]);
});

test("the curve stays between its points", () => {
  assert.equal(curve([]), "");
  const ys = [...curve([[0, 100], [10, 100], [20, 0], [30, 100]]).matchAll(/ (-?[\d.]+)/g)].map((m) => Number(m[1]));
  assert.ok(Math.min(...ys) >= 0 && Math.max(...ys) <= 100);
});

test("the small lines follow the same days and slices as the money", () => {
  const dates = [at("2026-12-22T00:30:00Z"), at("2026-12-21T10:00:00Z"), at("2026-12-01T10:00:00Z")];
  assert.deepEqual(countBy(dates, range, false), [1, 1]);
  assert.deepEqual(countBy(dates, periodRange("today", TUESDAY), true), [1, 0, 0, 0, 0, 0]);
});

test("a subscription already set to stop brings nothing more", () => {
  assert.equal(monthlyRevenue([sub("month", 1, 1000), sub("month", 1, 1000, { cancel_at_period_end: true }), sub("month", 1, 1000, { cancel_at: at("2027-01-05T10:00:00Z") })]), 10);
});
