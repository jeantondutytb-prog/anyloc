import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  getAskedQuestions,
  cleanOtherApp,
  getQuizAppChips,
  getMainQuizApp,
  OTHER_APP_MAX_LENGTH,
  getQuizFinalSteps,
  getFinalizingTimeline,
  FINALIZING_TOTAL_MS,
  getQuizRecommendation,
  getQuizVisibleLine,
  getWorryReassurance,
  getQuizSequence,
  getQuizTimingLine,
  listQuizApps,
  QUIZ_FACTS,
  QUIZ_QUESTIONS,
  type QuizAnswers,
} from "./onboarding-quiz";
import { atCity, atPlace, parseStoredDestination, TRENDING_DESTINATIONS, ALL_ONBOARDING_DESTINATIONS } from "./onboarding-destinations";
import {
  getAppSignupUrl,
  getQuizSignupUrl,
  isOnboardingQuizPath,
  isRemoteAppPath,
} from "./onboarding-experiment";

const marbella = {
  id: "Marbella — Puerto Banús",
  city: "Marbella",
  area: "Puerto Banús",
  emoji: "🇪🇸",
  lat: 36.48,
  lng: -4.95,
  at: "à Puerto Banús",
};

describe("quiz questions", () => {
  it("asks about the apps people really fake on", () => {
    const apps = QUIZ_QUESTIONS.find((q) => q.id === "apps")!;
    assert.deepEqual(
      apps.options.map((option) => option.id),
      ["snap", "findmy", "insta", "life360", "gmaps", "other"]
    );
    assert.deepEqual(
      apps.options.map((option) => option.icon),
      ["snap", "findmy", "instagram", "life360", "gmaps", "other"]
    );
  });

  it("never leave one card alone on a row", () => {
    for (const question of QUIZ_QUESTIONS) {
      assert.ok([2, 3, 4, 6].includes(question.options.length), question.id);
    }
  });

  it("never asks about the computer", () => {
    assert.ok(!getAskedQuestions({ device: ["iphone"] }).some((q) => q.id === "computer"));
    assert.ok(!getAskedQuestions({ device: ["android"] }).some((q) => q.id === "computer"));
  });
});

describe("quiz sequence", () => {
  it("puts each fact right after its question", () => {
    const kinds = getQuizSequence({ device: ["android"] }).map((s) =>
      s.kind === "question" ? s.question.id : `fact:${s.fact.id}`
    );
    assert.deepEqual(kinds, [
      "apps", "audience", "frequency", "device",
      "movement", "tried", "fact:compare", "worry", "timing",
    ]);
  });

  it("uses the same sequence on iPhone", () => {
    const kinds = getQuizSequence({ device: ["iphone"] }).map((s) =>
      s.kind === "question" ? s.question.id : `fact:${s.fact.id}`
    );
    assert.deepEqual(kinds, [
      "apps", "audience", "frequency", "device",
      "movement", "tried", "fact:compare", "worry", "timing",
    ]);
  });

  it("has no install fact", () => {
    assert.deepEqual(QUIZ_FACTS.map((fact) => fact.id), ["compare"]);
  });

  it("tailors the comparison to what was tried, a VPN first, then Fake GPS", () => {
    const compare = QUIZ_FACTS.find((fact) => fact.id === "compare")!;
    const vpn = compare.title({ tried: ["vpn"] });
    const fake = compare.title({ tried: ["fakegps"] });
    const fallback = compare.title({ tried: ["nothing"] });
    assert.match(vpn, /VPN/);
    assert.match(fake, /Fake GPS/);
    assert.equal(fallback, "Anyloc change le GPS de tout ton tel");
    assert.equal(compare.body({ tried: ["fakegps", "vpn"] }), compare.body({ tried: ["vpn"] }));
    assert.equal(compare.title({ tried: ["other", "fakegps"] }), fake);
    assert.equal(compare.title({ tried: ["nothing", "other"] }), fallback);
    assert.equal(compare.title({}), fallback);
    assert.match(compare.body({}), /Toutes tes apps/);
  });

  it("lets the audience and what was tried be multi-select", () => {
    for (const id of ["apps", "audience", "tried"]) {
      assert.equal(QUIZ_QUESTIONS.find((q) => q.id === id)?.multi, true, id);
    }
  });
});

