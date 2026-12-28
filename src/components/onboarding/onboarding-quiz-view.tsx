"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  Camera,
  Check,
  Clock,
  Euro,
  Eye,
  Footprints,
  Globe,
  Heart,
  HeartCrack,
  House,
  Infinity as InfinityIcon,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Navigation,
  Plane,
  Play,
  Repeat,
  ShieldCheck,
  Smartphone,
  Users,
  Zap,
  type LucideIcon,
} from "lucide-react";
import {
  AndroidLogo,
  AppleLogo,
  FindMyLogo,
  GoogleMapsLogo,
  InstagramLogo,
  Life360Logo,
  SnapLogo,
} from "@/components/onboarding/brand-logos";
import { OnboardingAhaMoment } from "@/components/onboarding/onboarding-aha-moment";
import { StepDestination } from "@/components/onboarding/onboarding-two-step-view";
import { QuizPlansSheet } from "@/components/onboarding/quiz-plans-sheet";
import { Logo } from "@/components/ui/logo";
import { track } from "@/lib/analytics/track";
import { getGridEntryPlanId, getGridPlans, getPlanGrid } from "@/lib/constants";
import { isOfferExperimentEnabled, type OfferVariant } from "@/lib/offer-experiment";
import {
  atCity,
  ONBOARDING_DESTINATION_KEY,
  parseStoredDestination,
  TRENDING_DESTINATIONS,
  type OnboardingDestination,
} from "@/lib/onboarding-destinations";
import {
  cleanOtherApp,
  getFinalizingTimeline,
  getMainQuizApp,
  getQuizAppChips,
  getQuizFinalSteps,
  getQuizRecommendation,
  getQuizSequence,
  getQuizTimingLine,
  getQuizVisibleLine,
  OTHER_APP_MAX_LENGTH,
  storeQuizResult,
  type QuizAnswers,
  type QuizFact,
  type QuizIcon,
  type QuizOption,
  type QuizQuestion,
} from "@/lib/onboarding-quiz";
import { registerPostHogProperties } from "@/lib/posthog/browser";
import {
  getPricingGrid,
  isPricingExperimentEnabled,
  readPricingVariantCookie,
} from "@/lib/pricing-experiment";
import { cn } from "@/lib/utils";
import type { VisitorLocation } from "@/lib/visitor-location";
import type { PaywallBlackFriday } from "@/lib/black-friday";

/** Neutral tile, same size as the brand tiles, for "Autre". */
function GlyphTile({ children }: { children: ReactNode }) {
  return (
    <span className="flex h-11 w-11 items-center justify-center rounded-[28%] bg-zinc-100 text-zinc-600">
      {children}
    </span>
  );
}

const ICONS: Record<QuizIcon, ReactNode> = {
  snap: <SnapLogo />,
  instagram: <InstagramLogo />,
  life360: <Life360Logo />,
  gmaps: <GoogleMapsLogo />,
  findmy: <FindMyLogo />,
  apple: <AppleLogo />,
  android: <AndroidLogo />,
  other: (
    <GlyphTile>
      <MoreHorizontal className="h-5 w-5" />
    </GlyphTile>
  ),
};

// The answer card's icon: the app or phone logo the visitor just tapped, at
// card size, so the card visibly answers that tap.
const NOTE_LOGOS: Partial<Record<QuizIcon, ReactNode>> = {
  snap: <SnapLogo size={36} />,
  instagram: <InstagramLogo size={36} />,
  life360: <Life360Logo size={36} />,
  gmaps: <GoogleMapsLogo size={36} />,
  findmy: <FindMyLogo size={36} />,
  apple: <AppleLogo size={36} />,
  android: <AndroidLogo size={36} />,
};

