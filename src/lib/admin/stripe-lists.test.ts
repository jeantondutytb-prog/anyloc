import assert from "node:assert/strict";
import { test } from "node:test";
import { pieces, queue } from "./stripe-lists";

const DAY = 86_400;

test("the pieces cover the range once, the latest first", () => {
  const cut = pieces({ start: 0, end: 16 * DAY + 5 }, 7);
  assert.deepEqual(cut.map((r) => [r.start, r.end]), [
    [9 * DAY + 5, 16 * DAY + 5],
    [2 * DAY + 5, 9 * DAY + 5],
    [0, 2 * DAY + 5],
  ]);
  assert.deepEqual(pieces({ start: 3, end: 10 }, 7), [{ start: 3, end: 10 }]);
  assert.deepEqual(pieces({ start: 3, end: 3 }, 7), []);
});

test("the queue never runs more than its limit, and a failure frees its place", async () => {
  const run = queue(2);
  let now = 0;
  let most = 0;
  const task = (i: number) => async () => {
    most = Math.max(most, ++now);
    await new Promise((r) => setTimeout(r, 1));
    now--;
    if (i === 1) throw new Error("x");
    return i;
  };
  const results = await Promise.allSettled([0, 1, 2, 3, 4, 5].map((i) => run(task(i))));
  assert.equal(most, 2);
  assert.deepEqual(results.map((r) => (r.status === "fulfilled" ? r.value : "x")), [0, "x", 2, 3, 4, 5]);
});
