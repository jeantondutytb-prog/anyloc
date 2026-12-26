import { redirect } from "next/navigation";
import { latestClients } from "@/lib/admin/clients";
import { currentAdmin } from "@/lib/admin/guard";
import { Failure, Screen, Title } from "../ui";
import { ClientSearch } from "./client-search";

export default async function ClientsPage() {
  // The layout checks too, but it does not run again when moving between pages.
  if (!(await currentAdmin())) redirect("/login?next=/admin");
  const latest = await latestClients().catch((error) => {
    console.error("admin: latest clients", error);
    return null;
  });
  return (
    <Screen>
      <Title>Clients</Title>
      <ClientSearch latest={latest ?? []} />
      {!latest && <Failure what="Derniers inscrits" why="base injoignable" />}
    </Screen>
  );
}
