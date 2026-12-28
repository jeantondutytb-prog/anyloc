import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { SUBSCRIPTION_EXPIRED_PATH } from "@/lib/subscription-inactive";
import { isSupabaseConfigured } from "@/lib/supabase/server";
import { getPageAccess } from "@/lib/page-user";

export default async function ProtectedDashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  if (!isSupabaseConfigured()) {
    redirect("/login?error=config");
  }

  const access = await getPageAccess();

  if (!access) {
    redirect("/login?next=/dashboard");
  }

  if (!access.hasAccess) {
    redirect(SUBSCRIPTION_EXPIRED_PATH);
  }

  return children;
}
