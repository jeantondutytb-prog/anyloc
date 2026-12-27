// The one thing to work on: the step from visit to purchase that got worse, else the one that loses the most.

import { funnelSteps, MIN_SAMPLE, type Funnel } from "./site";

export type Priority = {
  /** "drop": worse than the period before. "loss": nothing got worse, this step loses the most people. */
  kind: "drop" | "loss";
  from: string;
  to: string;
  /** Share of people who go from one step to the next. */
  rate: number;
  before: number | null;
  /** People who would have gone on at the rate of before (drop), or who stopped there (loss). */
  people: number;
  action: string;
};

const ACTIONS: Record<keyof Funnel, string> = {
  visitors: "",
  signups: "Regarde sur quelle page les visiteurs s'arrêtent avant de créer un compte.",
  prices: "Refais l'inscription sur ton téléphone et note où ça bloque avant les prix.",
  card: "Lis « Pourquoi ils ne paient pas », puis teste une seule offre à la fois.",
  paid: "Fais un paiement test sur ton téléphone, puis regarde les bugs de la page Paiement.",
};
const KEYS = ["visitors", "signups", "prices", "card", "paid"] as const satisfies readonly (keyof Funnel)[];

/** One chance in twenty to be a fluke, at most. */
const CERTAIN = 1.645;

/** How far apart two rates are, in standard errors. Positive when the rate went down. */
function drop(now: number, nowFrom: number, before: number, beforeFrom: number): number {
  const both = (now + before) / (nowFrom + beforeFrom);
  const error = Math.sqrt(both * (1 - both) * (1 / nowFrom + 1 / beforeFrom));
  return error ? (before / beforeFrom - now / nowFrom) / error : 0;
}

export function findPriority(now: Funnel, before: Funnel): Priority | null {
  const steps = funnelSteps(now);
  const moves = KEYS.slice(1).flatMap((key, i) => {
    const last = KEYS[i];
    const [from, to] = [now[last], now[key]];
    // More people after than before: some skip the step, the rate means nothing.
    if (from < MIN_SAMPLE || to > from) return [];
    const known = before[last] >= MIN_SAMPLE && before[key] <= before[last];
    const was = known ? before[key] / before[last] : null;
    return [{
      from: steps[i].label,
      to: steps[i + 1].label,
      rate: to / from,
      before: was,
      stopped: from - to,
      missing: was == null ? 0 : was * from - to,
      worse: known && drop(to, from, before[key], before[last]) >= CERTAIN,
      action: ACTIONS[key],
    }];
  });
  const worst = moves.filter((m) => m.worse).sort((a, b) => b.missing - a.missing)[0];
  // The first step always loses the most in number: compare shares, not people.
  const chosen = worst ?? moves.sort((a, b) => a.rate - b.rate)[0];
  if (!chosen) return null;
  const { from, to, rate, before: was, action } = chosen;
  return { kind: worst ? "drop" : "loss", from, to, rate, before: was, people: Math.round(worst ? chosen.missing : chosen.stopped), action };
}
