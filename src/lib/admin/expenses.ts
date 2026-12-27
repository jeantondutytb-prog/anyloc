// Expenses typed by hand, and Stripe's own fees: what is taken off the revenue.

import { daysOf, type Range } from "./periods";

export const CATEGORIES = [
  { key: "ads", label: "Pub" },
  { key: "clippers", label: "Clippeurs" },
  { key: "tools", label: "Outils" },
  { key: "other", label: "Autre" },
] as const;
export type Category = (typeof CATEGORIES)[number]["key"];

/** What is spent to bring clients in. Tools are paid with or without new clients. */
const BRINGS_CLIENTS: readonly Category[] = ["ads", "clippers"];

/** Days are AAAA-MM-JJ in Paris. `endsOn`: last day counted, null while it runs. */
export type NewExpense = { label: string; category: Category; cents: number; monthly: boolean; startsOn: string };
export type Expense = NewExpense & { id: string; endsOn: string | null };

const daysInMonth = (day: string) => new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0)).getUTCDate();

/** A monthly expense is spread over the days of each month, so that 7 days carry 7 days of it. */
function centsOn(e: Expense, day: string): number {
  if (!e.monthly) return e.startsOn === day ? e.cents : 0;
  return day >= e.startsOn && (!e.endsOn || day <= e.endsOn) ? e.cents / daysInMonth(day) : 0;
}

/** In euros. `clients`: the part spent to bring clients in. */
export function spent(expenses: Expense[], range: Range): { total: number; clients: number } {
  const days = daysOf(range);
  const sum = (list: Expense[]) => Math.round(list.reduce((all, e) => all + days.reduce((cents, day) => cents + centsOn(e, day), 0), 0)) / 100;
  return { total: sum(expenses), clients: sum(expenses.filter((e) => BRINGS_CLIENTS.includes(e.category))) };
}

export type BalanceLike = { type: string; reporting_category: string; amount: number; fee: number };

/** In euros: the fee on each payment, those billed apart (subscriptions, Radar…), and the disputes lost. Refunds are already off the revenue. */
export const stripeCosts = (moves: BalanceLike[]) =>
  moves.reduce((cents, m) => cents + m.fee - (m.type === "stripe_fee" || m.reporting_category.startsWith("dispute") ? m.amount : 0), 0) / 100;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const realDay = (day: string) => DAY.test(day) && !Number.isNaN(Date.parse(day)) && new Date(day).toISOString().startsWith(day);

/** The form, checked. "12,50", "12.5" and "1 200" are all amounts. */
export function parseExpense(form: FormData, today: string): { expense: NewExpense } | { error: string } {
  const read = (name: string) => String(form.get(name) ?? "").trim();
  const label = read("label").replace(/\s+/g, " ");
  const amount = read("amount").replace(/[\s€]/g, "").replace(",", ".");
  const category = CATEGORIES.find((c) => c.key === read("category"))?.key;
  const startsOn = read("date");

  if (!label) return { error: "Donne un nom à la dépense." };
  if (label.length > 80) return { error: "Nom trop long : 80 lettres maximum." };
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(amount) || Number(amount) === 0) return { error: "Montant à corriger, par exemple 12,50." };
  if (!category) return { error: "Choisis un type." };
  if (!realDay(startsOn) || startsOn < "2025-01-01") return { error: "Date à corriger." };
  if (startsOn > today) return { error: "La date est dans le futur." };
  return { expense: { label, category, cents: Math.round(Number(amount) * 100), monthly: read("rhythm") === "monthly", startsOn } };
}
