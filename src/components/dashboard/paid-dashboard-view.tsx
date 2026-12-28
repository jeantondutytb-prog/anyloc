"use client";

import { useMemo, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { Check, Loader2 } from "lucide-react";
import { DashboardAppHeader } from "@/components/dashboard/dashboard-app-header";
import { InstallFlow } from "@/components/dashboard/install-flow";
import { SetupPasswordForm } from "@/components/dashboard/setup-password-form";
import { useAccount } from "@/hooks/use-account";
import { useDownloads, type DownloadAssetInfo } from "@/hooks/use-downloads";
import { usePaymentSuccess } from "@/hooks/use-payment-success";
import { track as trackEvent } from "@/lib/analytics/track";
import { formatSubscriptionStatusLabel } from "@/lib/account-billing-types";
import { getPlanDisplayName } from "@/lib/constants";
import { dashboardHref, getDashboardBasePath } from "@/lib/dashboard-paths";
import { buildMobileSetupLink, getPublicApiBaseUrl } from "@/lib/device-setup-link";
import { resolvePendingDeviceToken } from "@/lib/pending-device-token";
import { getClientDeviceSnapshot } from "@/lib/platform";

/** L'abonnement du client inclut-il l'app iPhone sans ordi ? */
export type InstallTrack = "iphone" | "desktop";

const PREVIEW_ASSETS: DownloadAssetInfo[] = [
  {
    id: "setup-mac",
    label: "Anyloc (Mac)",
    description: "macOS Ventura ou plus récent",
    filename: "Anyloc.dmg",
    available: true,
    downloadPath: "#",
  },
  {
    id: "setup-win",
    label: "Anyloc (Windows)",
    description: "Windows 10 ou plus récent",
    filename: "Anyloc-Setup.exe",
    available: true,
    downloadPath: "#",
  },
  {
    id: "apk",
    label: "Anyloc (Android)",
    description: "Android 8 ou plus récent",
    filename: "Anyloc.apk",
    available: true,
    downloadPath: "#",
  },
];

/** Ids of the account's devices, or null when the list can't be loaded. */
async function listDeviceIds(): Promise<string[] | null> {
  const response = await fetch("/api/device", { cache: "no-store" });
  if (!response.ok) return null;
  const data = (await response.json()) as { devices?: { id: string }[] };
  return (data.devices ?? []).map((device) => device.id);
}

/**
 * The Android app links to the account through a one-time token, not a login.
 * A token kept from an earlier tap is reused only while its device still exists
 * (a deleted one would leave the app in 401), otherwise a new one is made.
 */
async function openAndroidApp() {
  let storage: Storage | null = null;
  try {
    storage = window.sessionStorage;
  } catch {}

  const { pending, created } = await resolvePendingDeviceToken({
    storage,
    platform: "android",
    listDeviceIds,
    createDevice: async () => {
      const response = await fetch("/api/device", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ platform: "android", deviceName: "Mon Android" }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error ?? "Impossible de connecter l'app.");
      }
      return {
        token: data.token,
        deviceId: data.device.id,
        apiBaseUrl: data.apiBaseUrl ?? getPublicApiBaseUrl(),
      };
    },
  });

  if (created) {
    trackEvent("device_link_created", { platform: "android", source: "dashboard" });
  }

  window.location.href = buildMobileSetupLink(pending.token, pending.apiBaseUrl);
}

export function PaidDashboardView({
  preview = false,
  track = "desktop",
}: {
  preview?: boolean;
  track?: InstallTrack;
} = {}) {
  const pathname = usePathname();
  const basePath = getDashboardBasePath(pathname);
  const paymentSuccess = usePaymentSuccess();
  const { data, loading, error } = useDownloads();
  const { data: account } = useAccount();
  // null on the server: the steps depend on the device and on saved progress,
  // so they only render in the browser.
  const device = useSyncExternalStore(
    () => () => {},
    getClientDeviceSnapshot,
    () => null
  );

  const assets = preview ? PREVIEW_ASSETS : data?.assets ?? [];
  const hasAccess = preview || (data?.hasAccess ?? false);
  const needsSetupPassword = !preview && Boolean(data?.needsSetupPassword);

  const planLabel = useMemo(() => {
    if (preview) {
      return "Plan annuel";
    }

    return (
      getPlanDisplayName(account?.planId) ??
      account?.planName ??
      "Abonnement"
    );
  }, [account?.planId, account?.planName, preview]);

  const statusLabel = preview
    ? "Abonnement actif"
    : formatSubscriptionStatusLabel(
        account?.isAdmin
          ? "admin"
          : account?.isClipper
            ? "clipper"
            : (account?.subscriptionStatus ?? null)
      );

  return (
    // clip, not hidden: overflow-hidden would stop the header from sticking.
    <div className="relative min-h-screen overflow-x-clip bg-background">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -top-24 left-1/2 h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-pink-500/10 blur-[120px]" />
        <div className="absolute top-40 right-0 h-[280px] w-[360px] rounded-full bg-violet-500/10 blur-[100px]" />
      </div>

      <DashboardAppHeader
        planLabel={planLabel}
        statusLabel={statusLabel}
        activeTab="home"
      />

      <main className="relative mx-auto max-w-5xl px-4 pt-8 pb-24 sm:px-6 sm:pt-14">
        {paymentSuccess ? (
          <div className="mx-auto mb-10 flex max-w-lg items-center gap-3 rounded-2xl border border-pink-200 bg-pink-50 px-4 py-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 to-purple-500 text-white">
              <Check className="h-4 w-4" />
            </span>
            <p className="font-semibold text-zinc-900">
              Paiement confirmé — ton accès est actif.
            </p>
          </div>
        ) : null}

        {needsSetupPassword ? (
          <div className="mx-auto mb-10 max-w-lg">
            <SetupPasswordForm preview={preview} />
          </div>
        ) : null}

        {!device || (loading && !preview) ? (
          <div className="flex min-h-80 items-center justify-center gap-2 text-sm text-zinc-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Chargement…
          </div>
        ) : error && !preview ? (
          <p className="text-center text-sm text-red-600">{error}</p>
        ) : (
          <InstallFlow
            assets={assets}
            hasAccess={hasAccess}
            hasIphoneApp={track === "iphone"}
            screen={device.isIos ? "iphone" : device.isAndroid ? "android" : "computer"}
            detectedOs={device.desktopOs}
            iosVersion={device.iosVersion}
            accountHref={dashboardHref(basePath, "account")}
            preview={preview}
            onConnectAndroid={openAndroidApp}
          />
        )}

      </main>
    </div>
  );
}
