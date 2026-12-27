import assert from "node:assert/strict";
import { test } from "node:test";
import { findPriority } from "./priority";

const before = { visitors: 1000, signups: 300, prices: 240, card: 100, paid: 50 };

test("the step that got worse comes first, with the people it cost", () => {
  const p = findPriority({ ...before, card: 60, paid: 30 }, before);
  assert.equal(p?.kind, "drop");
  assert.equal(p?.to, "Ouvrent le paiement");
  assert.equal(p?.people, 40);
});

test("a small change is not called a drop", () => {
  const p = findPriority({ ...before, paid: 47 }, before);
  assert.equal(p?.kind, "loss");
  assert.equal(p?.to, "Créent un compte");
  assert.equal(p?.people, 700);
});

test("too few people, or a step that some skip: nothing is said about it", () => {
  assert.equal(findPriority({ visitors: 12, signups: 3, prices: 2, card: 1, paid: 0 }, before), null);
  assert.notEqual(findPriority({ ...before, signups: 200, prices: 240 }, before)?.to, "Voient les prix");
});

test("without a period before, the biggest loss is shown", () => {
  const p = findPriority(before, { visitors: 0, signups: 0, prices: 0, card: 0, paid: 0 });
  assert.deepEqual([p?.kind, p?.before], ["loss", null]);
});
