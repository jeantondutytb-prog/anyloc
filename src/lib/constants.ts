import { DESTINATION_SPOTS } from "@/lib/destination-spots";

export const CHECKOUT_CTA_LABEL = "Débloque ton accès";

export const CHECKOUT_MARKETING_LINE =
  "Active Anyloc sur le plan de ton choix — Snap, Insta, Tinder et toutes tes apps.";

export const CHECKOUT_SELECT_SUBLINE =
  "Même accès complet sur tous les plans — Snap, Insta, Tinder et toutes tes apps.";

export const CHECKOUT_HEADLINE =
  "Paiement sécurisé — ta carte est débitée tout de suite, accès immédiat.";

export const SITE = {
  name: "Anyloc",
  domain: "anyloc.io",
  tagline: "Ton GPS. Ton délire. Partout.",
  description:
    "Anyloc te fait choisir où ton tel se croit — Snap, Insta, apps de rencontre, jeux : une loc pour tout l'appareil.",
};

export const DESTINATIONS = [
  "Marbella",
  "Ibiza",
  "Miami",
  "Mykonos",
  "Monaco",
  "Los Angeles",
  "New York",
  "Tokyo",
  "Bali",
  "Phuket",
  "Valencia",
  "Marrakech",
  "Paris",
  "Londres",
  "Cancún",
  "Rio",
  "Barcelone",
  "Bangkok",
];

/** Bénéfices identiques sur tous les plans — seule la durée change. */
export const PLAN_VALUE_STACK = [
  "Changements de loc illimités sur toutes tes apps",
  "Snap, Insta, Tinder, Life360, Pokémon GO",
  "Compatible iPhone et Android",
  "Trajets simulés crédibles sur la map",
  "Installation guidée pas à pas",
];

/** Détail déplié au tap sur chaque bénéfice du paywall, dans le même ordre que PLAN_VALUE_STACK. */
export const PLAN_VALUE_DETAILS = [
  "Tu changes de position quand tu veux, autant de fois que tu veux, sans limite.",
  "Ta loc change dans toutes tes apps en même temps, pas besoin de la régler une par une.",
  "Ça marche sur iPhone comme sur Android, sans jailbreak.",
  "Ton trajet suit les vraies routes, à une vitesse réaliste : personne ne remarque rien.",
  "On te guide étape par étape. Si ta loc ne bouge pas, tu es remboursé : garantie 48 h.",
];

/** Consentement affiché par Stripe juste au-dessus du bouton de paiement. */
export const CHECKOUT_PAY_CONSENT =
  "En payant, tu acceptes nos conditions générales (anyloc.io/conditions-generales), tu demandes l'accès immédiat au service et tu renonces à ton droit de rétractation de 14 jours. Remboursement possible uniquement via la garantie 48 h, sous conditions.";

/** Prérequis matériel affiché sur chaque plan, avant l'achat. */
export const DEVICE_REQUIREMENT_NOTE =
  "iPhone : il faut un ordinateur (Mac ou PC), qui tient ta position, sauf avec la formule 1 an : l'app iPhone marche sans ordi. Android : aucun ordinateur requis.";

export const PAYWALL_TESTIMONIALS = [
  {
    quote: "Mes potes ont rien capté, c'est incroyable.",
    author: "Lucas",
    city: "Lyon",
    avatar: "/reviews/lucas.jpg",
  },
  {
    quote: "Installé en 10 min sur Android, j'ai mis ma loc à Marbella direct.",
    author: "Inès",
    city: "Paris",
    avatar: "/reviews/ines.jpg",
  },
  {
    quote: "J'ai pris l'annuel direct, zéro regret.",
    author: "Mehdi",
    city: "Marseille",
    avatar: "/reviews/mehdi.jpg",
  },
  {
    quote: "Setup iPhone en 15 min, loc à Bali sur Snap direct.",
    author: "Théo",
    city: "Bordeaux",
  },
  {
    quote: "Ma meuf croit que je suis à Ibiza depuis 3 jours mdrr.",
    author: "Camille",
    city: "Toulouse",
  },
  {
    quote: "Snap + Plans Apple nickel, mes potes ont flipé.",
    author: "Rayan",
    city: "Nice",
  },
  {
    quote: "Android galé un peu mais le tutoriel m'a sauvé.",
    author: "Sofia",
    city: "Nantes",
  },
  {
    quote: "Loc Marbella pour le weekend, personne n'a douté.",
    author: "Karim",
    city: "Lille",
  },
  {
    quote: "Install nickel, j'ai gardé l'abo mensuel.",
    author: "Julie",
    city: "Strasbourg",
  },
] as const;

