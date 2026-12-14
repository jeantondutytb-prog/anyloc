import { getAuthenticatedUser } from "@/lib/subscription";
import { AdminDashboard } from "./admin-dashboard";

export default async function AdminPage() {
  const user = await getAuthenticatedUser();
  const name =
    user?.user_metadata?.full_name?.split(" ")[0] ||
    user?.email?.split("@")[0] ||
    "";

  return <AdminDashboard userName={name} />;
}
