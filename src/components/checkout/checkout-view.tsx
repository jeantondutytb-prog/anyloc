"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnyLocCheckoutPanel } from "@/components/pricing/anyloc-checkout-panel";
import { Logo } from "@/components/ui/logo";
import { cn } from "@/lib/utils";
import type { ReturningCustomer } from "@/lib/checkout-copy";
import { DEFAULT_PLAN_ID, isValidPlanId } from "@/lib/constants";
import {
  ONBOARDING_DESTINATION_KEY,
  type OnboardingDestination,
} from "@/lib/onboarding-destinations";
import { readQuizResult, type QuizResult } from "@/lib/onboarding-quiz";
import type { PriceDisplayVariant } from "@/lib/price-display-experiment";
import type { PaywallEmailOffer } from "@/lib/checkout-email-offer";
import type { PaywallBlackFriday } from "@/lib/black-friday";

// The paywall keeps only what a buyer may need: the legal pages and support.
const CHECKOUT_FOOTER_LINKS = [
  { label: "CGV", href: "/conditions-generales" },
  { label: "Remboursement", href: "/politique-de-remboursement" },
  { label: "Confidentialité", href: "/politique-de-confidentialite" },
  { label: "Contact", href: "/contact" },
];

function normalizeCheckoutPlan(planId: string) {
  return isValidPlanId(planId) ? planId : DEFAULT_PLAN_ID;
}

export function CheckoutView({
  initialPlanId,
  canceled,
  stripePublishableKey,
  offerEndsAt,
  emailOffer,
  blackFriday,
  focusPayment: initialFocusPayment,
  returning,
  fromQuiz,
  autoPay,
  priceDisplay,
  previewAnnualExit,
}: {
  initialPlanId: string;
  canceled?: boolean;
  stripePublishableKey: string;
  /** End of the -50 % welcome offer (ISO), while it runs. */
  offerEndsAt?: string | null;
  emailOffer?: PaywallEmailOffer | null;
  /** Black Friday prices, decided by the server (null when off). */
  blackFriday?: PaywallBlackFriday | null;
  focusPayment?: boolean;
  returning?: ReturningCustomer | null;
  /** Arrived from the quiz onboarding: its recommendation shapes the paywall. */
  fromQuiz?: boolean;
  /** Quiz arm, from the plan sheet (?payer=1): the payment popup opens on arrival. */
  autoPay?: boolean;
  /** A/B test: plans priced per day or per month. */
  priceDisplay?: PriceDisplayVariant;
  /** Dev preview only: open on the annual exit offer sheet. */
  previewAnnualExit?: boolean;
}) {
  const router = useRouter();
  const [selectedPlanId, setSelectedPlanId] = useState(
    normalizeCheckoutPlan(initialPlanId)
  );
  const [destination, setDestination] = useState<OnboardingDestination | undefined>();
  const [focusPayment, setFocusPayment] = useState(Boolean(initialFocusPayment));
  const [quiz, setQuiz] = useState<QuizResult | null>(null);

  useEffect(() => {
    try {
      const stored = window.sessionStorage.getItem(ONBOARDING_DESTINATION_KEY);
      if (stored) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage is only readable after hydration
        setDestination(JSON.parse(stored) as OnboardingDestination);
      }
    } catch {
      setDestination(undefined);
    }
    if (fromQuiz) {
      setQuiz(readQuizResult());
    }
  }, [fromQuiz]);

  // The handoff is one-shot: a reload shows the plan list, not the popup.
  useEffect(() => {
    if (!autoPay) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("payer");
    window.history.replaceState(window.history.state, "", url);
  }, [autoPay]);

  function selectPlan(planId: string) {
    setSelectedPlanId(planId);
    // The quiz arm keeps its marker, so the server render stays on the plan list.
    router.replace(`/checkout?plan=${planId}${fromQuiz ? "&parcours=quiz" : ""}`, { scroll: false });
  }

  return (
    <div className="relative flex min-h-screen flex-col bg-background text-foreground">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute top-1/4 left-1/2 h-[500px] w-[800px] -translate-x-1/2 bg-[radial-gradient(closest-side,rgb(236_72_153/0.12),transparent)]" />
        <div className="absolute top-0 right-0 h-[300px] w-[400px] bg-[radial-gradient(closest-side,rgb(139_92_246/0.12),transparent)]" />
      </div>

      {/* Same floating pill as the landing header. Only the logo links home:
          no separate back button, it was the main exit of the paywall. */}
      <div className="relative px-2 pt-2 sm:px-4 sm:pt-3">
        <div className="mx-auto flex h-14 max-w-md items-center justify-center rounded-full border border-zinc-200/80 bg-white/85 px-3 shadow-lg shadow-zinc-900/5 backdrop-blur-md sm:px-4">
          <Logo />
        </div>
      </div>

      {/* Same entrance as the signup card, so arriving from auth (or Google) eases in.
          From the quiz the panel staggers its own blocks (.paywall-rise): one entrance only. */}
      <main className={cn("relative flex-1 py-5 sm:py-10", !fromQuiz && "animate-auth-enter")}>
        <AnyLocCheckoutPanel
          selectedPlanId={selectedPlanId}
          onPlanChange={selectPlan}
          stripePublishableKey={stripePublishableKey}
          destination={destination}
          canceled={canceled}
          offerEndsAt={offerEndsAt}
          emailOffer={emailOffer}
          blackFriday={blackFriday}
          focusPayment={focusPayment}
          onShowAllPlans={() => setFocusPayment(false)}
          returning={returning}
          quiz={quiz}
          fromQuiz={fromQuiz}
          autoPay={autoPay}
          priceDisplay={priceDisplay}
          previewAnnualExit={previewAnnualExit}
        />
      </main>

      <footer className="relative px-4 py-5">
        <nav className="mx-auto flex max-w-lg flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-zinc-500">
          <span>© {new Date().getFullYear()} Anyloc</span>
          {CHECKOUT_FOOTER_LINKS.map((link) => (
            <Link key={link.href} href={link.href} className="transition hover:text-zinc-900">
              {link.label}
            </Link>
          ))}
        </nav>
      </footer>
    </div>
  );
}