describe("getQuizRecommendation", () => {
  const ids = (grid: "v1" | "v2") => (grid === "v1" ? ["monthly", "6months", "annual"] : ["month_v2", "quarter_v2", "year_v2"]);

  it("follows the frequency, in either grid", () => {
    for (const grid of ["v1", "v2"] as const) {
      const [short, middle, long] = ids(grid);
      assert.equal(getQuizRecommendation({ frequency: ["once"] }, grid).planId, short);
      assert.equal(getQuizRecommendation({ frequency: ["sometimes"] }, grid).planId, middle);
      assert.equal(getQuizRecommendation({ frequency: ["often"] }, grid).planId, long);
      assert.equal(getQuizRecommendation({ frequency: ["always"] }, grid).planId, long);
    }
  });

  it("gives each frequency its reason", () => {
    assert.equal(getQuizRecommendation({ frequency: ["once"] }, "v1").reason, "Parfait pour un coup");
    assert.equal(getQuizRecommendation({ frequency: ["sometimes"] }, "v1").reason, "Le bon équilibre");
    assert.equal(getQuizRecommendation({ frequency: ["often"] }, "v1").reason, "La moins chère au mois");
    assert.equal(getQuizRecommendation({ frequency: ["always"] }, "v1").reason, "La moins chère au mois");
  });

  it("lets the frequency win over the device", () => {
    const once = getQuizRecommendation({ device: ["iphone"], frequency: ["once"] }, "v1");
    assert.deepEqual(once, { planId: "monthly", reason: "Parfait pour un coup" });
  });

  it("without a frequency, recommends the plan with the mobile app, by device", () => {
    assert.deepEqual(getQuizRecommendation({ device: ["iphone"] }, "v1"), { planId: "annual", reason: "App iPhone incluse" });
    assert.deepEqual(getQuizRecommendation({ device: ["iphone"] }, "v2"), { planId: "year_v2", reason: "App iPhone incluse" });
    assert.deepEqual(getQuizRecommendation({ device: ["android"] }, "v1"), { planId: "annual", reason: "Le meilleur prix au mois" });
    assert.deepEqual(getQuizRecommendation({}, "v2"), { planId: "year_v2", reason: "Le meilleur prix au mois" });
  });

  it("keeps the reason to one short line", () => {
    for (const answers of [{ device: ["iphone"] }, { frequency: ["often"] }, { frequency: ["once"] }, { frequency: ["sometimes"] }, {}] as QuizAnswers[]) {
      assert.ok(getQuizRecommendation(answers, "v1").reason.length <= 30);
    }
  });
});

describe("worry reassurance", () => {
  it("has one line for detect, ban, install and price", () => {
    assert.match(getWorryReassurance("detect")!, /position normale/);
    assert.match(getWorryReassurance("ban")!, /ne touche pas/);
    assert.match(getWorryReassurance("install")!, /chat/);
    assert.match(getWorryReassurance("price")!, /remboursé/);
  });

  it("has none for nothing, Autre or a missing worry", () => {
    for (const worry of ["none", "other", "unknown", "", undefined, null]) assert.equal(getWorryReassurance(worry), null);
  });
});

describe("visible line (ready screen)", () => {
  it("names the first audience picked", () => {
    assert.equal(getQuizVisibleLine({ apps: ["snap"], audience: ["friends", "ex"] }), "Visible par tes potes sur Snap dès que tu l'actives.");
    assert.equal(getQuizVisibleLine({ apps: ["snap", "insta"], audience: ["ex"] }), "Visible par ton ex sur Snap et Instagram dès que tu l'actives.");
    assert.match(getQuizVisibleLine({ audience: ["family"] }), /par ta famille sur tes apps/);
    assert.match(getQuizVisibleLine({ audience: ["matches"] }), /par tes matchs/);
    assert.match(getQuizVisibleLine({ audience: ["followers"] }), /par tes abonnés/);
  });

  it("keeps today's wording for Autre or no audience", () => {
    assert.equal(getQuizVisibleLine({ apps: ["snap"], audience: ["other"] }), "Visible sur Snap dès que tu l'actives.");
    assert.equal(getQuizVisibleLine({ apps: ["snap"] }), "Visible sur Snap dès que tu l'actives.");
  });
});

