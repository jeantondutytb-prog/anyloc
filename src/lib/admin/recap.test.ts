import assert from "node:assert/strict";
import { test } from "node:test";
import { upcoming, type SubscriptionLike } from "./money";
import { daysOf } from "./periods";
import { covered, coveredRange, perThousand } from "./recap";

test("RPM counts only the money of the days with views", () => {
  const days = covered([null, null, 10_000, 30_000]);
  assert.deepEqual(days, { from: 2, to: 3, views: 40_000 });
  assert.equal(perThousand([500, 500, 20, 60], days), 2);
});

test("a day without a reading in the middle keeps its money: the next reading holds its views", () => {
  assert.equal(perThousand([10, 10, 10], covered([1000, null, 2000])), 10);
});

test("no reading, or no view: no RPM", () => {
  assert.equal(covered([null, null]), null);
  assert.equal(perThousand([10], null), null);
  assert.equal(perThousand([10], covered([0])), null);
});

test("the covered days are the right ones, even when the clocks change", () => {
  const start = Date.parse("2026-10-23T22:00:00Z") / 1000; // midnight in Paris, 24/10; clocks go back on 25/10
  assert.deepEqual(daysOf(coveredRange(start, { from: 1, to: 3, views: 1 })), ["2026-10-25", "2026-10-26", "2026-10-27"]);
  assert.deepEqual(daysOf(coveredRange(start, { from: 0, to: 0, views: 1 })), ["2026-10-24"]);
});

test("renewals to come: within the days asked, without those set to stop", () => {
  const now = 1_000_000;
  const sub = (inDays: number, more: Partial<SubscriptionLike> = {}): SubscriptionLike => ({
    status: "active",
    created: 0,
    canceled_at: null,
    items: { data: [{ current_period_end: now + inDays * 86_400, price: { unit_amount: 990, recurring: { interval: "month", interval_count: 1 } } }] },
    ...more,
  });
  const subs = [sub(2), sub(20), sub(40), sub(3, { cancel_at_period_end: true })];
  assert.deepEqual(upcoming(subs, now, 7), { count: 1, amount: 9.9 });
  assert.deepEqual(upcoming(subs, now, 30), { count: 2, amount: 19.8 });
});
