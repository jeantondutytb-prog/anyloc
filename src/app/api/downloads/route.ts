import { buildDownloadsResponse } from "@/lib/downloads-response";
import {
  getSubscriptionAccessForUser,
  requireAuthenticatedUser,
} from "@/lib/subscription";

export async function GET() {
  const { user, error } = await requireAuthenticatedUser();

  if (!user) {
    return Response.json({ error }, { status: 401 });
  }

  const access = await getSubscriptionAccessForUser(user.id, user.email);

  return Response.json(await buildDownloadsResponse(user, access));
}