// Answers without a logo get a plain glyph that says what the answer means.
const NOTE_GLYPHS: Record<string, LucideIcon> = {
  "apps:other": Smartphone,
  "audience:friends": Users,
  "audience:ex": HeartCrack,
  "audience:family": House,
  "audience:matches": Heart,
  "audience:followers": Camera,
  "audience:other": MapPin,
  "frequency:once": MapPin,
  "frequency:sometimes": Repeat,
  "frequency:often": InfinityIcon,
  "frequency:always": Clock,
  "device:other": Smartphone,
  "movement:fixed": MapPin,
  "movement:walk": Footprints,
  "movement:travel": Plane,
  "tried:vpn": Globe,
  "tried:fakegps": Smartphone,
  "tried:nothing": BookOpen,
  "tried:other": Navigation,
  "worry:detect": Eye,
  "worry:ban": ShieldCheck,
  "worry:install": BookOpen,
  "worry:price": Euro,
  "worry:none": Play,
  "worry:other": MessageCircle,
  "timing:today": Zap,
  "timing:week": CalendarDays,
  "timing:later": Clock,
};

function NoteIcon({ questionId, option }: { questionId: string; option: QuizOption }) {
  const logo = option.icon ? NOTE_LOGOS[option.icon] : undefined;
  if (logo) return <span className="shrink-0">{logo}</span>;
  const Glyph = NOTE_GLYPHS[`${questionId}:${option.id}`] ?? MapPin;
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[28%] bg-pink-50 text-pink-600">
      <Glyph className="h-[18px] w-[18px]" aria-hidden />
    </span>
  );
}

// « Continuer avec … »: the plan sheet slides away and the screen fades out
// this long before navigating to /checkout (payment popup), which then eases in on its
// own (see .paywall-rise): one continuous move.
const LEAVE_FADE_MS = 250;

type Screen =
  /** Before the stored destination is read: renders nothing, never tracked. */
  | { name: "loading" }
  | { name: "destination" }
  | { name: "intro" }
  | { name: "step"; index: number }
  | { name: "finalizing" }
  | { name: "ready" };

/** Creeps on its own (so it never looks stuck), and each answer lets it go further. */
function usePrepPercent(active: boolean, answered: number, total: number) {
  const [percent, setPercent] = useState(3);
  const ceiling = Math.round(22 + (answered / total) * 48);

  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => {
      setPercent((current) => (current < ceiling ? current + 1 : current));
    }, 700);
    return () => window.clearInterval(timer);
  }, [active, ceiling]);

  return percent;
}

function PrepPill({ percent }: { percent: number }) {
  return (
    <div className="mx-auto flex w-fit items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 shadow-sm">
      <Loader2 className="h-3.5 w-3.5 animate-spin text-pink-500" />
      Préparation de ta loc · <span className="tabular-nums">{percent} %</span>
    </div>
  );
}

function PrimaryButton({
  children,
  onClick,
  disabled,
  className,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "h-14 w-full rounded-2xl bg-gradient-to-r from-pink-500 to-violet-500 text-base font-semibold text-white shadow-lg shadow-pink-500/25 transition-opacity disabled:opacity-40",
        className
      )}
    >
      {children}
    </button>
  );
}

/** Dark mini-map with a glowing dot and radar rings, flying to the city. */
function PrepVisual({ city }: { city: string }) {
  return (
    <div className="relative mx-auto mb-8 h-44 w-full max-w-xs overflow-hidden rounded-[28px] bg-[#0B0B10] shadow-xl shadow-violet-500/20">
      <svg className="absolute inset-0 h-full w-full opacity-30" aria-hidden>
        <defs>
          <pattern id="prep-grid" width="28" height="28" patternUnits="userSpaceOnUse">
            <path d="M28 0H0V28" fill="none" stroke="#3f3f46" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#prep-grid)" />
        <path d="M-10 120 C 60 80, 120 150, 200 90 S 320 60, 360 110" fill="none" stroke="#52525b" strokeWidth="6" />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        {[0, 1, 2].map((ring) => (
          <motion.span
            key={ring}
            className="absolute h-10 w-10 rounded-full border-2 border-pink-400"
            initial={{ scale: 0.6, opacity: 0.8 }}
            animate={{ scale: 3.2, opacity: 0 }}
            transition={{ duration: 2.4, repeat: Infinity, delay: ring * 0.8, ease: "easeOut" }}
          />
        ))}
        <span className="relative h-5 w-5 rounded-full bg-gradient-to-br from-pink-400 to-violet-500 ring-4 ring-white/90" />
      </div>
      <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white backdrop-blur">
        {city}
      </span>
    </div>
  );
}

