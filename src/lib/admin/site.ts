// PostHog rows in, what /admin shows out.

import { int, speed } from "./format";
import { daysOf, type Range } from "./periods";

type Rows = unknown[][];
const num = (value: unknown) => Number(value ?? 0) || 0;
const text = (value: unknown) => (value == null ? "" : String(value));

/** Under this many people or measures, a rate is a fluke: not shown. */
export const MIN_SAMPLE = 20;
/** Google's thresholds, in ms. */
export const SLOW = { lcp: 2500, inp: 200 } as const;

const PAGES: Record<string, string> = {
  "/": "Accueil",
  "/signup": "Inscription",
  "/onboarding": "Choix de la ville",
  "/onboarding/quiz": "Quiz",
  "/checkout": "Paiement",
  "/login": "Connexion",
  "/dashboard": "Espace client",
  "/dashboard/expired": "Abonnement expiré",
  "/politique-de-remboursement": "Remboursement",
  "/app": "App web",
  "/clippeurs": "Clippeurs",
  "/forgot-password": "Mot de passe oublié",
};
export const pageName = (path: string) => PAGES[path] ?? path;

export type Funnel = {
  visitors: number;
  signups: number;
  prices: number;
  card: number;
  paid: number;
};

export function parseFunnel(rows: Rows): Funnel {
  const [visitors, signups, prices, card, paid] = Array.from({ length: 5 }, (_, i) => num(rows[0]?.[i]));
  return { visitors, signups, prices, card, paid };
}

export const funnelSteps = (f: Funnel) => [
  { label: "Visitent le site", people: f.visitors },
  { label: "Créent un compte", people: f.signups },
  { label: "Voient les prix", people: f.prices },
  { label: "Ouvrent le paiement", people: f.card },
  { label: "Paient", people: f.paid },
];

/** Visitors of each day of the range. */
export function parseDaily(rows: Rows, range: Range): number[] {
  const known = new Map(rows.map(([day, people]) => [text(day), num(people)]));
  return daysOf(range).map((day) => known.get(day) ?? 0);
}

export type PageRow = { path: string; name: string; people: number; exitRate: number | null; lcp: number | null; inp: number | null };

export function parsePages(pages: Rows, exits: Rows): PageRow[] {
  const left = new Map(exits.map(([page, visits]) => [text(page), num(visits)]));
  return pages.map(([page, , people, visits, lcp, lcpCount, inp, inpCount]) => {
    const path = text(page);
    return {
      path,
      name: pageName(path),
      people: num(people),
      exitRate: num(visits) >= MIN_SAMPLE ? Math.min(1, (left.get(path) ?? 0) / num(visits)) : null,
      lcp: num(lcpCount) >= MIN_SAMPLE ? num(lcp) : null,
      inp: num(inpCount) >= MIN_SAMPLE ? num(inp) : null,
    };
  });
}

export type Activation = { paid: number; located: number };
export const parseActivation = (rows: Rows): Activation => ({ paid: num(rows[0]?.[0]), located: num(rows[0]?.[1]) });

export type Fix = { label: string; value: string };

/** What is wrong enough to act on, on enough people to mean something. */
export function buildFixes(pages: PageRow[], { paid, located }: Activation): Fix[] {
  const out: Fix[] = [];
  if (paid >= 10 && located / paid < 0.8) out.push({ label: "Acheteurs sans loc appliquée", value: `${int(paid - located)} sur ${int(paid)}` });
  const slow = pages
    .flatMap((p) => [
      { label: `${p.name} : lent à réagir`, ms: p.inp ?? 0, ratio: (p.inp ?? 0) / SLOW.inp },
      { label: `${p.name} : lent à s'afficher`, ms: p.lcp ?? 0, ratio: (p.lcp ?? 0) / SLOW.lcp },
    ])
    .filter((x) => x.ratio > 1)
    .sort((x, y) => y.ratio - x.ratio);
  return [...out, ...slow.slice(0, 2).map((x) => ({ label: x.label, value: speed(x.ms) }))];
}

const REASONS = {
  checkout_exit_reason: { price: "Trop cher", no_card: "Pas de carte", just_looking: "Je regardais", other: "Autre" },
  cancel_reason_selected: {
    too_expensive: "Trop cher",
    not_working: "Ne marche pas sur mon téléphone",
    no_longer_needed: "Plus besoin",
    other: "Autre",
  },
} as const;

export type Reasons = { skipped: number; reasons: { label: string; people: number }[] };

export function buildReasons(rows: Rows, event: keyof typeof REASONS): Reasons {
  const labels: Record<string, string> = REASONS[event];
  const mine = rows.filter(([e]) => e === event).map(([, reason, people]) => ({ key: text(reason), people: num(people) }));
  return {
    skipped: mine.find((r) => r.key === "skipped")?.people ?? 0,
    reasons: mine
      .filter((r) => r.key !== "skipped")
      .map((r) => ({ label: labels[r.key] ?? r.key, people: r.people }))
      .sort((a, b) => b.people - a.people),
  };
}

export type Problem = { kind: "error" | "api" | "click"; page: string; label: string; times: number; people: number };

/** The last "SomethingError: message" of a stack trace, else its first words. */
export function cleanError(raw: string): string {
  const flat = raw.replace(/\\+[nr]/g, " ").replace(/\\+"/g, '"').replace(/^\["?|"?\]$/g, "").replace(/\s+/g, " ").trim();
  const named = [...flat.matchAll(/\b[A-Z]\w*(?:Error|Exception)\b: [^"|]{3,}/g)].at(-1)?.[0];
  if (named) return named.trim().slice(0, 120);
  // A piece of source code from the computer app: unreadable as a label.
  if (/<ws trimmed>|\bself\.|\bawait\b/.test(flat)) return "Erreur de l'outil qui parle à l'iPhone";
  return flat.slice(0, 120) || "Erreur sans message";
}

function problemLabel(kind: Problem["kind"], raw: string): string {
  if (kind === "error") return cleanError(raw);
  if (kind === "click") return `Clic sans effet sur « ${raw.trim().replace(/\s+/g, " ")} »`;
  const [endpoint, status] = raw.split(" ");
  return `${endpoint} (${Number(status) ? `erreur ${Number(status)}` : "réseau coupé"})`;
}

/**
 * Same problem on the same page, merged. The people of merged rows may
 * overlap: the largest count is kept, never their sum.
 */
export function buildProblems(rows: Rows): Problem[] {
  const problems = new Map<string, Problem>();
  for (const [rawKind, path, raw, times, people] of rows) {
    const kind = rawKind as Problem["kind"];
    const label = problemLabel(kind, text(raw));
    const page = path ? pageName(text(path)) : "App ordinateur";
    const key = `${kind}|${page}|${label}`;
    const known = problems.get(key);
    if (known) {
      known.times += num(times);
      known.people = Math.max(known.people, num(people));
    } else problems.set(key, { kind, page, label, times: num(times), people: num(people) });
  }
  return [...problems.values()].sort((a, b) => b.people - a.people || b.times - a.times);
}
