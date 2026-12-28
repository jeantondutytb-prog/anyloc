import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  getCanonicalPlanId,
  getGridPlans,
  getPlanGrid,
  isOneTimePlanId,
  PLANS,
} from "@/lib/constants";
import { planPriceCents } from "@/lib/black-friday";
import { getEmailOffer } from "@/lib/checkout-email-offer";
import {
  getEffectivePricingVariant,
  getPricingGrid,
  parsePricingVariant,
  pickPricingVariant,
  planIdForVariant,
} from "@/lib/pricing-experiment";

describe("pricing experiment", () => {
  const previous = process.env.NEXT_PUBLIC_PRICING_EXPERIMENT;

  afterEach(() => {
    process.env.NEXT_PUBLIC_PRICING_EXPERIMENT = previous;
  });

  it("splits visitors in two halves", () => {
    assert.equal(pickPricingVariant(0.2), "control");
    assert.equal(pickPricingVariant(0.7), "quarter");
  });

  it("rejects unknown cookie values, including the stopped tests", () => {
    assert.equal(parsePricingVariant("quarter"), "quarter");
    assert.equal(parsePricingVariant("lifetime"), null);
    assert.equal(parsePricingVariant("grid_v2"), null);
    assert.equal(parsePricingVariant("cheap"), null);
  });

  it("keeps everyone on the current grid while the test is off", () => {
    process.env.NEXT_PUBLIC_PRICING_EXPERIMENT = "";
    assert.equal(getEffectivePricingVariant("quarter"), "control");
    process.env.NEXT_PUBLIC_PRICING_EXPERIMENT = "on";
    assert.equal(getEffectivePricingVariant("quarter"), "quarter");
    assert.equal(getEffectivePricingVariant(undefined), "control");
  });

  it("shows 1 month, 3 months and 1 year to the quarter half", () => {
    assert.deepEqual(
      getGridPlans(getPricingGrid("quarter")).map((plan) => plan.id),
      ["monthly_v4", "quarter_v4", "annual_v4"]
    );
    assert.deepEqual(
      getGridPlans(getPricingGrid("control")).map((plan) => plan.id),
      ["monthly", "6months", "annual"]
    );
  });

  it("translates plan ids into the visitor's grid", () => {
    assert.equal(planIdForVariant("monthly", "quarter"), "monthly_v4");
    assert.equal(planIdForVariant("6months", "quarter"), "quarter_v4");
    assert.equal(planIdForVariant("annual", "quarter"), "annual_v4");
    assert.equal(planIdForVariant("quarter_v4", "quarter"), "quarter_v4");
    assert.equal(planIdForVariant("quarter_v4", "control"), "6months");
    assert.equal(planIdForVariant("lifetime", "control"), "annual");
    assert.equal(planIdForVariant("annual_v3", "control"), "annual");
    assert.equal(planIdForVariant("year_v2", "control"), "annual");
    assert.equal(planIdForVariant("annual", "control"), "annual");
  });

  it("maps every plan of the other grids, so no visitor leaves their variant", () => {
    for (const plan of PLANS) {
      assert.equal(getPlanGrid(planIdForVariant(plan.id, "quarter")), "v4", plan.id);
      assert.equal(getPlanGrid(planIdForVariant(plan.id, "control")), "v1", plan.id);
    }
  });

  it("changes only the middle plan: 3 months at the price of 2, without the iPhone app", () => {
    const [month, quarter, year] = getGridPlans("v4");
    const [month1, , year1] = getGridPlans("v1");
    assert.equal(month.price, month1.price);
    assert.equal(year.price, year1.price);
    assert.equal(planPriceCents(quarter), 2 * planPriceCents(month));
    assert.deepEqual([month, quarter, year].map((plan) => plan.mobileApp), [false, false, true]);
    // Same running discounts on both sides, or the test would compare those too.
    assert.equal(getEmailOffer("monthly_v4"), getEmailOffer("monthly"));
    assert.equal(getEmailOffer("annual_v4"), getEmailOffer("annual"));
    assert.equal(getEmailOffer("quarter_v4"), getEmailOffer("6months"));
  });

  it("only the lifetime plan is paid once", () => {
    assert.equal(isOneTimePlanId("lifetime"), true);
    assert.equal(isOneTimePlanId("annual_v3"), false);
    assert.equal(isOneTimePlanId("monthly"), false);
    assert.equal(isOneTimePlanId(null), false);
  });

  it("keeps a plan id when its Stripe price is unknown", () => {
    assert.equal(getCanonicalPlanId("lifetime"), "lifetime");
    assert.equal(getCanonicalPlanId("monthly"), "monthly");
  });
});
