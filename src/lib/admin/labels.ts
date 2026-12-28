const STATUSES: Record<string, string> = {
  active: "Actif",
  trialing: "En essai",
  past_due: "Paiement en retard",
  unpaid: "Impayé",
  canceled: "Annulé",
  incomplete: "Paiement incomplet",
  incomplete_expired: "Jamais payé",
  paused: "En pause",
};

export const statusLabel = (status: string | null) => (status ? (STATUSES[status] ?? status) : "Sans abonnement");

const PLANS: Record<string, string> = {
  monthly: "Mensuel",
  "6months": "6 mois",
  annual: "Annuel",
  quarter_v4: "3 mois",
  weekly: "Hebdomadaire",
  admin: "Admin",
  clipper: "Clipper",
};

export const planName = (planId: string | null) => (planId ? (PLANS[planId] ?? planId) : null);

/** `%` and `_` typed in the search box are literal, not LIKE wildcards. */
export const likePattern = (query: string) => `%${query.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
