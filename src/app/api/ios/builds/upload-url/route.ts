import { isBuildCallbackAuthorized } from "@/lib/ios-adhoc/callback-auth";
import { createIpaUploadUrl } from "@/lib/ios-adhoc/ipa-storage";
import { getBuild } from "@/lib/ios-adhoc/store";

const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// Called by the re-sign workflow, right before it sends the signed app.
export async function POST(request: Request) {
  if (!isBuildCallbackAuthorized(request)) {
    return Response.json({ error: "Non autorisé." }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const buildId = typeof body?.buildId === "string" && UUID_RE.test(body.buildId) ? body.buildId : null;
  if (!buildId) {
    return Response.json({ error: "buildId manquant." }, { status: 400 });
  }
  // Only a build still waiting for its result gets a file.
  if ((await getBuild(buildId))?.status !== "queued") {
    return Response.json({ error: "Build inconnu ou déjà terminé." }, { status: 409 });
  }

  return Response.json({ url: await createIpaUploadUrl(buildId) });
}
