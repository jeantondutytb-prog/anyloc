import assert from "node:assert/strict";
import { test } from "node:test";
import { buildTikTok, gained, isEstimated, looksCut, median, parsePush, readingDay, type Reading, type Video } from "./tiktok";

const at = (iso: string) => Date.parse(iso) / 1000;
const video = (id: string, views: number, posted = "2026-12-20T12:00:00Z"): Video => ({ id, account: "kyliantropa", postedAt: at(posted), caption: "", views, likes: 0, comments: 0, shares: 0 });
const reading = (day: string, videos: Video[]): Reading => ({ account: "kyliantropa", day, videos });
const WEEK = { start: at("2026-12-20T23:00:00Z"), end: at("2026-12-27T11:00:00Z") };

test("what track.py sends: known accounts, whole videos", () => {
  const ok = { id: "7723657964078370087", timestamp: 1798304266, view_count: 745, like_count: 11, comment_count: null, repost_count: 2, title: " Salut " };
  const parsed = parsePush({ accounts: { kyliantropa: [ok, ok, { ...ok, id: "../x" }, { ...ok, id: "77777", view_count: null }, null], inconnu: [ok], mariusgreto: [] }, failed: [] });
  assert.equal(parsed?.length, 1);
  assert.deepEqual(parsed![0].videos, [{ id: ok.id, account: "kyliantropa", postedAt: 1798304266, caption: "Salut", views: 745, likes: 11, comments: 0, shares: 2 }]);
  assert.equal(parsePush(null), null);
  assert.equal(parsePush([]), null);
});

test("a reading at midnight belongs to the day that ends", () => {
  assert.equal(readingDay(new Date("2026-12-26T23:01:00Z")), "2026-12-26");
  assert.equal(readingDay(new Date("2026-12-27T08:00:00Z")), "2026-12-27");
});

test("views gained: new video whole, old video that reappears not counted, no negative", () => {
  const before = reading("2026-12-26", [video("1", 100), video("2", 50)]);
  const now = reading("2026-12-27", [video("1", 130), video("2", 40), video("3", 20, "2026-12-27T08:00:00Z"), video("4", 9000, "2026-11-01T08:00:00Z")]);
  assert.equal(gained(now, before), 50);
});

test("a cut list is refused, unless it lasts", () => {
  const before = reading("2026-12-26", [video("1", 100)]);
  assert.equal(looksCut(reading("2026-12-27", [video("1", 80)]), before), true);
  assert.equal(looksCut(reading("2026-12-27", [video("1", 95)]), before), false);
  assert.equal(looksCut(reading("2026-12-29", [video("1", 80)]), before), false);
  assert.equal(looksCut(reading("2026-12-27", [video("1", 80)]), null), false);
});

test("the screen: videos of the period, usual score of the account, readings started late", () => {
  const old = [1, 2, 3, 4].map((n) => video(`1${n}`, 100, "2026-11-01T12:00:00Z"));
  const hit = video("21", 1000, "2026-12-22T12:00:00Z");
  const data = buildTikTok([reading("2026-12-27", [...old, hit])], [{ day: "2026-12-26", account: "kyliantropa", views: 5 }, { day: "2026-12-01", account: "kyliantropa", views: 99 }], WEEK);
  assert.equal(data.views, 1000);
  assert.deepEqual(data.line, [0, 1000, 0, 0, 0, 0, 0]);
  assert.equal(data.videos[0].times, 10);
  assert.deepEqual([data.gained, data.gainedSince, data.missing.length], [5, "2026-12-26", 6]);
  assert.deepEqual(data.gainedLine, [null, null, null, null, null, 5, null]);
  assert.deepEqual(data.gainedBy, [{ account: "kyliantropa", views: 5 }]);
  const none = buildTikTok([], [], WEEK);
  assert.deepEqual([none.gained, none.lastDay, none.median], [null, null, 0]);
});

test("estimated days: only the rows from HQ that no reading stands behind", () => {
  assert.equal(isEstimated({ day: "2026-12-04", videos_tracked: 0 }), false);
  assert.equal(isEstimated({ day: "2026-12-05", videos_tracked: 0 }), true);
  assert.equal(isEstimated({ day: "2026-12-27", videos_tracked: 0 }), true);
  assert.equal(isEstimated({ day: "2026-12-28", videos_tracked: 94 }), false);

  const row = (day: string, estimated: boolean) => ({ day, account: "kyliantropa", views: 5, estimated });
  assert.deepEqual(buildTikTok([], [row("2026-12-22", true), row("2026-12-23", true), row("2026-12-24", false)], WEEK).estimated, { from: 1, to: 2 });
  assert.equal(buildTikTok([], [row("2026-12-24", false)], WEEK).estimated, null);
});

test("median", () => {
  assert.equal(median([5, 1, 3]), 3);
  assert.equal(median([4, 1, 3, 2]), 2.5);
});
