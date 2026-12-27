-- What /admin shows of each TikTok video, next to its views. The table is still empty.
alter table public.tiktok_video_snapshots
  add column if not exists caption text,
  add column if not exists likes bigint,
  add column if not exists comments bigint,
  add column if not exists shares bigint;
