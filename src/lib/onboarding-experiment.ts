/**
 * The onboarding: destination and teleport preview (/onboarding), signup, the
 * quiz (/onboarding/quiz), then the plans. Everyone gets it since the A/B test
 * against "signup, then /checkout" ended (December 2026, no winner on
 * purchases, more signups with the quiz). The test's leftover
 * anyloc-onboarding-variant cookie is no longer read.
 *
 * The web remote (/app) is a retired entry but stays reachable.
 */
export const ONBOARDING_QUIZ_PATH = "/onboarding/quiz";

export const REMOTE_APP_PATH = "/app";

export function getOnboardingQuizUrl(planId: string) {
  return `${ONBOARDING_QUIZ_PATH}?plan=${planId}`;
}

/** Signup first, then the quiz. */
export function getQuizSignupUrl(planId: string) {
  return `/signup?plan=${planId}&next=${encodeURIComponent(getOnboardingQuizUrl(planId))}`;
}

export function isOnboardingQuizPath(path: string | null | undefined) {
  return (path ?? "").split("?")[0] === ONBOARDING_QUIZ_PATH;
}

/** Signup first, then the web remote: where the app half of the landing CTAs go. */
export function getAppSignupUrl(planId: string) {
  return `/signup?plan=${planId}&next=${encodeURIComponent(REMOTE_APP_PATH)}`;
}

export function isRemoteAppPath(path: string | null | undefined) {
  return (path ?? "").split("?")[0] === REMOTE_APP_PATH;
}
