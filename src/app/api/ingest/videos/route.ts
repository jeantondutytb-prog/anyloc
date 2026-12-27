import { timingSafeEqual } from "node:crypto";
import { parsePush, readingDay } from "@/lib/admin/tiktok";
import { saveReading } from "@/lib/admin/tiktok-store";

export const maxDuration = 60;

/** scripts/tiktok-views/track.py calls with `Authorization: Bearer $HQ_INGEST_TOKEN`. */
function isAuthorized(request: Request) {
  const secret = process.env.HQ_INGEST_TOKEN;
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(request.headers.get("authorization") ?? "");
  return expected.length === received.length && timingSafeEqual(expected, received);
}

/** The views of every video, read on the Mac: TikTok does not answer to servers. */
export async function POST(request: Request) {
  if (!isAuthorized(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const accounts = parsePush(await request.json().catch(() => null));
  if (!accounts?.length) return Response.json({ error: "No account to save" }, { status: 400 });

  const day = readingDay(new Date());
  try {
    const results = await Promise.all(accounts.map(async ({ account, videos }) => [account, await saveReading({ account, day, videos })] as const));
    return Response.json({ day, accounts: Object.fromEntries(results) });
  } catch (error) {
    console.error("ingest: tiktok", error);
    return Response.json({ error: "Not saved" }, { status: 500 });
  }
}