export const REFUND_POLICY_SUMMARY =
  "Accès immédiat : en payant, tu renonces à ton droit de rétractation. Garantie 48 h : si ta loc ne bouge pas, on te rembourse, sous conditions.";

/**
 * Garantie « Ta loc bouge pas ? Remboursé. » — affichée sur le paywall avant
 * l'achat et détaillée dans /politique-de-remboursement. Une seule source pour
 * que les deux textes ne divergent jamais.
 */
export const GUARANTEE = {
  badge: "Garantie 48 h",
  title: "Ça marche sur ton tel, ou on te rembourse.",
  summary:
    "On t'aide en direct jusqu'à ce que ta loc bouge. Si elle ne bouge toujours pas, ton 1er paiement est remboursé.",
  conditions: [
    {
      t: "Demande sous 48 h",
      d: "Tu fais la demande dans les 48 heures qui suivent ton premier paiement.",
    },
    {
      t: "Installation terminée",
      d: "Ton téléphone est connecté à ton compte Anyloc. On le vérifie de notre côté.",
    },
    {
      t: "Vidéo d'écran sans coupure",
      d: "Un enregistrement de l'écran de ton tel, en une seule prise : tu choisis une position dans Anyloc, tu l'actives, puis tu ouvres Plans (iPhone) ou Google Maps (Android), qui affiche toujours ta vraie position. L'heure doit être visible.",
    },
    {
      t: "Dépannage suivi",
      d: "Tu as écrit au support et testé les solutions proposées, sans résultat.",
    },
    {
      t: "Abonnement actif",
      d: "Tu n'as pas résilié avant ta demande : résilier vaut renoncement à la garantie.",
    },
  ],
} as const;

export const CANCELLATION_WARNING =
  "Ton abonnement ne sera plus renouvelé. Tu gardes l'accès au service, au dashboard et aux téléchargements jusqu'à la fin de la période déjà payée.";

/** Anciens price IDs Stripe — abonnés existants conservent leur tarif (ne pas migrer). */
export const LEGACY_STRIPE_PRICE_IDS = [
  "price_1UDMpbENC8ag2ECjNc7JAw5O", // Mensuel 8 € (grandfathered)
] as const;

/** Plans retirés du checkout — libellés pour les abonnés existants. */
export const LEGACY_PLAN_LABELS: Record<string, string> = {
  weekly: "Hebdomadaire",
  admin: "Admin",
  clipper: "Clipper",
};

