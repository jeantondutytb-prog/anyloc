import { getAuthenticatedUser, isAdminEmail } from "@/lib/subscription";
import {
  getPeriodRange,
  fetchStripeMetrics,
  fetchSupabaseMetrics,
  fetchPostHogMetrics,
  type AdminMetrics,
} from "@/lib/admin-metrics";

const VALID_PERIODS = new Set(["today", "yesterday", "week", "30d", "90d"]);

export async function GET(request: Request) {
  const user = await getAuthenticatedUser();
  if (
    !user ||
    !user.email_confirmed_at ||
    !isAdminEmail(user.email)
  ) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const period = url.searchParams.get("period") ?? "today";

  if (!VALID_PERIODS.has(period)) {
    return Response.json({ error: "Invalid period" }, { status: 400 });
  }

  const { from, to } = getPeriodRange(period);

  const [stripeData, supabaseData, posthogData] = await Promise.all([
    fetchStripeMetrics(from, to),
    fetchSupabaseMetrics(from),
    fetchPostHogMetrics(from, to),
  ]);

  const metrics: AdminMetrics = {
    period,
    ...stripeData,
    ...supabaseData,
    ...posthogData,
  };

  return Response.json(metrics, {
    headers: { "Cache-Control": "private, max-age=60" },
  });
}
