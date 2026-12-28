import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { OnboardingQuizView } from "@/components/onboarding/onboarding-quiz-view";
import type { PaywallBlackFriday } from "@/lib/black-friday";
import { getPaywallBlackFridayForUser } from "@/lib/black-friday-server";
import { DEFAULT_PLAN_ID, isValidPlanId } from "@/lib/constants";
import { getEffectiveOfferVariant, OFFER_VARIANT_COOKIE } from "@/lib/offer-experiment";
import { getQuizSignupUrl } from "@/lib/onboarding-experiment";
import { getSubscriptionAccessForUser } from "@/lib/subscription";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { getVisitorLocation } from "@/lib/visitor-location";

export const metadata = {
  title: "Ta loc — Anyloc",
  description: "Choisis ta destination et prépare ta fausse position.",
  robots: { index: false },
};

/** Second half of the onboarding: reached right after signup. */
export default async function OnboardingQuizPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string }>;
}) {
  const { plan } = await searchParams;
  const planId = isValidPlanId(plan) ? plan! : DEFAULT_PLAN_ID;
  // Black Friday on the plan sheet: same server computation as /checkout.
  let blackFriday: PaywallBlackFriday | null = null;

  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      redirect(getQuizSignupUrl(planId));
    }
    const access = await getSubscriptionAccessForUser(user.id, user.email);
    if (access.hasAccess) {
      redirect("/dashboard");
    }
    blackFriday = await getPaywallBlackFridayForUser(user.id);
  }

  // The teleport pin starts where the visitor is (city from their IP).
  const visitorLocation = await getVisitorLocation();
  const offerVariant = getEffectiveOfferVariant((await cookies()).get(OFFER_VARIANT_COOKIE)?.value);
  return (
    <OnboardingQuizView
      visitorLocation={visitorLocation}
      blackFriday={blackFriday}
      offerVariant={offerVariant}
    />
  );
}