describe("quiz copy", () => {
  it("names the picked apps", () => {
    assert.equal(listQuizApps({ apps: ["snap", "insta", "gmaps"] }), "Snap, Instagram et Google Maps");
    assert.equal(listQuizApps({ apps: ["findmy", "life360"] }), "Localiser et Life360");
    assert.equal(listQuizApps({ apps: ["other"] }), "tes apps");
    assert.equal(getMainQuizApp({ apps: ["gmaps"] }), "Google Maps");
    assert.equal(getMainQuizApp({ apps: ["life360"] }), "Life360");
    assert.equal(getMainQuizApp({ apps: ["other", "insta"] }), "Instagram");
    assert.equal(getMainQuizApp({ apps: ["other"] }), null);
  });

  it("names the free-text app typed for Autre, only while Autre is picked", () => {
    assert.equal(listQuizApps({ apps: ["other"] }, "  Tinder "), "Tinder");
    assert.equal(listQuizApps({ apps: ["snap", "other"] }, "Tinder"), "Snap et Tinder");
    assert.equal(listQuizApps({ apps: ["snap", "insta", "other"] }, "Tinder"), "Snap, Instagram et Tinder");
    assert.equal(listQuizApps({ apps: ["snap"] }, "Tinder"), "Snap");
    assert.equal(listQuizApps({ apps: ["other"] }, "   "), "tes apps");
    assert.equal(getMainQuizApp({ apps: ["other"] }, "Tinder"), "Tinder");
    assert.equal(getMainQuizApp({ apps: ["insta", "other"] }, "Tinder"), "Instagram");
    assert.equal(getMainQuizApp({ apps: ["snap"] }, "Tinder"), "Snap");
  });

  it("gives short chips for the picked apps", () => {
    assert.deepEqual(getQuizAppChips({ apps: ["snap", "insta", "gmaps", "findmy"] }), ["Snap", "Insta", "Maps", "Localiser"]);
    assert.deepEqual(getQuizAppChips({ apps: ["snap", "other"] }, "Tinder"), ["Snap", "Tinder"]);
    assert.deepEqual(getQuizAppChips({ apps: ["other"] }), []);
    assert.deepEqual(getQuizAppChips({}), []);
  });

  it("cleans and caps the free-text app", () => {
    assert.equal(cleanOtherApp("  Be   Real  "), "Be Real");
    assert.equal(cleanOtherApp(undefined), "");
    assert.equal(cleanOtherApp("x".repeat(60)).length, OTHER_APP_MAX_LENGTH);
  });

  it("builds the checklist from the answers", () => {
    const steps = getQuizFinalSteps(
      { apps: ["snap"], device: ["iphone"], movement: ["walk"] },
      marbella
    );
    assert.deepEqual(steps, [
      "On place ta position à Puerto Banús",
      "On la connecte à Snap",
      "On trace tes balades à Marbella",
      "On prépare ton guide pour iPhone",
      "Dernière vérification",
    ]);
  });
});

describe("place articles", () => {
  it("puts the article before a curated spot", () => {
    const eiffel = ALL_ONBOARDING_DESTINATIONS.find((d) => d.id === "Paris — Tour Eiffel")!;
    const strip = ALL_ONBOARDING_DESTINATIONS.find((d) => d.id === "Las Vegas — Strip")!;
    assert.equal(atPlace(eiffel), "à la Tour Eiffel");
    assert.equal(atPlace(strip), "sur le Strip");
    assert.match(getQuizFinalSteps({}, eiffel)[0], /^On place ta position à la Tour Eiffel$/);
  });

  it("gives every curated spot a phrase", () => {
    for (const destination of ALL_ONBOARDING_DESTINATIONS) {
      assert.ok(destination.at, destination.id);
    }
    assert.equal(TRENDING_DESTINATIONS.length, 12);
  });

  it("falls back to the city when the spot has no phrase", () => {
    assert.equal(atPlace({ city: "Lisbonne" }), "à Lisbonne");
    assert.equal(
      getQuizFinalSteps({}, { id: "x", city: "Le Caire", area: "", emoji: "📍", lat: 1, lng: 1 })[0],
      "On place ta position au Caire"
    );
  });

  it("contracts the article of a city", () => {
    assert.equal(atCity("Marbella"), "à Marbella");
    assert.equal(atCity("Le Caire"), "au Caire");
    assert.equal(atCity("Les Sables-d'Olonne"), "aux Sables-d'Olonne");
    assert.equal(atCity("La Havane"), "à la Havane");
    assert.equal(atCity("L'Alpe d'Huez"), "à l'Alpe d'Huez");
  });

  it("uses the city article in the question title", () => {
    assert.match(QUIZ_QUESTIONS[0].title("Le Caire"), /apparaître au Caire/);
  });
});

