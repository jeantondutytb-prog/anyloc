import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/admin/guard";
import { Screen } from "../ui";
import { ExpensesView } from "./expenses-view";

export default async function ExpensesPage() {
  // The layout checks too, but it does not run again when moving between pages.
  if (!(await currentAdmin())) redirect("/login?next=/admin");
  return (
    <Screen>
      <ExpensesView />
    </Screen>
  );
}