export const PLANS = [
  {
    id: "monthly",
    grid: "v1",
    mobileApp: false,
    perk: "iPhone et Android",
    name: "Mensuel",
    price: "9,90€",
    period: "/mois",
    perDay: "0,33",
    perDayLabel: "€/jour",
    billedNote:
      "Facturé 9,90 € chaque mois. Résiliable à tout moment — accès conservé jusqu'à la fin du mois payé.",
    compare: "Flexible si tu testes encore",
    description: "Sans engagement, tu paies mois par mois.",
    savings: undefined,
    features: PLAN_VALUE_STACK,
    popular: true,
    ctaLabel: CHECKOUT_CTA_LABEL,
    stripePriceId: process.env.STRIPE_PRICE_MONTHLY,
  },
  {
    id: "6months",
    grid: "v1",
    mobileApp: false,
    perk: "iPhone et Android",
    name: "6 mois",
    price: "34,90€",
    period: "/6 mois",
    perDay: "≈ 0,19",
    perDayLabel: "€/jour",
    billedNote:
      "Facturé 34,90 € tous les 6 mois. Résiliable à tout moment — accès conservé jusqu'à la fin de la période payée.",
    compare: "Soit 69,80 € sur l'année si tu reprends",
    description: "Le sweet spot si tu l'utilises souvent.",
    savings: "Économise 41 % vs mensuel",
    features: PLAN_VALUE_STACK,
    popular: false,
    ctaLabel: CHECKOUT_CTA_LABEL,
    stripePriceId: process.env.STRIPE_PRICE_6MONTHS,
  },
  {
    id: "annual",
    grid: "v1",
    mobileApp: true,
    perk: "iPhone installé sans ordi",
    name: "Annuel",
    price: "49,00€",
    period: "/an",
    perDay: "≈ 0,13",
    perDayLabel: "€/jour",
    billedNote: "Facturé 49,00 € une fois par an.",
    compare: "Tu gardes 69 € sur l'année",
    badge: "-59 %",
    description: "Le meilleur deal si t'es un habitué.",
    savings: "Tu gardes 69 € sur l'année · -59 % vs mensuel",
    features: PLAN_VALUE_STACK,
    popular: false,
    ctaLabel: CHECKOUT_CTA_LABEL,
    stripePriceId: process.env.STRIPE_PRICE_ANNUAL,
  },
  // Price grid tested against the plans above (see lib/pricing-experiment).
  {
    id: "month_v2",
    grid: "v2",
    mobileApp: false,
    perk: "iPhone et Android",
    name: "1 mois",
    price: "19€",
    period: "/mois",
    perDay: "0,63",
    perDayLabel: "€/jour",
    billedNote:
      "Facturé 19 € chaque mois. Résiliable à tout moment — accès conservé jusqu'à la fin du mois payé.",
    compare: "Pour tester sans t'engager",
    description: "Sans engagement, tu paies mois par mois.",
    savings: undefined,
    features: PLAN_VALUE_STACK,
    popular: false,
    ctaLabel: CHECKOUT_CTA_LABEL,
    stripePriceId: process.env.STRIPE_PRICE_MONTH_V2,
  },
  {
    id: "quarter_v2",
    grid: "v2",
    mobileApp: false,
    perk: "iPhone et Android + prix bloqué",
    name: "3 mois",
    price: "29€",
    period: "/3 mois",
    perDay: "≈ 0,32",
    perDayLabel: "€/jour",
    billedNote:
      "Facturé 29 € tous les 3 mois, au même prix tant que tu restes abonné. Résiliable à tout moment — accès conservé jusqu'à la fin de la période payée.",
    compare: "Soit 9,67 € par mois",
    description: "Le bon choix pour l'utiliser vraiment.",
    savings: "Tu économises 28 € vs 3 × 1 mois",
    features: PLAN_VALUE_STACK,
    popular: true,
    ctaLabel: CHECKOUT_CTA_LABEL,
    stripePriceId: process.env.STRIPE_PRICE_QUARTER_V2,
  },
  {
    id: "year_v2",
    grid: "v2",
    mobileApp: true,
    perk: "iPhone installé sans ordi",
    name: "1 an",
    price: "79€",
    period: "/an",
    perDay: "≈ 0,22",
    perDayLabel: "€/jour",
    billedNote:
      "Facturé 79 € une fois par an, au même prix tant que tu restes abonné.",
    compare: "Soit 6,58 € par mois",
    badge: "-65 %",
    description: "Tout Anyloc, avec l'app iPhone sans ordinateur.",
    savings: "Tu économises 149 € vs 12 × 1 mois",
    features: PLAN_VALUE_STACK,
    popular: false,
    ctaLabel: CHECKOUT_CTA_LABEL,
    stripePriceId: process.env.STRIPE_PRICE_YEAR_V2,
  },
  // Lifetime grid tested against v1 (see lib/pricing-experiment): the v1
  // monthly and annual at the same Stripe prices, the 6-month plan (no sales)
  // replaced by a one-time lifetime plan without the iPhone app.
  {
    id: "monthly_v3",
    grid: "v3",
    mobileApp: false,
    perk: "iPhone et Android",
    name: "Mensuel",
    price: "9,90€",
    period: "/mois",
    perDay: "0,33",
    perDayLabel: "€/jour",
    billedNote:
      "Facturé 9,90 € chaque mois. Résiliable à tout moment — accès conservé jusqu'à la fin du mois payé.",
    compare: "Flexible si tu testes encore",
    description: "Sans engagement, tu paies mois par mois.",
    savings: undefined,
    features: PLAN_VALUE_STACK,
    popular: true,
    ctaLabel: CHECKOUT_CTA_LABEL,
    stripePriceId: process.env.STRIPE_PRICE_MONTHLY,
  },
  {
    id: "annual_v3",
    grid: "v3",
    mobileApp: true,
    perk: "iPhone installé sans ordi",
    name: "Annuel",
    price: "49,00€",
    period: "/an",
    perDay: "≈ 0,13",
    perDayLabel: "€/jour",
    billedNote: "Facturé 49,00 € une fois par an.",
    compare: "Tu gardes 69 € sur l'année",
    badge: "-59 %",
    description: "Le meilleur deal si t'es un habitué.",
    savings: "Tu gardes 69 € sur l'année · -59 % vs mensuel",
    features: PLAN_VALUE_STACK,
    popular: false,
    ctaLabel: CHECKOUT_CTA_LABEL,
    stripePriceId: process.env.STRIPE_PRICE_ANNUAL,
  },
  {
    id: "lifetime",
    grid: "v3",
    mobileApp: false,
    oneTime: true,
    perk: "iPhone et Android, pour toujours",
    name: "À vie",
    price: "89€",
    period: " une fois",
    perDay: "89",
    perDayLabel: "€ une fois",
    billedNote:
      "Payé 89 € une seule fois. Pas d'abonnement, rien ne se renouvelle. Sur iPhone, pas d'app : c'est ton ordi (Mac ou PC) qui tient ta position.",
    compare: "Le prix de 9 mois, pour toujours",
    description: "Tu paies une fois, Anyloc est à toi.",
    savings: "Plus jamais d'abonnement",
    features: PLAN_VALUE_STACK,
    popular: false,
    ctaLabel: CHECKOUT_CTA_LABEL,
    stripePriceId: process.env.STRIPE_PRICE_LIFETIME,
  },
  // Quarter grid tested against v1 (see lib/pricing-experiment): the v1 monthly
  // and annual at the same Stripe prices, the 6-month plan replaced by 3 months
  // for the price of 2. Only the annual has the iPhone app (Apple device limit).
  {
    id: "monthly_v4",
    grid: "v4",
    mobileApp: false,
    perk: "iPhone et Android",
    name: "Mensuel",
    price: "9,90€",
    period: "/mois",
    perDay: "0,33",
    perDayLabel: "€/jour",
    billedNote:
      "Facturé 9,90 € chaque mois. Résiliable à tout moment — accès conservé jusqu'à la fin du mois payé.",
    compare: "Flexible si tu testes encore",
    description: "Sans engagement, tu paies mois par mois.",
    savings: undefined,
    features: PLAN_VALUE_STACK,
    popular: true,
    ctaLabel: CHECKOUT_CTA_LABEL,
    stripePriceId: process.env.STRIPE_PRICE_MONTHLY,
  },
  {
    id: "quarter_v4",
    grid: "v4",
    mobileApp: false,
    perk: "iPhone et Android",
    name: "3 mois",
    price: "19,80€",
    period: "/3 mois",
    perDay: "≈ 0,22",
    perDayLabel: "€/jour",
    billedNote:
      "Facturé 19,80 € tous les 3 mois. Résiliable à tout moment — accès conservé jusqu'à la fin de la période payée.",
    compare: "Soit 6,60 € par mois",
    badge: "1 mois offert",
    description: "Tu paies 2 mois, le 3e est offert.",
    savings: "3 mois pour le prix de 2",
    features: PLAN_VALUE_STACK,
    popular: false,
    ctaLabel: CHECKOUT_CTA_LABEL,
    stripePriceId: process.env.STRIPE_PRICE_QUARTER_V4,
  },
  {
    id: "annual_v4",
    grid: "v4",
    mobileApp: true,
    perk: "iPhone installé sans ordi",
    name: "Annuel",
    price: "49,00€",
    period: "/an",
    perDay: "≈ 0,13",
    perDayLabel: "€/jour",
    billedNote: "Facturé 49,00 € une fois par an.",
    compare: "Tu gardes 69 € sur l'année",
    badge: "-59 %",
    description: "Le meilleur deal si t'es un habitué.",
    savings: "Tu gardes 69 € sur l'année · -59 % vs mensuel",
    features: PLAN_VALUE_STACK,
    popular: false,
    ctaLabel: CHECKOUT_CTA_LABEL,
    stripePriceId: process.env.STRIPE_PRICE_ANNUAL,
  },
];

