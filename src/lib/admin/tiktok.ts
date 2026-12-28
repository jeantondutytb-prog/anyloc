// TikTok videos: what scripts/tiktok-views/track.py sends, and what /admin shows of it.

import { daysOf, parisDay, type Range } from "./periods";

export const ACCOUNTS = ["kyliantropa", "tristanpauki", "mariusgreto", "gabrielhelau", "annadbpljux", "camilyhd337", "anaisuxfzsv"] as const;
export type Account = (typeof ACCOUNTS)[number];

/** `postedAt` in seconds. */
export type Video = { id: string; account: Account; postedAt: number; caption: string; views: number; likes: number; comments: number; shares: number };
/** One account as read on one Paris day. */
export type Reading = { account: Account; day: string; videos: Video[]; /** When it was read, ISO. */ at?: string };
export type DailyGain = { day: string; account: string; views: number; /** Shared out between two far readings, not read that day. */ estimated?: boolean };

/** The last day read by HQ, the dashboard before /admin. Its history was brought back with no videos counted. */
const HQ_LAST_DAY = "2026-12-04";
/**
 * Nothing was read from then until Anyloc's own readings (28 December 2026). The views of these days are the
 * difference between the two, shared out by day: the total is real, the split is not.
 */
export const isEstimated = (row: { day: string; videos_tracked: number }) => row.videos_tracked === 0 && row.day > HQ_LAST_DAY;

const count = (value: unknown) => (typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : 0);

/** The body sent by track.py, as yt-dlp names things. A video without a date or views is left out: it is not a video at 0. */
export function parsePush(body: unknown): { account: Account; videos: Video[] }[] | null {
  const accounts = (body as { accounts?: unknown } | null)?.accounts;
  if (!accounts || typeof accounts !== "object") return null;
  return ACCOUNTS.flatMap((account) => {
    const raw = (accounts as Record<string, unknown>)[account];
    if (!Array.isArray(raw)) return [];
    const videos = new Map<string, Video>();
    for (const v of raw.slice(0, 1000) as Record<string, unknown>[]) {
      if (!v || !/^\d{5,25}$/.test(String(v.id)) || !count(v.timestamp) || typeof v.view_count !== "number") continue;
      videos.set(String(v.id), {
        id: String(v.id),
        account,
        postedAt: count(v.timestamp),
        caption: typeof v.title === "string" ? v.title.trim().slice(0, 300) : "",
        views: count(v.view_count),
        likes: count(v.like_count),
        comments: count(v.comment_count),
        shares: count(v.repost_count),
      });
    }
    return videos.size ? [{ account, videos: [...videos.values()] }] : [];
  });
}

/** A reading belongs to the day that just ended when it is taken right after midnight. */
export const readingDay = (now: Date) => parisDay(new Date(now.getTime() - 3_600_000));

const total = (videos: { views: number }[]) => videos.reduce((sum, v) => sum + v.views, 0);

/**
 * TikTok sometimes gives a cut list: the views collapse, then all come back the next day.
 * A real drop (videos deleted) is accepted once the last good reading is 3 days old.
 */
export const looksCut = (now: Reading, before: Reading | null) =>
  before != null && total(now.videos) < 0.9 * total(before.videos) && Date.parse(now.day) - Date.parse(before.day) < 3 * 86_400_000;

/** Views gained since the reading before. An old video that was missing from it is not a gain. */
export function gained(now: Reading, before: Reading): number {
  const known = new Map(before.videos.map((v) => [v.id, v.views]));
  return now.videos.reduce((sum, v) => {
    const old = known.get(v.id) ?? (parisDay(new Date(v.postedAt * 1000)) >= before.day ? 0 : v.views);
    return sum + Math.max(0, v.views - old);
  }, 0);
}

export function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Under this many videos, an account has no usual score yet. */
const MIN_VIDEOS = 5;
/** From this many times the usual score of its account, a video is a hit. */
export const HIT = 5;

export type ShownVideo = Video & { times: number | null };

/** The videos posted in the period, with their views up to now. */
export function buildTikTok(readings: Reading[], gains: DailyGain[], range: Range) {
  const posted = (v: Video) => v.postedAt >= range.start && v.postedAt < range.end;
  const accounts = readings
    .map(({ account, day, videos }) => {
      const mine = videos.filter(posted);
      const usual = videos.length >= MIN_VIDEOS ? median(videos.map((v) => v.views)) : 0;
      return { account, day, posted: mine.length, views: total(mine), median: median(mine.map((v) => v.views)), usual, videos: mine };
    })
    .sort((a, b) => b.views - a.views);
  const videos: ShownVideo[] = accounts
    .flatMap((a) => a.videos.map((v) => ({ ...v, times: a.usual > 0 ? v.views / a.usual : null })))
    .sort((a, b) => b.views - a.views);

  const days = daysOf(range);
  const byDay = new Map<string, number>();
  for (const v of videos) {
    const day = parisDay(new Date(v.postedAt * 1000));
    byDay.set(day, (byDay.get(day) ?? 0) + v.views);
  }
  const inRange = gains.filter((g) => g.day >= days[0] && g.day <= days.at(-1)!);
  const gainedOn = new Map<string, number>();
  const gainedBy = new Map<string, number>();
  for (const g of inRange) {
    gainedOn.set(g.day, (gainedOn.get(g.day) ?? 0) + g.views);
    gainedBy.set(g.account, (gainedBy.get(g.account) ?? 0) + g.views);
  }
  const guessed = new Set(inRange.filter((g) => g.estimated).map((g) => g.day));
  const isGuessed = (day: string) => guessed.has(day);
  const first = inRange.reduce<string | null>((min, g) => (min == null || g.day < min ? g.day : min), null);
  return {
    start: range.start,
    views: total(videos),
    median: median(videos.map((v) => v.views)),
    line: days.map((day) => byDay.get(day) ?? 0),
    gained: first == null ? null : inRange.reduce((sum, g) => sum + g.views, 0),
    /** Views gained each day, old videos included. Null: nothing was read that day. */
    gainedLine: days.map((day) => gainedOn.get(day) ?? null),
    /** The first and last day, by index, whose views are estimated. */
    estimated: guessed.size ? { from: days.findIndex(isGuessed), to: days.findLastIndex(isGuessed) } : null,
    /** Views gained by each account, the best first. */
    gainedBy: [...gainedBy].map(([account, views]) => ({ account, views })).sort((a, b) => b.views - a.views),
    readAt: readings.reduce<string | null>((max, r) => (r.at && (max == null || r.at > max) ? r.at : max), null),
    /** First day counted, when the readings started after the period did. */
    gainedSince: first != null && first > days[0] ? first : null,
    lastDay: readings.reduce<string | null>((max, r) => (max == null || r.day > max ? r.day : max), null),
    accounts: accounts.map(({ account, day, posted: number, views, median: middle }) => ({ account, day, posted: number, views, median: middle })),
    missing: ACCOUNTS.filter((a) => !readings.some((r) => r.account === a)),
    videos,
  };
}
export type TikTok = ReturnType<typeof buildTikTok>;
