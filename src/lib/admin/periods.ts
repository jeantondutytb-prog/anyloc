/** Periods of /admin, in Paris days. Bounds are in seconds, the end excluded. */

export type Range = { start: number; end: number };

/** `ago`: how many days before today the period ends. */
export const PERIODS = [
  { key: "today", label: "Auj.", days: 1, ago: 0 },
  { key: "yesterday", label: "Hier", days: 1, ago: 1 },
  { key: "7d", label: "7 j", days: 7, ago: 0 },
  { key: "30d", label: "30 j", days: 30, ago: 0 },
  { key: "90d", label: "90 j", days: 90, ago: 0 },
] as const;

export type PeriodKey = (typeof PERIODS)[number]["key"];

export const isPeriodKey = (value: string): value is PeriodKey => PERIODS.some((p) => p.key === value);

const PARIS_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" });
const PARIS_HOUR = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hour12: false });

/** AAAA-MM-JJ in Paris. */
export const parisDay = (at: Date) => PARIS_DAY.format(at);

const shiftDay = (day: string, by: number) => {
  const at = new Date(`${day}T12:00:00Z`);
  at.setUTCDate(at.getUTCDate() + by);
  return at.toISOString().slice(0, 10);
};

/** Paris midnight of a day, in seconds: 22:00 or 23:00 UTC the day before. */
function midnight(day: string): number {
  const utc = Date.parse(`${day}T00:00:00Z`);
  const summer = new Date(utc - 2 * 3_600_000);
  return (PARIS_HOUR.format(summer) === "00" ? summer.getTime() : utc - 3_600_000) / 1000;
}

/** A period, moved back by a number of its own lengths. While today is in it, it stops at the current time of day. */
function rangeOf(period: PeriodKey, now: Date, back: 0 | 1): Range {
  const { days, ago } = PERIODS.find((p) => p.key === period)!;
  const today = parisDay(now);
  const last = shiftDay(today, -ago - back * days);
  const end = ago ? midnight(shiftDay(last, 1)) : midnight(last) + Math.floor(now.getTime() / 1000) - midnight(today);
  return { start: midnight(shiftDay(last, 1 - days)), end };
}

/** "7 j" is today and the 6 days before, whatever the day of the week. */
export const periodRange = (period: PeriodKey, now: Date) => rangeOf(period, now, 0);

/** Same number of days just before, up to the same time of day. */
export const previousRange = (period: PeriodKey, now: Date) => rangeOf(period, now, 1);

export const isOneDay = (period: PeriodKey) => period === "today" || period === "yesterday";

/** Hour of the day in Paris, 0 to 23. */
export const parisHour = (at: Date) => Number(PARIS_HOUR.format(at)) % 24;

/** Every Paris day of a range, so that a day without anything shows as 0. */
export function daysOf(range: Range): string[] {
  const last = parisDay(new Date((range.end - 1) * 1000));
  const days = [parisDay(new Date(range.start * 1000))];
  while (days.at(-1)! < last) days.push(shiftDay(days.at(-1)!, 1));
  return days;
}