/** A plan paid once (no Stripe subscription), e.g. the lifetime plan. */
export function isOneTimePlanId(planId: string | null | undefined) {
  return Boolean(planId && PLANS.find((plan) => plan.id === planId)?.oneTime);
}

/**
 * The plan id stored on the profile for a plan: v3 and v4 reuse the v1 monthly
 * and annual Stripe prices, and are saved as those plans so the iPhone app, labels
 * and portal switch keep working.
 */
export function getCanonicalPlanId(planId: string) {
  const plan = PLANS.find((candidate) => candidate.id === planId);
  return getPlanIdForStripePrice(plan?.stripePriceId) ?? planId;
}

export type Plan = (typeof PLANS)[number];

/**
 * Plan preselected across the funnel (landing CTAs → onboarding → signup →
 * checkout). Monthly: checkouts opened on annual almost never end in a payment
 * (Stripe, October–November 2026).
 */
export const DEFAULT_PLAN_ID = "monthly";

export const PLAN_IDS = PLANS.map((plan) => plan.id);

export type PricingGrid = Plan["grid"];

/** Stripe portal configurations letting a subscriber switch between the plans of their grid. */
export const PLAN_SWITCH_PORTAL_CONFIGURATIONS: Record<PricingGrid, string> = {
  v1: "bpc_1URxjvENC8ag2ECj5PthFo0H",
  v2: "bpc_1URxjvENC8ag2ECjEcsZJvqX",
  // v3 subscribers are saved on the v1 monthly and annual (getCanonicalPlanId).
  v3: "bpc_1URxjvENC8ag2ECj5PthFo0H",
  // Same for v4; its 3-month subscribers can switch to the v1 plans.
  v4: "bpc_1URxjvENC8ag2ECj5PthFo0H",
};