function IntroScreen({ city, onStart }: { city: string; onStart: () => void }) {
  return (
    <div className="mx-auto w-full max-w-md text-center">
      <PrepVisual city={city} />
      <p className="text-xs font-bold uppercase tracking-widest text-pink-600">Préparation en cours</p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
        On prépare ta loc <span className="gradient-text">{atCity(city)}</span>
      </h1>
      <p className="mt-3 text-zinc-500">Pendant ce temps, réponds à quelques questions pour qu&apos;elle soit parfaite.</p>
      <div className="mt-8">
        <PrimaryButton onClick={onStart}>C&apos;est parti</PrimaryButton>
      </div>
    </div>
  );
}

function gridFor(count: number) {
  if (count === 6) return "grid-cols-2 sm:grid-cols-3";
  if (count === 3) return "grid-cols-3";
  return "grid-cols-2";
}

function QuestionScreen({
  question,
  city,
  selected,
  lastPicked,
  otherApp,
  onOtherAppChange,
  onToggle,
  onContinue,
}: {
  question: QuizQuestion;
  city: string;
  selected: string[];
  /** The option the visitor selected last (multi-select questions). */
  lastPicked: string | null;
  /** The app typed for "Autre" (apps question only). */
  otherApp: string;
  onOtherAppChange: (value: string) => void;
  onToggle: (optionId: string) => void;
  onContinue: () => void;
}) {
  const askOtherApp = question.id === "apps" && selected.includes("other");
  const reducedMotion = useReducedMotion();
  // Single choice: the picked option. Multi-select: the last one picked that is still selected.
  const noteOption = question.options.find(
    (option) => option.id === (selected.includes(lastPicked ?? "") ? lastPicked : selected.at(-1))
  );
  const note = noteOption?.note;
  const withIcons = question.options.some((option) => option.icon);

  return (
    <div className="mx-auto w-full max-w-lg">
      <p className="text-center text-xs font-bold uppercase tracking-widest text-pink-600">{question.kicker}</p>
      <h1 className="mt-2 text-center text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
        {question.title(city)}
      </h1>
      {question.multi && <p className="mt-2 text-center text-sm text-zinc-500">Plusieurs choix possibles</p>}
      <div className={cn("mt-8 grid gap-3", gridFor(question.options.length))}>
        {question.options.map((option) => {
          const active = selected.includes(option.id);
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={active}
              onClick={() => onToggle(option.id)}
              className={cn(
                "relative flex flex-col items-center justify-center gap-2.5 rounded-2xl border bg-white px-3 text-center text-sm font-semibold text-zinc-900 shadow-sm transition-all",
                withIcons ? "py-5" : "min-h-[76px] py-4",
                // Selected: pink border, ring and tint, no corner check mark.
                active ? "border-pink-400 bg-pink-50/60 ring-2 ring-pink-200" : "border-zinc-200 hover:border-pink-200"
              )}
            >
              {option.icon ? ICONS[option.icon] : null}
              <span>{option.label}</span>
              {option.soon && (
                <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold uppercase text-violet-600">
                  Bientôt
                </span>
              )}
            </button>
          );
        })}
      </div>
      {/* Height reserved for two lines, so the page never jumps as the note comes and goes. */}
      <div className="mt-4 min-h-[4.25rem]">
        <AnimatePresence initial={false}>
          {note && (
          <motion.div
            key="answer-note"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="flex min-h-[4.25rem] items-center gap-3 rounded-2xl border border-zinc-100 bg-white px-4 py-3 text-left shadow-sm"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={noteOption?.id}
                initial={{ opacity: 0, y: reducedMotion ? 0 : 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="flex items-center gap-3"
              >
                {noteOption ? <NoteIcon questionId={question.id} option={noteOption} /> : null}
                <p aria-live="polite" className="text-sm font-medium leading-snug text-zinc-800">
                  {note}
                </p>
              </motion.div>
            </AnimatePresence>
          </motion.div>
          )}
        </AnimatePresence>
      </div>
      <AnimatePresence initial={false}>
        {askOtherApp && (
          <motion.div
            key="other-app"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="mt-4"
          >
            <input
              type="text"
              value={otherApp}
              maxLength={OTHER_APP_MAX_LENGTH}
              onChange={(event) => onOtherAppChange(event.target.value)}
              onFocus={(event) => {
                // Lets the mobile keyboard open first, then keeps the field in view.
                const input = event.currentTarget;
                window.setTimeout(() => input.scrollIntoView({ block: "center", behavior: "smooth" }), 300);
              }}
              placeholder="Quelle app ?"
              aria-label="Quelle app ?"
              autoComplete="off"
              enterKeyHint="done"
              className="h-12 w-full rounded-2xl border border-zinc-200 bg-white px-4 text-base text-zinc-900 shadow-sm outline-none transition placeholder:text-zinc-400 focus:border-pink-400 focus:ring-2 focus:ring-pink-200"
            />
          </motion.div>
        )}
      </AnimatePresence>
      <div className="mt-6">
        <PrimaryButton onClick={onContinue} disabled={selected.length === 0}>
          Continuer
        </PrimaryButton>
      </div>
    </div>
  );
}

function FactScreen({
  fact,
  answers,
  onContinue,
}: {
  fact: QuizFact;
  answers: QuizAnswers;
  onContinue: () => void;
}) {
  return (
    <div className="mx-auto w-full max-w-md text-center">
      <p className="text-xs font-bold uppercase tracking-widest text-pink-600">Bon à savoir</p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">{fact.title(answers)}</h1>
      <p className="mt-4 rounded-2xl border border-pink-100 bg-pink-50 px-4 py-3 text-zinc-700">
        {fact.body(answers)}
      </p>
      <div className="mt-8">
        <PrimaryButton onClick={onContinue}>Continuer</PrimaryButton>
      </div>
    </div>
  );
}

function FinalizingScreen({
  steps,
  startPercent,
  onDone,
}: {
  steps: string[];
  startPercent: number;
  onDone: () => void;
}) {
  const [doneCount, setDoneCount] = useState(0);
  // Under 3 s in all, whatever the number of lines (see getFinalizingTimeline).
  const { stepMs, holdMs, percents } = getFinalizingTimeline(steps.length, startPercent);

  useEffect(() => {
    if (doneCount >= steps.length) {
      const timer = window.setTimeout(onDone, holdMs);
      return () => window.clearTimeout(timer);
    }
    const timer = window.setTimeout(() => setDoneCount((count) => count + 1), stepMs);
    return () => window.clearTimeout(timer);
    // Only the step count drives the timers, not a new callback identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doneCount]);

  // Picks up where the questions left the pill, and climbs by steps to 100 %.
  const percent = percents[Math.min(doneCount, percents.length - 1)];

  return (
    <div className="mx-auto w-full max-w-md text-center">
      <div className="relative mx-auto mb-6 h-32 w-32">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
          <circle cx="50" cy="50" r="44" fill="none" stroke="#f4f4f5" strokeWidth="8" />
          <motion.circle
            cx="50"
            cy="50"
            r="44"
            fill="none"
            stroke="url(#prep-gradient)"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={276}
            initial={{ strokeDashoffset: 276 - (276 * startPercent) / 100 }}
            animate={{ strokeDashoffset: 276 - (276 * percent) / 100 }}
            transition={{ duration: (stepMs * 0.8) / 1000, ease: "easeOut" }}
          />
          <defs>
            <linearGradient id="prep-gradient">
              <stop offset="0%" stopColor="#ec4899" />
              <stop offset="100%" stopColor="#8b5cf6" />
            </linearGradient>
          </defs>
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-2xl font-bold tabular-nums text-zinc-900">
          {percent} %
        </span>
      </div>
      <p className="text-xs font-bold uppercase tracking-widest text-pink-600">Presque fini</p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-zinc-900">On finalise ta loc</h1>
      <ul className="mt-6 space-y-2 text-left">
        {steps.map((step, index) => {
          const state = index < doneCount ? "done" : index === doneCount ? "active" : "todo";
          return (
            <li
              key={step}
              className={cn(
                "flex items-center gap-3 rounded-2xl border px-4 py-3 text-sm transition-colors",
                state === "todo" ? "border-zinc-100 text-zinc-400" : "border-zinc-200 bg-white text-zinc-900"
              )}
            >
              {state === "done" ? (
                <Check className="h-4 w-4 text-pink-600" />
              ) : state === "active" ? (
                <Loader2 className="h-4 w-4 animate-spin text-pink-500" />
              ) : (
                <span className="h-4 w-4 rounded-full border border-zinc-300" />
              )}
              {step}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ReadyScreen({
  destination,
  visitorLocation,
  answers,
  otherApp,
  leaving,
  onUnlock,
}: {
  destination: OnboardingDestination;
  visitorLocation: VisitorLocation | null;
  answers: QuizAnswers;
  otherApp: string;
  leaving: boolean;
  onUnlock: () => void;
}) {
  const [teleported, setTeleported] = useState(false);
  const timingLine = getQuizTimingLine(answers);

  return (
    <div className="mx-auto w-full max-w-xl">
      <p className="text-center text-xs font-bold uppercase tracking-widest text-pink-600">C&apos;est prêt</p>
      <h1 className="mt-2 text-center text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
        Ta loc <span className="gradient-text">{atCity(destination.city)}</span> est prête.
      </h1>
      <p className="mt-2 text-center text-sm text-zinc-500">
        {getQuizVisibleLine(answers, otherApp)}
      </p>
      {timingLine && <p className="mt-1 text-center text-sm font-medium text-zinc-700">{timingLine}</p>}
      <div className="relative mt-6">
        {/* Once it has landed, the whole phone blurs behind the unlock button. */}
        <motion.div
          animate={teleported ? { filter: "blur(6px)", opacity: 0.9 } : { filter: "blur(0px)", opacity: 1 }}
          transition={{ duration: 0.8, delay: teleported ? 0.8 : 0 }}
          className={cn(teleported && "pointer-events-none")}
        >
          <OnboardingAhaMoment
            destination={destination}
            origin={visitorLocation}
            onDestinationChange={() => {}}
            onTeleportStart={() =>
              track("onboarding_teleport_clicked", { destination_city: destination.city, onboarding_variant: "quiz" })
            }
            onDone={() => setTeleported(true)}
            apps={getQuizAppChips(answers, otherApp)}
          />
        </motion.div>
        <AnimatePresence>
          {teleported && (
            <motion.div
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 1.2, type: "spring", stiffness: 260, damping: 20 }}
              className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 px-6 text-center"
            >
              <p className="rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-zinc-700 shadow-sm">
                Ta position t&apos;attend {atCity(destination.city)}
              </p>
              <PrimaryButton onClick={onUnlock} disabled={leaving} className="max-w-[280px]">
                <span className="inline-flex items-center gap-2">
                  {leaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                  Débloquer ma loc
                </span>
              </PrimaryButton>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

/**
 * The quiz onboarding (see lib/onboarding-experiment), after signup:
 * destination, questions while the position "gets ready", a checklist built
 * from the answers, the teleport, then the checkout with the recommended plan.
 */
export function OnboardingQuizView({
  visitorLocation,
  checkoutPreview = false,
  offerVariant = "plans",
  blackFriday = null,
}: {
  visitorLocation: VisitorLocation | null;
  /** Black Friday prices for the plan sheet, computed on the server; null when off. */
  blackFriday?: PaywallBlackFriday | null;
  /** Local preview without an account: the checkout opens in its dev preview mode. */
  checkoutPreview?: boolean;
  /** Three plans, or only the recommended one first (see lib/offer-experiment). */
  offerVariant?: OfferVariant;
}) {
  const router = useRouter();
  const [screen, setScreen] = useState<Screen>({ name: "loading" });
  const [destination, setDestination] = useState<OnboardingDestination>(TRENDING_DESTINATIONS[1]);
  const [query, setQuery] = useState("");
  const [answers, setAnswers] = useState<QuizAnswers>({});
  const [otherApp, setOtherApp] = useState("");
  // Last option selected per multi-select question, for the note under the cards.
  const [lastPicked, setLastPicked] = useState<Record<string, string>>({});
  const [leaving, setLeaving] = useState(false);
  // Step 1 of the purchase: the plan picker over the ready screen.
  const [plansSheet, setPlansSheet] = useState<{
    open: boolean;
    planId: string;
    recommendedPlanId: string;
    reason: string;
    mainApp: string | null;
    worry?: string;
  } | null>(null);

  const otherAppName = cleanOtherApp(otherApp);
  const sequence = useMemo(() => getQuizSequence(answers), [answers]);
  const currentStep = screen.name === "step" ? sequence[screen.index] : undefined;
  const answeredCount =
    screen.name === "step" ? screen.index : screen.name === "loading" || screen.name === "destination" || screen.name === "intro"
      ? 0 : sequence.length;
  const showPrep = screen.name === "intro" || screen.name === "step";
  const prepPercent = usePrepPercent(showPrep, answeredCount, sequence.length);
  const stepName = currentStep
    ? currentStep.kind === "question"
      ? currentStep.question.id
      : `fact:${currentStep.fact.id}`
    : screen.name;

  // Resume the destination picked before signup. Read after mount, so the
  // server-rendered markup and the first client render still match; the
  // neutral "loading" screen then becomes intro or destination in one step.
  useEffect(() => {
    let stored: OnboardingDestination | null = null;
    try {
      stored = parseStoredDestination(window.sessionStorage.getItem(ONBOARDING_DESTINATION_KEY));
    } catch {}
    if (stored) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-off read of sessionStorage after mount
      setDestination(stored);
    }
    setScreen((current) =>
      current.name === "loading" ? { name: stored ? "intro" : "destination" } : current
    );
  }, []);

  useEffect(() => {
    if (stepName === "loading") return;
    window.scrollTo({ top: 0 });
    track("onboarding_quiz_step_viewed", { step_name: stepName });
  }, [stepName]);

  function selectDestination(next: OnboardingDestination) {
    setDestination(next);
    setQuery("");
    try {
      window.sessionStorage.setItem(ONBOARDING_DESTINATION_KEY, JSON.stringify(next));
    } catch {}
    track("onboarding_quiz_destination_selected", { destination_city: next.city });
    setScreen({ name: "intro" });
  }

  function toggle(question: QuizQuestion, optionId: string) {
    setAnswers((current) => {
      const previous = current[question.id] ?? [];
      const value = question.multi
        ? previous.includes(optionId)
          ? previous.filter((id) => id !== optionId)
          : [...previous, optionId]
        : [optionId];
      return { ...current, [question.id]: value };
    });
    if (question.multi && !(answers[question.id] ?? []).includes(optionId)) {
      setLastPicked((current) => ({ ...current, [question.id]: optionId }));
    }
    // Deselecting "Autre" in the apps question hides the field and forgets what was typed.
    if (question.id === "apps" && optionId === "other" && (answers.apps ?? []).includes("other")) {
      setOtherApp("");
    }
  }

  function nextStep(index: number) {
    const step = sequence[index];
    if (step?.kind === "question") {
      track("onboarding_quiz_answered", {
        question: step.question.id,
        answer: (answers[step.question.id] ?? []).join(","),
        ...(step.question.id === "apps" ? { other_app: otherAppName || undefined } : {}),
      });
    }
    const next = index + 1;
    setScreen(next < sequence.length ? { name: "step", index: next } : { name: "finalizing" });
  }

  function back() {
    if (screen.name === "step") {
      setScreen(screen.index === 0 ? { name: "intro" } : { name: "step", index: screen.index - 1 });
    } else if (screen.name === "intro") {
      setScreen({ name: "destination" });
    }
  }

  function checkoutUrl(planId: string, pay = false) {
    return `/checkout?plan=${planId}&parcours=quiz${checkoutPreview ? "&preview=1" : ""}${pay ? "&payer=1" : ""}`;
  }

  /** « Débloquer ma loc »: opens the plan picker over the ready screen (step 1). */
  function unlock() {
    if (leaving) return;
    // The plan of the visitor's own price grid (see lib/pricing-experiment).
    const pricingVariant = readPricingVariantCookie();
    const grid = getPricingGrid(pricingVariant);
    // The sheet is where quiz visitors first see the prices: most leave here,
    // before /checkout, and must count in the price test too.
    if (isPricingExperimentEnabled() && !plansSheet) {
      registerPostHogProperties({ pricing_variant: pricingVariant });
      track("pricing_experiment_exposed", { pricing_variant: pricingVariant, source: "quiz_sheet" });
    }
    // Same for the test of this very screen.
    if (isOfferExperimentEnabled() && !plansSheet) {
      registerPostHogProperties({ offer_variant: offerVariant });
      track("offer_experiment_exposed", { offer_variant: offerVariant });
    }
    const recommendation = getQuizRecommendation(answers, grid);
    const mainApp = getMainQuizApp(answers, otherApp);
    storeQuizResult({
      recommendedPlanId: recommendation.planId,
      reason: recommendation.reason,
      mainApp,
      worry: answers.worry?.[0],
    });
    try {
      window.sessionStorage.setItem(ONBOARDING_DESTINATION_KEY, JSON.stringify(destination));
    } catch {}
    // Reopening the sheet keeps the plan picked before closing it.
    const planId = plansSheet?.planId ?? recommendation.planId;
    if (!plansSheet) {
      track("onboarding_quiz_completed", {
        destination_city: destination.city,
        recommended_plan: recommendation.planId,
        apps: (answers.apps ?? []).join(","),
        other_app: (answers.apps ?? []).includes("other") ? otherAppName || undefined : undefined,
        device: answers.device?.[0],
        movement: answers.movement?.[0],
        worry: answers.worry?.[0],
        audience: (answers.audience ?? []).join(","),
        tried: (answers.tried ?? []).join(","),
      });
    }
    track("quiz_plans_viewed", { plan: planId, recommended_plan: recommendation.planId });
    setPlansSheet({
      open: true,
      planId,
      recommendedPlanId: recommendation.planId,
      reason: recommendation.reason,
      mainApp,
      worry: answers.worry?.[0],
    });
    router.prefetch(checkoutUrl(planId, true));
  }

  function selectSheetPlan(planId: string) {
    if (!plansSheet) return;
    track("checkout_plan_selected", { plan: planId, previous_plan: plansSheet.planId });
    if (planId !== plansSheet.planId) setPlansSheet({ ...plansSheet, planId });
  }

  /** « Continuer avec … »: the sheet slides away while the screen fades, then /checkout opens the payment popup. */
  function continueToOrder() {
    if (!plansSheet || leaving) return;
    const planId = plansSheet.planId;
    track("quiz_plans_continue", { plan: planId });
    setLeaving(true);
    setPlansSheet({ ...plansSheet, open: false });
    window.setTimeout(() => router.push(checkoutUrl(planId, true)), LEAVE_FADE_MS);
  }

  const sheetPlans = plansSheet ? getGridPlans(getPlanGrid(plansSheet.recommendedPlanId)) : [];
  const sheetSelectedPlan = plansSheet
    ? sheetPlans.find((plan) => plan.id === plansSheet.planId) ?? sheetPlans[0]
    : undefined;
  const sheetReferencePlan = plansSheet
    ? sheetPlans.find((plan) => plan.id === getGridEntryPlanId(plansSheet.recommendedPlanId)) ??
      sheetPlans[0]
    : undefined;

  const canGoBack = screen.name === "intro" || screen.name === "step";
  const stepKey = screen.name === "step" ? `step-${screen.index}` : screen.name;
  // Arriving from the signup card (which faded out): the first screen eases in
  // with a soft fade and a small rise, with no wait on the empty loading
  // screen; every later screen keeps the sideways slide.
  const reducedMotion = useReducedMotion();
  const [trail, setTrail] = useState({ key: stepKey, from: "" });
  if (trail.key !== stepKey) setTrail({ key: stepKey, from: trail.key });
  const firstEntry = trail.from === "loading";

  return (
    <div
      className={cn(
        "relative min-h-screen bg-background transition-opacity duration-[250ms] ease-out motion-reduce:transition-none",
        leaving && "pointer-events-none opacity-0"
      )}
    >
      <header className="sticky top-0 z-20 px-2 pt-2 sm:px-4 sm:pt-3">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 rounded-full border border-zinc-200/80 bg-white/85 pl-3 pr-4 shadow-lg shadow-zinc-900/5 backdrop-blur-md">
          <div className="flex items-center gap-2">
            {canGoBack && (
              <button
                type="button"
                onClick={back}
                aria-label="Retour"
                className="rounded-full p-1.5 text-zinc-500 hover:bg-zinc-100"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <Logo href={null} />
          </div>
        </div>
      </header>

      <main className="px-4 py-8 sm:px-6 sm:py-12">
        {showPrep && (
          <div className="mb-8">
            <PrepPill percent={prepPercent} />
          </div>
        )}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={stepKey}
            initial={
              firstEntry ? { opacity: 0, y: reducedMotion ? 0 : 10 } : { opacity: 0, x: 32 }
            }
            animate={{ opacity: 1, x: 0, y: 0 }}
            exit={
              screen.name === "loading"
                ? { opacity: 0, transition: { duration: 0 } }
                : { opacity: 0, x: -32 }
            }
            transition={
              firstEntry
                ? { duration: 0.3, ease: [0.22, 1, 0.36, 1] }
                : { duration: 0.28, ease: [0.4, 0, 0.2, 1] }
            }
          >
            {screen.name === "destination" && (
              <StepDestination query={query} onQueryChange={setQuery} onSelect={selectDestination} />
            )}
            {screen.name === "intro" && (
              <IntroScreen city={destination.city} onStart={() => setScreen({ name: "step", index: 0 })} />
            )}
            {screen.name === "step" && currentStep?.kind === "question" && (
              <QuestionScreen
                question={currentStep.question}
                city={destination.city}
                selected={answers[currentStep.question.id] ?? []}
                lastPicked={lastPicked[currentStep.question.id] ?? null}
                otherApp={otherApp}
                onOtherAppChange={setOtherApp}
                onToggle={(optionId) => toggle(currentStep.question, optionId)}
                onContinue={() => nextStep(screen.index)}
              />
            )}
            {screen.name === "step" && currentStep?.kind === "fact" && (
              <FactScreen fact={currentStep.fact} answers={answers} onContinue={() => nextStep(screen.index)} />
            )}
            {screen.name === "finalizing" && (
              <FinalizingScreen
                steps={getQuizFinalSteps(answers, destination, otherApp)}
                startPercent={prepPercent}
                onDone={() => setScreen({ name: "ready" })}
              />
            )}
            {screen.name === "ready" && (
              <ReadyScreen
                destination={destination}
                visitorLocation={visitorLocation}
                answers={answers}
                otherApp={otherApp}
                leaving={leaving}
                onUnlock={unlock}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {plansSheet && sheetSelectedPlan && sheetReferencePlan ? (
        <QuizPlansSheet
          open={plansSheet.open}
          title={{
            before: "Active ta loc",
            highlight: atCity(destination.city),
            after: plansSheet.mainApp ? ` sur ${plansSheet.mainApp}` : "",
          }}
          plans={sheetPlans}
          selectedPlan={sheetSelectedPlan}
          referencePlan={sheetReferencePlan}
          recommendedPlanId={plansSheet.recommendedPlanId}
          recommendationReason={plansSheet.reason}
          worry={plansSheet.worry}
          blackFridayPrices={blackFriday?.prices}
          singleOffer={offerVariant === "single"}
          onSelectPlan={selectSheetPlan}
          onContinue={continueToOrder}
          onClose={() => setPlansSheet({ ...plansSheet, open: false })}
        />
      ) : null}
    </div>
  );
}
