import assert from "node:assert/strict";
import { test } from "node:test";
import { parseExpense, spent, stripeCosts, type Expense } from "./expenses";

const at = (iso: string) => Date.parse(iso) / 1000;
/** From 1 December to the end of the 31st, Paris. */
const DECEMBER = { start: at("2026-11-30T23:00:00Z"), end: at("2026-12-31T23:00:00Z") };
const WEEK = { start: at("2026-12-20T23:00:00Z"), end: at("2026-12-27T11:00:00Z") };
const expense = (over: Partial<Expense>): Expense => ({ id: "1", label: "x", category: "tools", cents: 3100, monthly: false, startsOn: "2026-12-21", endsOn: null, ...over });

test("paid once: counted on its day only", () => {
  assert.equal(spent([expense({})], WEEK).total, 31);
  assert.equal(spent([expense({ startsOn: "2026-12-20" })], WEEK).total, 0);
});

test("monthly: a full month costs its price, a week costs 7 days", () => {
  const e = expense({ monthly: true, startsOn: "2026-10-05" });
  assert.equal(spent([e], DECEMBER).total, 31);
  assert.equal(spent([e], WEEK).total, 7);
  assert.equal(spent([{ ...e, endsOn: "2026-12-22" }], WEEK).total, 2);
  assert.equal(spent([{ ...e, startsOn: "2026-12-27" }], WEEK).total, 1);
});

test("only ads and clippers bring clients in", () => {
  const all = [expense({ category: "ads" }), expense({ category: "clippers", cents: 900 }), expense({ category: "other" }), expense({})];
  assert.deepEqual(spent(all, WEEK), { total: 102, clients: 40 });
});

test("Stripe: fees on payments, fees billed apart and disputes; not payouts nor refunds", () => {
  const move = (type: string, reporting_category: string, amount: number, fee: number) => ({ type, reporting_category, amount, fee });
  assert.equal(
    stripeCosts([
      move("charge", "charge", 990, 40),
      move("stripe_fee", "fee", -29, 0),
      move("adjustment", "dispute", -990, 2000),
      move("refund", "refund", -990, 0),
      move("payout", "payout", -5000, 0),
    ]),
    30.59,
  );
});

test("the form: amounts as typed in France, and clear refusals", () => {
  const form = (over: Record<string, string> = {}) => {
    const f = new FormData();
    for (const [k, v] of Object.entries({ label: " Pub  Snap ", amount: "1 200,5", category: "ads", date: "2026-12-27", rhythm: "once", ...over })) f.set(k, v);
    return parseExpense(f, "2026-12-27");
  };
  assert.deepEqual(form(), { expense: { label: "Pub Snap", category: "ads", cents: 120050, monthly: false, startsOn: "2026-12-27" } });
  assert.ok("expense" in form({ amount: "0,29 €", rhythm: "monthly" }));
  const refused: Record<string, string>[] = [{ label: " " }, { label: "a".repeat(81) }, { amount: "0" }, { amount: "-5" }, { amount: "1,234" }, { amount: "abc" }, { category: "x" }, { date: "2026-12-28" }, { date: "2026-02-31" }, { date: "" }];
  for (const wrong of refused) assert.ok("error" in form(wrong), JSON.stringify(wrong));
});
