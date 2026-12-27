import assert from "node:assert/strict";
import { test } from "node:test";
import { getQuizSequence } from "../onboarding-quiz";
import { onboardingQuery, onboardingRange, parseOnboarding, PATH_START, SCREENS } from "./onboarding";

const at = (key: string) => SCREENS.findIndex((s) => s.key === key) + 1;

test("the quiz screens are those of the real quiz, in the same order", () => {
  const real = getQuizSequence({}).map((s) => (s.kind === "question" ? s.question.id : `fact:${s.fact.id}`));
  assert.deepEqual(SCREENS.filter((s) => s.part === "quiz").map((s) => s.key), ["intro", ...real, "finalizing"]);
});

test("someone who reached a screen passed all those before it", () => {
  const { screens, visitors, worst } = parseOnboarding([[0, 50, 48], [at("city"), 5, 5], [at("signup"), 30, 30], [at("prices"), 65, 64]]);
  const of = (key: string) => screens.find((s) => s.key === key)!;
  assert.equal(visitors, 147);
  assert.deepEqual([of("city").people, of("city").left], [100, 5]);
  assert.deepEqual([of("signup").people, of("signup").left], [95, 30]);
  assert.deepEqual([of("account").people, of("account").left], [65, 0]);
  assert.deepEqual([of("prices").people, of("prices").left], [65, 0]);
  assert.equal(worst?.key, "signup");
});

test("too few people: no worst screen", () => {
  assert.equal(parseOnboarding([[at("city"), 3, 3], [at("prices"), 4, 4]]).worst, null);
  assert.equal(parseOnboarding([]).worst, null);
});

test("nothing is counted before everyone got this path", () => {
  assert.deepEqual(onboardingRange({ start: PATH_START - 10, end: PATH_START + 10 }), { start: PATH_START, end: PATH_START + 10 });
  assert.deepEqual(onboardingRange({ start: PATH_START + 5, end: PATH_START + 10 }), { start: PATH_START + 5, end: PATH_START + 10 });
  assert.throws(() => onboardingQuery({ start: 1.5, end: 2 }));
});