/** Plan a Stripe price belongs to: follows a plan switch made from the portal. */
export function getPlanIdForStripePrice(priceId: string | null | undefined) {
  if (!priceId) {
    return null;
  }

  return PLANS.find((plan) => plan.stripePriceId === priceId)?.id ?? null;
}

export function getPlanGrid(planId: string): PricingGrid {
  return PLANS.find((plan) => plan.id === planId)?.grid ?? "v1";
}

/** The plans shown side by side: those of one price grid, shortest first. */
export function getGridPlans(grid: PricingGrid) {
  return PLANS.filter((plan) => plan.grid === grid);
}

/** Shortest plan of a plan's grid: the one offered when a longer one is refused. */
export function getGridEntryPlanId(planId: string) {
  return getGridPlans(getPlanGrid(planId))[0].id;
}

export function isValidPlanId(plan: string | undefined) {
  return plan !== undefined && PLAN_IDS.includes(plan as (typeof PLAN_IDS)[number]);
}

export function getPlanDisplayName(planId: string | null | undefined) {
  if (!planId) {
    return null;
  }

  return PLANS.find((plan) => plan.id === planId)?.name ?? LEGACY_PLAN_LABELS[planId] ?? planId;
}

export const ONBOARDING_ENTRY_URL = "/onboarding";

export function getOnboardingUrl(plan?: string) {
  const planId = isValidPlanId(plan) ? plan! : null;
  return planId ? `${ONBOARDING_ENTRY_URL}?plan=${planId}` : ONBOARDING_ENTRY_URL;
}

