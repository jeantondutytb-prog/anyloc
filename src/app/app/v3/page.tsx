import {
  remoteMetadata,
  remoteViewport,
  renderRemotePage,
  type RemotePageSearchParams,
} from "../remote-page";

export const metadata = remoteMetadata;
export const viewport = remoteViewport;

// Filming version: no loading and a one-tap "Mes lieux" list, for the TikTok test.
export default function RemoteAppInstantPage({
  searchParams,
}: {
  searchParams: RemotePageSearchParams;
}) {
  return renderRemotePage({
    searchParams,
    path: "/app/v3",
    showcaseSpeed: "instant",
  });
}
