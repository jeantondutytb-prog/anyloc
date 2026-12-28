import { redirect } from "next/navigation";
import { UnifiedDashboardView } from "@/components/dashboard/unified-dashboard-view";
import { buildDownloadsResponse } from "@/lib/downloads-response";
import { isEligibleForIosAdhoc } from "@/lib/ios-adhoc/config";
import { getPageAccess, getPageUser } from "@/lib/page-user";
import { noIndexMetadata } from "@/lib/seo";

export const metadata = noIndexMetadata;

export default async function DashboardPage() {
  const user = await getPageUser();
  const access = await getPageAccess();

  if (!user || !access) {
    redirect("/login?next=/dashboard");
  }

  return (
    <UnifiedDashboardView
      track={isEligibleForIosAdhoc(access) ? "iphone" : "desktop"}
      downloads={await buildDownloadsResponse(user, access)}
    />
  );
}