export function getOnboardingTrialUrl(plan?: string) {
  return getCheckoutUrl(plan);
}

export function getPostOnboardingSignupUrl(plan?: string) {
  const planId = isValidPlanId(plan) ? plan! : DEFAULT_PLAN_ID;
  const checkoutUrl = getCheckoutUrl(planId);
  return `/signup?plan=${planId}&next=${encodeURIComponent(checkoutUrl)}`;
}

/** @deprecated Use getOnboardingTrialUrl */
export function getOnboardingPaywallUrl(plan?: string) {
  return getOnboardingTrialUrl(plan);
}

export function getCheckoutUrl(plan: string = DEFAULT_PLAN_ID) {
  const planId = isValidPlanId(plan) ? plan : DEFAULT_PLAN_ID;
  return `/checkout?plan=${planId}`;
}

export const COMPARISON = [
  { feature: "Modifie le GPS de tout le tel", anyloc: true, vpn: false, fakeGps: false },
  { feature: "Snap, Insta, Tinder, jeux en même temps", anyloc: true, vpn: false, fakeGps: "partial" },
  { feature: "Reste actif en arrière-plan", anyloc: true, vpn: false, fakeGps: "partial" },
  { feature: "Signal GPS réel (pas une image)", anyloc: true, vpn: false, fakeGps: false },
];

export const FAQ = [
  {
    q: "Ça marche sur quelles apps ?",
    a:
      "Toutes celles qui lisent le GPS de ton tel : Snapchat, Insta, Tinder, Bumble, Pokémon GO, Life360, etc. Anyloc agit au niveau du système, pas dans une seule app.",
  },
  {
    q: "Mes potes peuvent capter que c'est fake ?",
    a:
      "Ils voient un pin GPS normal, mis à jour en temps réel — le même signal que ton tel enverrait s'il était vraiment sur place. Pas de screen, pas de montage.",
  },
  {
    q: "Ça passe sur iPhone et Android ?",
    a:
      "Oui. Sur Android : 3 étapes sur le tel, sans ordi. Sur iPhone, il faut un Mac ou un PC (limite Apple). Avec la formule 1 an, l'app iPhone s'installe sans ordi et tu gères ta loc depuis l'iPhone. Avec les autres formules, c'est l'ordi qui change et tient ta position.",
  },
  {
    q: "Faut-il garder le Mac branché ?",
    a:
      "Avec la formule 1 an, non : l'app iPhone s'installe sans ordi, et avec LocalDevVPN allumée tout se gère depuis ton tel. Avec les autres formules, c'est l'ordi qui tient ta position : en USB, ou sans câble sur le même Wi-Fi, avec Anyloc ouvert et l'ordi éveillé.",
  },
  {
    q: "Faut jailbreaker ou bidouiller le tel ?",
    a:
      "Non. Tu actives le mode dev sur iOS et quelques réglages sur Android — chaque étape est expliquée dans ton espace client.",
  },
  {
    q: "La loc reste active si je ferme l'app ?",
    a:
      "Sur Android, oui, même écran verrouillé. Sur iPhone avec la formule 1 an, pareil. Avec les autres formules, la loc reste tant qu'Anyloc est ouvert sur l'ordi, que l'ordi est éveillé et qu'il parle à l'iPhone (câble ou même Wi-Fi).",
  },
];

export const FEATURES = [
  {
    title: "Zéro limite géo",
    description:
      "Tape une ville, une adresse ou un spot précis et bouge ton pin en quelques secondes.",
    icon: "MapPin",
  },
  {
    title: "Trajets simulés",
    description:
      "Trace un parcours entre deux points, règle la vitesse et mets des pauses pour un déplacement crédible.",
    icon: "Route",
  },
  {
    title: "Spots enregistrés",
    description:
      "Garde tes destinations fav — Marbella, Ibiza, Miami — et reviens y en un tap.",
    icon: "Bookmark",
  },
];

export const SAVED_LOCATIONS = DESTINATION_SPOTS.map(({ name, lat, lng }) => ({
  name,
  lat,
  lng,
}));