describe("French typography", () => {
  it("never leaves a regular space before ? ! or :", () => {
    const bad = / [?!:]/;
    const strings: string[] = [];
    const everyAnswer: QuizAnswers = {
      apps: ["snap"], device: ["iphone"], movement: ["walk"],
      timing: ["today"], frequency: ["often"], tried: ["vpn"],
    };
    for (const question of QUIZ_QUESTIONS) {
      strings.push(question.title("Paris"), question.title("Le Caire"));
      for (const option of question.options) strings.push(option.label, option.note ?? "");
    }
    for (const fact of QUIZ_FACTS) {
      for (const tried of [["vpn"], ["fakegps"], ["nothing"], []]) {
        strings.push(fact.title({ tried }), fact.body({ tried }));
      }
    }
    for (const timing of ["today", "week", "later"]) strings.push(getQuizTimingLine({ timing: [timing] }) ?? "");
    strings.push(...getQuizFinalSteps(everyAnswer, marbella));
    for (const worry of ["detect", "ban", "install", "price"]) strings.push(getWorryReassurance(worry) ?? "");
    strings.push(getQuizVisibleLine({ ...everyAnswer, audience: ["friends"] }));
    for (const answers of [everyAnswer, { frequency: ["once"] }, { frequency: ["sometimes"] }, { device: ["android"] }]) {
      strings.push(getQuizRecommendation(answers, "v1").reason, getQuizRecommendation(answers, "v2").reason);
    }
    for (const text of strings) assert.ok(!bad.test(text), text);
    assert.ok(strings.some((text) => text.includes("\u00A0?")));
  });
});

describe("timing line", () => {
  it("adapts to when the position is needed", () => {
    assert.match(getQuizTimingLine({ timing: ["today"] })!, /aujourd'hui/);
    assert.match(getQuizTimingLine({ timing: ["today"] })!, /5 minutes/);
    assert.notEqual(getQuizTimingLine({ timing: ["week"] }), getQuizTimingLine({ timing: ["later"] }));
    assert.equal(getQuizTimingLine({}), null);
  });
});

describe("stored destination", () => {
  it("only resumes a well-formed stored destination", () => {
    assert.deepEqual(parseStoredDestination(JSON.stringify(marbella)), marbella);
    assert.equal(parseStoredDestination(null), null);
    assert.equal(parseStoredDestination("{oops"), null);
    assert.equal(parseStoredDestination(JSON.stringify({ city: "Paris" })), null);
  });
});

describe("onboarding flow", () => {
  it("has no A/B draw or exposure left: an old control cookie changes nothing", () => {
    for (const file of [
      "../proxy.ts",
      "../app/onboarding/page.tsx",
      "../components/onboarding/onboarding-two-step-view.tsx",
      "./onboarding-experiment.ts",
    ]) {
      const source = readFileSync(new URL(file, import.meta.url), "utf8");
      for (const forbidden of [
        "ONBOARDING_VARIANT_COOKIE",
        "NEXT_PUBLIC_ONBOARDING_EXPERIMENT",
        "onboarding_experiment_exposed",
      ]) {
        assert.equal(source.includes(forbidden), false, `${file} mentions ${forbidden}`);
      }
    }
  });

  it("sends every visitor from /onboarding to signup, then to the quiz", () => {
    const view = readFileSync(
      new URL("../components/onboarding/onboarding-two-step-view.tsx", import.meta.url),
      "utf8"
    );
    assert.match(view, /router\.push\(getQuizSignupUrl\(selectedPlanId\)\)/);
    assert.equal(view.includes("/checkout"), false);
  });

  it("sends the app half to signup, then to the web remote", () => {
    assert.equal(getAppSignupUrl("annual"), "/signup?plan=annual&next=%2Fapp");
    assert.ok(isRemoteAppPath("/app"));
    assert.ok(!isRemoteAppPath("/application"));
  });

  it("still sends the quiz to signup first", () => {
    assert.equal(getQuizSignupUrl("annual"), "/signup?plan=annual&next=%2Fonboarding%2Fquiz%3Fplan%3Dannual");
    assert.ok(isOnboardingQuizPath("/onboarding/quiz?plan=annual"));
    assert.ok(!isOnboardingQuizPath("/onboarding"));
  });
});

describe("getFinalizingTimeline", () => {
  it("finishes in under 3 seconds whatever the number of lines", () => {
    for (const count of [3, 4, 5, 6]) {
      const { stepMs, holdMs } = getFinalizingTimeline(count, 40);
      assert.ok(stepMs * count + holdMs < 3000, `${count} lines`);
      assert.ok(FINALIZING_TOTAL_MS < 3000);
    }
  });

  it("climbs by uneven steps from the questions' percent to 100", () => {
    const { percents } = getFinalizingTimeline(5, 40);
    assert.equal(percents.length, 6);
    assert.equal(percents[0], 40);
    assert.equal(percents.at(-1), 100);
    const jumps = percents.slice(1).map((value, index) => value - percents[index]);
    assert.ok(jumps.every((jump) => jump > 0));
    // A big first jump, smaller ones near the end: it feels fast, then precise.
    assert.ok(jumps[0] > jumps.at(-1)!);
  });
});
