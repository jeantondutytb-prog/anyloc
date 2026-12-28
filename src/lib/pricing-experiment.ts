import type { PricingGrid } from "@/lib/constants";

/**
 * A/B test of the price grid: half of the visitors keep the current plans
 * (9,90 € / 34,90 € / 49 €), the other half get 9,90 € / mois, 19,80 € / 3 mois
 * (3 months for the price of 2) and 49 € / an, in place of the 6-month plan
 * that hardly sells. The variant is drawn once in the proxy and kept in a
 * cookie so a visitor always sees the same prices. Off until
 * NEXT_PUBLIC_PRICING_EXPERIMENT is "on" (STRIPE_PRICE_QUARTER_V4 must exist
 * first): everyone then gets the current grid.
 *
 * Stopped tests: 19 € / 29 € / 79 € ("grid_v2", 27/10) and 89 € à vie
 * ("lifetime", 14/11). Their plans stay in PLANS for the customers who bought
 * them; the cookie was renamed so every visitor is drawn again for this test.
 */
export const PRICING_VARIANTS = ["control", "quarter"] as const;

export type PricingVariant = (typeof PRICING_VARIANTS)[number];

export const PRICING_VARIANT_COOKIE = "anyloc-pricing-variant-v4";

/** 90 days: long enough to cover the visit that ends in a purchase. */
export const PRICING_VARIANT_MAX_AGE = 60 * 60 * 24 * 90;

export function isPricingExperimentEnabled() {
  return process.env.NEXT_PUBLIC_PRICING_EXPERIMENT === "on";
}

export function parsePricingVariant(value: unknown): PricingVariant | null {
  return PRICING_VARIANTS.find((variant) => variant === value) ?? null;
}

export function pickPricingVariant(random = Math.random()): PricingVariant {
  return random < 0.5 ? "control" : "quarter";
}

/** The variant to render: always the current grid while the test is off. */
export function getEffectivePricingVariant(cookieValue: unknown): PricingVariant {
  return isPricingExperimentEnabled() && parsePricingVariant(cookieValue) === "quarter"
    ? "quarter"
    : "control";
}

/** The plans grid a variant shows. */
export function getPricingGrid(variant: PricingVariant): PricingGrid {
  return variant === "quarter" ? "v4" : "v1";
}

/** Variant of this browser, read from the cookie set by the proxy. */
export function readPricingVariantCookie(): PricingVariant {
  if (typeof document === "undefined") {
    return "control";
  }

  const match = document.cookie.match(
    new RegExp(`(?:^|; )${PRICING_VARIANT_COOKIE}=([^;]*)`)
  );
  return getEffectivePricingVariant(match?.[1]);
}

// Links across the site carry current-grid plan ids (the landing CTAs pass
// "monthly" or "annual"): the checkout translates them into the visitor's
// grid. Ids of the stopped grids are sent to their closest plan.
const TO_QUARTER_GRID: Record<string, string> = {
  monthly: "monthly_v4",
  "6months": "quarter_v4",
  annual: "annual_v4",
  month_v2: "monthly_v4",
  quarter_v2: "quarter_v4",
  year_v2: "annual_v4",
  monthly_v3: "monthly_v4",
  annual_v3: "annual_v4",
  lifetime: "annual_v4",
};

const TO_CONTROL: Record<string, string> = {
  month_v2: "monthly",
  quarter_v2: "6months",
  year_v2: "annual",
  monthly_v3: "monthly",
  annual_v3: "annual",
  lifetime: "annual",
  monthly_v4: "monthly",
  quarter_v4: "6months",
  annual_v4: "annual",
};

export function planIdForVariant(planId: string, variant: PricingVariant) {
  const mapping = variant === "quarter" ? TO_QUARTER_GRID : TO_CONTROL;
  return mapping[planId] ?? planId;
}
