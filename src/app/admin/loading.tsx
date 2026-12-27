import { Pending, PendingFigures, Screen } from "./ui";

/** Shown at once on a click, while the server checks the admin. */
export default function Loading() {
  return (
    <Screen>
      <div className="h-[35px] w-40 animate-pulse rounded-lg bg-[#f1dce4] motion-reduce:animate-none md:h-[46px]" aria-hidden />
      <div className="mt-3 h-5 w-64 animate-pulse rounded bg-[#f6e9ee] motion-reduce:animate-none" aria-hidden />
      <Pending height={46} />
      <PendingFigures />
      <Pending height={380} />
    </Screen>
  );
}
