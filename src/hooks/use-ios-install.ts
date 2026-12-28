"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { track } from "@/lib/analytics/track";

type IosInstallState =
  | { kind: "not_started" }
  | { kind: "awaiting_udid" }
  | { kind: "preparing" }
  | { kind: "ready"; buildId: string }
  | { kind: "failed"; message: string };

type StatusResponse =
  | { eligible: false }
  | { eligible: true; state: IosInstallState; installUrl: string | null };

const POLL_MS = 5000;

// Seul Safari sait installer un profil .mobileconfig. Les navigateurs intégrés
// (Gmail, app Google, Instagram…) n'ont pas le jeton « Version/ » de Safari.
function isIphoneSafari() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  return (
    /iPhone|iPad/.test(ua) &&
    /Version\/[\d.]+.*Safari\//.test(ua) &&
    !/CriOS|FxiOS|EdgiOS|OPiOS|GSA|FBAN|FBAV|Instagram/.test(ua)
  );
}

const noSubscribe = () => () => {};

/** Preview page only: `?etat=preparing` shows the page at that point of the install. */
function previewStatus(kind: string | null): StatusResponse {
  const state: IosInstallState =
    kind === "ready"
      ? { kind, buildId: "preview" }
      : kind === "failed"
        ? { kind, message: "Apple n'a pas accepté l'enregistrement de ton iPhone. Réessaie dans quelques minutes." }
        : kind === "awaiting_udid" || kind === "preparing"
          ? { kind }
          : { kind: "not_started" };
  return { eligible: true, state, installUrl: kind === "ready" ? "#" : null };
}

/** Where the server is with this customer's iPhone app, refreshed while it moves. */
export function useIosInstall({ enabled, preview }: { enabled: boolean; preview: boolean }) {
  const searchParams = useSearchParams();
  const [fetched, setFetched] = useState<StatusResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const inSafari = useSyncExternalStore(noSubscribe, isIphoneSafari, () => false);
  const active = enabled && !preview;

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/ios/status", { cache: "no-store" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = (await response.json()) as StatusResponse;
      setFetched(data);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(() => void load(), 0);
    // Back from Settings, or the next day: the install has moved on meanwhile.
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [active, load]);

  const status = preview ? previewStatus(searchParams.get("etat")) : fetched;
  const kind = status?.eligible ? status.state.kind : null;

  useEffect(() => {
    if (!active || (kind !== "awaiting_udid" && kind !== "preparing")) return;
    const timer = window.setInterval(() => void load(), POLL_MS);
    return () => window.clearInterval(timer);
  }, [active, kind, load]);

  const callbackFailed = searchParams.get("etape") === "erreur";
  const eligible = status?.eligible;
  const error = status?.eligible && status.state.kind === "failed" ? status.state.message : undefined;

  // One event per step reached: shows where the iPhone install funnel leaks
  // (not eligible, wrong browser, stuck on the profile, build failures…).
  useEffect(() => {
    if (!enabled || eligible === undefined) return;
    track("iphone_install_state", {
      state: kind ?? "not_eligible",
      in_safari: inSafari,
      callback_failed: callbackFailed,
      error,
    });
  }, [enabled, eligible, kind, inSafari, callbackFailed, error]);

  /** Safari answers this address with the profile to install, and stays on the page. */
  const enroll = () => {
    track("iphone_install_enroll_clicked", { retry: kind === "failed" });
    if (preview) return;
    // A real page load: the route answers with a file, not a page.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = "/api/ios/enroll";
    window.setTimeout(() => void load(), 3000);
  };

  return { status, failed, inSafari, callbackFailed, enroll, reload: () => void load() };
}
