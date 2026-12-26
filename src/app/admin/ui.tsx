import type { ReactNode } from "react";
import { signedPct } from "@/lib/admin/format";

/** Pieces shared by the pages of /admin: dark cards, violet for what is selected. */

export const card = "rounded-[20px] border border-[#211f36] bg-[#12111f]";
export const list = "divide-y divide-[#211f36]";

export function Screen({ children }: { children: ReactNode }) {
  return <main className="mx-auto max-w-5xl px-4 pt-6 md:px-6 md:pt-8">{children}</main>;
}

export function Title({ children }: { children: ReactNode }) {
  return <h1 className="text-[27px] font-bold tracking-tight">{children}</h1>;
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={`mt-3 px-4 pb-1 pt-4 ${card}`}>
      <h2 className="mb-1 text-[16px] font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** Pills in a rounded bar, one lit. */
export function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
  children,
  wide,
}: {
  label: string;
  options: readonly { key: T; label: ReactNode; name?: string }[];
  value: T;
  onChange: (key: T) => void;
  children?: ReactNode;
  wide?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className={`flex rounded-full border border-[#211f36] bg-[#12111f] p-1 ${wide ? "w-full md:w-fit" : "w-fit"}`}>
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          aria-pressed={value === o.key}
          aria-label={o.name}
          onClick={() => onChange(o.key)}
          className={`flex h-9 items-center justify-center whitespace-nowrap rounded-full px-3 text-[13px] font-medium ${wide ? "flex-1 md:px-5" : ""} ${value === o.key ? "bg-[#5a45df] text-white" : "text-[#a5a2bd] hover:text-white"}`}
        >
          {o.label}
        </button>
      ))}
      {children}
    </div>
  );
}

export function Row({ label, sub, value, side }: { label: ReactNode; sub?: ReactNode; value: ReactNode; side?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className="truncate text-[14px]">{label}</p>
        {sub && <p className="truncate text-[13px] text-[#a5a2bd]">{sub}</p>}
      </div>
      <div className="shrink-0 text-right">
        <p className="text-[14px] font-semibold tabular-nums">{value}</p>
        {side && <p className="text-[13px] tabular-nums text-[#a5a2bd]">{side}</p>}
      </div>
    </div>
  );
}

/** Change since the period before. `good` is the direction that pleases. */
export function Trend({ now, before, good = "up" }: { now: number; before: number; good?: "up" | "down" }) {
  if (!before) return null;
  const change = now / before - 1;
  const flat = Math.abs(change) < 0.005;
  const color = flat ? "bg-[#1f1d33] text-[#a5a2bd]" : change > 0 === (good === "up") ? "bg-[#12302a] text-[#5fdca6]" : "bg-[#361a2a] text-[#ff8fa3]";
  return <span className={`inline-block rounded-full px-2.5 py-1 text-[12px] font-semibold tabular-nums ${color}`}>{flat ? "Stable" : signedPct(change)}</span>;
}

export function Failure({ what, why }: { what: string; why: string }) {
  return (
    <p role="alert" className="mt-3 rounded-[20px] bg-[#361a2a] px-4 py-3 text-[14px] text-[#ffb3c0]">
      {what} : données indisponibles ({why})
    </p>
  );
}

export function Pending({ height }: { height: number }) {
  return <div className={`mt-3 animate-pulse motion-reduce:animate-none ${card}`} style={{ height }} aria-hidden />;
}
