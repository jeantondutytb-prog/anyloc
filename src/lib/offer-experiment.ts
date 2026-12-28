/**
 * A/B test of the end of the quiz, at the same prices: half of the visitors
 * keep the three plans side by side ("plans"), the other half first see only
 * the plan the quiz recommends, with the others behind a link ("single").
 * On 28/12, 122 people reached the prices and 12 pressed the button.
 *
 * Drawn once in the proxy and kept in a cookie. Read it on
 * quiz_plans_continue first (enough people to conclude), then check
 * purchase_completed, both through the offer_variant person property. Off
 * until NEXT_PUBLIC_OFFER_EXPERIMENT is "on": everyone then gets the three
 * plans. One test at a time: never on together with the pricing test.
 */
export const OFFER_VARIANTS = ["plans", "single"] as const;

export type OfferVariant = (typeof OFFER_VARIANTS)[number];

export const OFFER_VARIANT_COOKIE = "anyloc-offer-variant";

/** 90 days: long enough to cover the visit that ends in a purchase. */
export const OFFER_VARIANT_MAX_AGE = 60 * 60 * 24 * 90;

export function isOfferExperimentEnabled() {
  return process.env.NEXT_PUBLIC_OFFER_EXPERIMENT === "on";
}

export function parseOfferVariant(value: unknown): OfferVariant | null {
  return OFFER_VARIANTS.find((variant) => variant === value) ?? null;
}

export function pickOfferVariant(random = Math.random()): OfferVariant {
  return random < 0.5 ? "plans" : "single";
}

/** The version to render: always the three plans while the test is off. */
export function getEffectiveOfferVariant(cookieValue: unknown): OfferVariant {
  return (isOfferExperimentEnabled() && parseOfferVariant(cookieValue)) || "plans";
}
