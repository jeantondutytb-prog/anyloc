import { getAuthenticatedUser } from "@/lib/subscription";
import { Home } from "./home";
import { Screen } from "./ui";

const HOUR = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: "Europe/Paris" });

export default async function AdminPage() {
  const user = await getAuthenticatedUser();
  const name = String(user?.user_metadata?.full_name ?? user?.user_metadata?.name ?? "").trim().split(" ")[0];
  const hour = Number(HOUR.format(new Date()));
  const hello = hour >= 18 || hour < 5 ? "Bonsoir" : "Bonjour";
  return (
    <Screen>
      <Home hello={name ? `${hello} ${name}` : hello} />
    </Screen>
  );
}
