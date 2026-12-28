import { createAdminClient } from "@/lib/supabase/admin";
import { ACCOUNTS, gained, isEstimated, looksCut, type Account, type DailyGain, type Reading, type Video } from "./tiktok";

/** One row per video and per day: the last reading of the day. */
const SNAPSHOTS = "tiktok_video_snapshots";
/** Views gained by an account since its reading of the day before. */
const GAINS = "tiktok_daily_views";

type Row = {
  video_id: string;
  video_created_at: string | null;
  play_count: number;
  caption: string | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  taken_at: string | null;
};

function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

/** The last reading of an account, or the last one before a day. */
async function lastReading(account: Account, beforeDay?: string): Promise<Reading | null> {
  const db = createAdminClient();
  let last = db.from(SNAPSHOTS).select("snapshot_date").eq("account", account);
  if (beforeDay) last = last.lt("snapshot_date", beforeDay);
  const found = await last.order("snapshot_date", { ascending: false }).limit(1);
  check(found.error);
  const day = found.data?.[0]?.snapshot_date as string | undefined;
  if (!day) return null;

  const { data, error } = await db
    .from(SNAPSHOTS)
    .select("video_id, video_created_at, play_count, caption, likes, comments, shares, taken_at")
    .eq("account", account)
    .eq("snapshot_date", day)
    .order("video_id", { ascending: false })
    .limit(1000);
  check(error);
  const rows = (data ?? []) as Row[];
  const videos: Video[] = rows.map((r) => ({
    id: r.video_id,
    account,
    postedAt: r.video_created_at ? Date.parse(r.video_created_at) / 1000 : 0,
    caption: r.caption ?? "",
    views: r.play_count,
    likes: r.likes ?? 0,
    comments: r.comments ?? 0,
    shares: r.shares ?? 0,
  }));
  const at = rows.reduce<string | undefined>((max, r) => (r.taken_at && (!max || r.taken_at > max) ? r.taken_at : max), undefined);
  return { account, day, videos, at: at && new Date(at).toISOString() };
}

export async function lastReadings(): Promise<Reading[]> {
  const all = await Promise.all(ACCOUNTS.map((a) => lastReading(a)));
  return all.filter((r) => r != null);
}

export async function gainsSince(day: string): Promise<DailyGain[]> {
  const { data, error } = await createAdminClient().from(GAINS).select("day, account, views, videos_tracked").gte("day", day).order("day", { ascending: true }).limit(1000);
  check(error);
  return (data ?? []).map((r) => ({ day: r.day, account: r.account, views: r.views, estimated: isEstimated(r) }));
}

export async function saveReading(reading: Reading): Promise<"saved" | "cut"> {
  const db = createAdminClient();
  const { account, day, videos } = reading;
  const before = await lastReading(account, day);
  if (looksCut(reading, before)) return "cut";

  const snapshots = videos.map((v) => ({
    snapshot_date: day,
    account,
    video_id: v.id,
    video_created_at: new Date(v.postedAt * 1000).toISOString(),
    play_count: v.views,
    caption: v.caption,
    likes: v.likes,
    comments: v.comments,
    shares: v.shares,
    taken_at: new Date().toISOString(),
  }));
  check((await db.from(SNAPSHOTS).upsert(snapshots, { onConflict: "snapshot_date,video_id" })).error);
  if (before) {
    const gain = { day, account, views: gained(reading, before), previous_date: before.day, videos_tracked: videos.length };
    check((await db.from(GAINS).upsert(gain, { onConflict: "day,account" })).error);
  }
  return "saved";
}
