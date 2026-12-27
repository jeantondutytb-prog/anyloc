// The onboarding, screen by screen: how far each person who starts it goes.

import type { Range } from "./periods";
import { MIN_SAMPLE } from "./site";

type Part = "start" | "quiz" | "end";

const quiz = (step: string) => `event = 'onboarding_quiz_step_viewed' and properties.step_name = '${step}'`;
const start = (step: string) => `event = 'onboarding_step_viewed' and properties.step_name = '${step}'`;

/**
 * In the order people see them; `when` tells the screen was reached. The quiz
 * also has a "destination" screen, a detour for those who arrive without a
 * city: left out, it is not on everyone's way.
 */
export const SCREENS: readonly { key: string; label: string; part: Part; when: string }[] = [
  { key: "city", label: "Choix de la ville", part: "start", when: start("destination") },
  { key: "preview", label: "Aperçu de la ville", part: "start", when: start("preview") },
  // The quiz's last screen sends the same event, marked "quiz".
  { key: "teleport", label: "Téléportation", part: "start", when: "event = 'onboarding_teleport_clicked' and coalesce(toString(properties.onboarding_variant), '') != 'quiz'" },
  { key: "signup", label: "Inscription", part: "start", when: "event = '$pageview' and properties.$pathname = '/signup'" },
  { key: "account", label: "Compte créé", part: "start", when: "event = 'signup_completed'" },
  { key: "intro", label: "Introduction", part: "quiz", when: quiz("intro") },
  { key: "apps", label: "Quelles apps", part: "quiz", when: quiz("apps") },
  { key: "audience", label: "Qui doit y croire", part: "quiz", when: quiz("audience") },
  { key: "frequency", label: "À quelle fréquence", part: "quiz", when: quiz("frequency") },
  { key: "device", label: "Quel téléphone", part: "quiz", when: quiz("device") },
  { key: "movement", label: "Position qui bouge", part: "quiz", when: quiz("movement") },
  { key: "tried", label: "Déjà essayé autre chose", part: "quiz", when: quiz("tried") },
  { key: "fact:compare", label: "Comparaison", part: "quiz", when: quiz("fact:compare") },
  { key: "worry", label: "Ce qui inquiète", part: "quiz", when: quiz("worry") },
  { key: "timing", label: "Pour quand", part: "quiz", when: quiz("timing") },
  { key: "finalizing", label: "Préparation", part: "quiz", when: quiz("finalizing") },
  { key: "ready", label: "Loc prête", part: "end", when: quiz("ready") },
  { key: "prices", label: "Voient les prix", part: "end", when: "event = 'quiz_plans_viewed'" },
];

/** 9 December 2026, Paris: the first full day where everyone gets this path. Before, an A/B test sent some people elsewhere. */
export const PATH_START = Date.parse("2026-12-08T23:00:00Z") / 1000;

export const onboardingRange = (range: Range): Range => ({ start: Math.max(range.start, PATH_START), end: range.end });

/**
 * [furthest screen, from 1 (0: never started), people, visitors among them].
 * Reaching a screen counts as having passed those before it, so a missed event
 * or a reload does not make a hole. It also matters for the account: PostHog
 * files some "signup_completed" under a second identity, but the same people
 * are then seen in the quiz. Only those who opened /onboarding are followed:
 * others come straight to signup.
 */
export function onboardingQuery({ start: from, end }: Range): string {
  if (!Number.isInteger(from) || !Number.isInteger(end)) throw new Error("range bounds must be whole seconds");
  const furthest = SCREENS.map((s, i) => `${s.when}, ${i + 1}`).join(",\n      ");
  return `select if(started, furthest, 0) as screen, count() as people, countIf(visited) as visitors
from (
  select person_id,
    countIf(event = 'onboarding_step_viewed') > 0 as started,
    countIf(event = '$pageview') > 0 as visited,
    max(multiIf(
      ${furthest},
      0)) as furthest
  from events
  where timestamp >= fromUnixTimestamp(${from}) and timestamp < fromUnixTimestamp(${end})
    and event in ('$pageview', 'onboarding_step_viewed', 'onboarding_teleport_clicked', 'signup_completed', 'onboarding_quiz_step_viewed', 'quiz_plans_viewed')
  group by person_id
)
group by screen order by screen`;
}

/** `left`: how many stop on this screen. */
export type OnboardingScreen = { key: string; label: string; part: Part; people: number; left: number };
export type Onboarding = { visitors: number; screens: OnboardingScreen[]; worst: OnboardingScreen | null };

export function parseOnboarding(rows: unknown[][]): Onboarding {
  const stopped = new Map(rows.map(([screen, people]) => [Number(screen), Number(people) || 0]));
  const visitors = rows.reduce((sum, row) => sum + (Number(row[2]) || 0), 0);
  let people = 0;
  const screens = SCREENS.map(({ key, label, part }, i) => ({ key, label, part, at: i + 1 }))
    .reverse()
    .map(({ at, ...screen }) => {
      const here = stopped.get(at) ?? 0;
      people += here;
      // Nobody "stops" on the last one: what follows is the purchase.
      return { ...screen, people, left: at === SCREENS.length ? 0 : here };
    })
    .reverse();
  const worst = screens
    .filter((s) => s.people >= MIN_SAMPLE && s.left > 0)
    .sort((a, b) => b.left / b.people - a.left / a.people)[0];
  return { visitors, screens, worst: worst ?? null };
}
