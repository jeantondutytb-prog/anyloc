import { createAdminClient } from "@/lib/supabase/admin";
import type { Category, Expense, NewExpense } from "./expenses";

/** The table of the expenses: the only thing /admin writes. Callers check the admin first. */

const table = () => createAdminClient().from("admin_expenses");

type Row = { id: string; label: string; category: Category; amount_cents: number; monthly: boolean; starts_on: string; ends_on: string | null };

function check(error: { code?: string; message: string } | null) {
  if (!error) return;
  // Table not found: the migration has not been applied to this database.
  if (error.code === "PGRST205" || error.code === "42P01") throw new Error("la table des dépenses n'est pas encore créée");
  throw new Error(error.message);
}

export async function listExpenses(): Promise<Expense[]> {
  const { data, error } = await table()
    .select("id, label, category, amount_cents, monthly, starts_on, ends_on")
    .order("starts_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1000);
  check(error);
  return ((data ?? []) as Row[]).map((r) => ({
    id: r.id,
    label: r.label,
    category: r.category,
    cents: r.amount_cents,
    monthly: r.monthly,
    startsOn: r.starts_on,
    endsOn: r.ends_on,
  }));
}

export async function addExpense(e: NewExpense) {
  const { error } = await table().insert({ label: e.label, category: e.category, amount_cents: e.cents, monthly: e.monthly, starts_on: e.startsOn });
  check(error);
}

/** The past months stay counted. */
export async function stopExpense(id: string, lastDay: string) {
  const { error } = await table().update({ ends_on: lastDay }).eq("id", id).eq("monthly", true).is("ends_on", null);
  check(error);
}

export async function deleteExpense(id: string) {
  const { error } = await table().delete().eq("id", id);
  check(error);
}
