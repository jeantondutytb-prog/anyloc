"use server";

import { addExpense, deleteExpense, listExpenses, stopExpense } from "@/lib/admin/expense-store";
import { parseExpense, type Expense } from "@/lib/admin/expenses";
import { currentAdmin } from "@/lib/admin/guard";
import { parisDay } from "@/lib/admin/periods";

// Anyone can call an action by its address: each one checks the admin itself.

/** The whole list after the change, or why nothing changed. */
export type Outcome = { expenses: Expense[] } | { error: string };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

async function run(work: () => Promise<void>): Promise<Outcome> {
  try {
    await work();
    return { expenses: await listExpenses() };
  } catch (error) {
    console.error("admin: expenses", error);
    return { error: `Pas enregistré : ${error instanceof Error ? error.message : "erreur inconnue"}` };
  }
}

export async function add(form: FormData): Promise<Outcome> {
  if (!(await currentAdmin())) return { error: "Accès refusé" };
  const parsed = parseExpense(form, parisDay(new Date()));
  return "error" in parsed ? parsed : run(() => addExpense(parsed.expense));
}

export async function stop(id: string): Promise<Outcome> {
  if (!(await currentAdmin())) return { error: "Accès refusé" };
  return UUID.test(id) ? run(() => stopExpense(id, parisDay(new Date()))) : { error: "Dépense inconnue" };
}

export async function remove(id: string): Promise<Outcome> {
  if (!(await currentAdmin())) return { error: "Accès refusé" };
  return UUID.test(id) ? run(() => deleteExpense(id)) : { error: "Dépense inconnue" };
}
