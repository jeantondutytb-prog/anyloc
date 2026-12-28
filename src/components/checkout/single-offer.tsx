"use client";

import { useState } from "react";
import { Check, ChevronRight, ShieldCheck } from "lucide-react";
import { GuaranteeSheet } from "@/components/checkout/guarantee-sheet";
import type { Plan } from "@/lib/constants";
import { getPlanMonths } from "@/lib/price-display-experiment";
import { formatOrderPrice, getPerMonthPrice } from "@/lib/quiz-paywall";

/**
 * The "single" half of lib/offer-experiment: only the plan the quiz
 * recommends, with the amount really charged, the guarantee, and a link to the
 * other plans. The pinned button stays the parent's (QuizPlanCta).
 */
export function SingleOffer({
  title,
  titleId,
  plan,
  reason,
  onShowAll,
}: {
  title: { before: string; highlight: string; after: string };
  titleId: string;
  plan: Plan;
  reason: string;
  onShowAll: () => void;
}) {
  const [guaranteeOpen, setGuaranteeOpen] = useState(false);
  const months = getPlanMonths(plan.id);
  const benefits = ["Loc illimitée sur toutes tes apps", plan.perk, "Installation guidée pas à pas"];

  return (
    <div>
      <h2
        id={titleId}
        className="text-center text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl"
      >
        {title.before} <span className="gradient-text">{title.highlight}</span>
        {title.after}
      </h2>
      <p className="mt-2 text-center text-sm text-zinc-500">
        Ta position est prête. Voici la formule qui te va.
      </p>

      <div className="relative mt-7 rounded-3xl border border-pink-500 bg-white px-5 pb-4 pt-5 ring-2 ring-pink-500/25">
        <span className="absolute -top-3 left-5 whitespace-nowrap rounded-full bg-gradient-to-r from-pink-500 to-violet-500 px-3 py-1 text-xs font-semibold text-white">
          Idéal pour toi
        </span>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-lg font-semibold text-zinc-900">{plan.name}</p>
            <p className="mt-0.5 text-sm leading-snug text-zinc-500">{reason}</p>
          </div>
          <div className="shrink-0 text-right">
            <p className="whitespace-nowrap text-3xl font-bold tabular-nums tracking-tight text-zinc-900">
              {formatOrderPrice(plan.price)}
            </p>
            <p className="mt-0.5 whitespace-nowrap text-sm tabular-nums text-zinc-500">
              {months > 1 ? `soit ${getPerMonthPrice(plan)} €/mois` : "par mois"}
            </p>
          </div>
        </div>
        <ul className="mt-4 space-y-2 border-t border-zinc-100 pt-3.5">
          {benefits.map((item) => (
            <li key={item} className="flex items-start gap-2.5 text-sm text-zinc-700">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-pink-600" aria-hidden />
              {item}
            </li>
          ))}
        </ul>
      </div>

      <button
        type="button"
        onClick={() => setGuaranteeOpen(true)}
        data-track="checkout_guarantee_conditions_clicked"
        className="mt-3 flex w-full items-center gap-3 rounded-2xl bg-zinc-50 px-4 py-3 text-left transition active:bg-zinc-100"
      >
        <ShieldCheck className="h-6 w-6 shrink-0 text-pink-600" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold leading-snug text-zinc-900">
            Garantie 48 h
          </span>
          <span className="mt-0.5 block text-sm leading-snug text-zinc-500">
            Si ta loc ne bouge pas, ton 1er paiement est remboursé.
          </span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden />
      </button>

      <button
        type="button"
        onClick={onShowAll}
        className="mx-auto mt-1 block min-h-11 px-4 text-sm font-medium text-zinc-600 underline decoration-zinc-300 underline-offset-4 transition hover:text-zinc-900"
      >
        Voir les autres formules
      </button>

      <GuaranteeSheet open={guaranteeOpen} onClose={() => setGuaranteeOpen(false)} />
    </div>
  );
}
