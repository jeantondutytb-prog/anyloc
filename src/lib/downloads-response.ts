import type { User } from "@supabase/supabase-js";
import type { DownloadsResponse } from "@/hooks/use-downloads";
import { DOWNLOAD_ASSETS, isDownloadAvailable } from "@/lib/downloads";
import { userNeedsSetupPassword } from "@/lib/setup-password";
import type { SubscriptionAccess } from "@/lib/subscription";

/** What the dashboard needs to start the install: the page and /api/downloads both send it. */
export async function buildDownloadsResponse(
  user: User,
  access: SubscriptionAccess
): Promise<DownloadsResponse> {
  const assets = await Promise.all(
    DOWNLOAD_ASSETS.map(async (asset) => ({
      id: asset.id,
      label: asset.label,
      description: asset.description,
      filename: asset.filename,
      available: await isDownloadAvailable(asset.id),
      downloadPath: `/api/downloads/${asset.id}?v=${encodeURIComponent(asset.filename)}`,
      hidden: Boolean(asset.hidden),
    }))
  );

  return {
    hasAccess: access.hasAccess,
    subscriptionStatus: access.status,
    planId: access.planId,
    isAdmin: access.isAdmin,
    isClipper: access.isClipper,
    needsSetupPassword: userNeedsSetupPassword(user),
    assets,
  };
}
