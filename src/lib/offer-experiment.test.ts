import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  getEffectiveOfferVariant,
  parseOfferVariant,
  pickOfferVariant,
} from "@/lib/offer-experiment";

describe("offer experiment", () => {
  const previous = process.env.NEXT_PUBLIC_OFFER_EXPERIMENT;

  afterEach(() => {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_OFFER_EXPERIMENT;
    else process.env.NEXT_PUBLIC_OFFER_EXPERIMENT = previous;
  });

  it("splits visitors in two halves", () => {
    assert.equal(pickOfferVariant(0), "plans");
    assert.equal(pickOfferVariant(0.499), "plans");
    assert.equal(pickOfferVariant(0.5), "single");
    assert.equal(pickOfferVariant(0.999), "single");
  });

  it("rejects unknown cookie values", () => {
    assert.equal(parseOfferVariant("single"), "single");
    assert.equal(parseOfferVariant("quarter"), null);
    assert.equal(parseOfferVariant(undefined), null);
  });

  it("shows the three plans to everyone while the test is off", () => {
    delete process.env.NEXT_PUBLIC_OFFER_EXPERIMENT;
    assert.equal(getEffectiveOfferVariant("single"), "plans");
    process.env.NEXT_PUBLIC_OFFER_EXPERIMENT = "on";
    assert.equal(getEffectiveOfferVariant("single"), "single");
    assert.equal(getEffectiveOfferVariant("plans"), "plans");
    assert.equal(getEffectiveOfferVariant(undefined), "plans");
  });
});
