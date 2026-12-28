export const int = (n: number) => Math.round(n).toLocaleString("fr-FR");
export const eur = (n: number, cents = false) =>
  n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
export const pct = (ratio: number, digits = 0) =>
  `${(ratio * 100).toLocaleString("fr-FR", { minimumFractionDigits: digits, maximumFractionDigits: digits })}\u00a0%`;
/** "+12 %", "-76 %". */
export const signedPct = (ratio: number) => `${ratio > 0 ? "+" : ""}${pct(ratio)}`;
export const speed = (ms: number) =>
  ms < 1000 ? `${int(ms)} ms` : `${(ms / 1000).toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;

const DAY = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" });
/** The day `index` days after a Paris midnight, in seconds. Noon, to be safe when the clocks change. */
export const dayAt = (start: number, index: number) => DAY.format(new Date((start + index * 86_400 + 43_200) * 1000));

/** "le 22 déc.", "du 22 déc. au 27 déc.": two days by index, the last included. */
export const daysAt = (start: number, { from, to }: { from: number; to: number }) =>
  from === to ? `le ${dayAt(start, from)}` : `du ${dayAt(start, from)} au ${dayAt(start, to)}`;

const TIME = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
/** "17:00" in Paris. */
export const parisTimeOfDay = (at: Date) => TIME.format(at);

const CLOCK = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
export const parisClock = (seconds: number) => CLOCK.format(new Date(seconds * 1000));
