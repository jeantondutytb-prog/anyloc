import type { ReactNode } from "react";
import { signedPct } from "@/lib/admin/format";

/** Pieces shared by the pages of /admin: white cards on frosted glass, black for what is selected. */

export const card = "rounded-2xl border border-[#f1e0e7] bg-white";
export const list = "divide-y divide-[#f1e0e7]";

export function Screen({ children }: { children: ReactNode }) {
  return <main className="mx-auto max-w-5xl px-3 pt-6 md:px-10 md:pt-10">{children}</main>;
}

export function Title({ children }: { children: ReactNode }) {
  return <h1 className="px-1 text-[32px] font-medium leading-[1.1] tracking-[-0.025em] md:px-0 md:text-[42px]">{children}</h1>;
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
    <div role="group" aria-label={label} className={`flex rounded-xl border border-[#f1e0e7] bg-white p-1 ${wide ? "w-full md:w-fit" : "w-fit"}`}>
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          aria-pressed={value === o.key}
          aria-label={o.name}
          onClick={() => onChange(o.key)}
          className={`flex h-9 items-center justify-center whitespace-nowrap rounded-lg px-3 text-[13px] font-medium ${wide ? "flex-1 md:px-5" : ""} ${value === o.key ? "bg-[#cf2e6b] text-white" : "text-[#6f5a64] hover:text-[#23151c]"}`}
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
        {sub && <p className="truncate text-[13px] text-[#6f5a64]">{sub}</p>}
      </div>
      <div className="shrink-0 text-right">
        <p className="text-[14px] font-semibold tabular-nums">{value}</p>
        {side && <p className="text-[13px] tabular-nums text-[#6f5a64]">{side}</p>}
      </div>
    </div>
  );
}

/** Change since the period before. `good` is the direction that pleases. */
export function Trend({ now, before, good = "up" }: { now: number; before: number; good?: "up" | "down" }) {
  if (!before) return null;
  const change = now / before - 1;
  const flat = Math.abs(change) < 0.005;
  const color = flat ? "text-[#6f5a64]" : change > 0 === (good === "up") ? "text-[#1c7350]" : "text-[#b3382c]";
  return <span className={`whitespace-nowrap text-[13px] font-semibold tabular-nums ${color}`}>{flat ? "Stable" : signedPct(change)}</span>;
}

export function Failure({ what, why }: { what: string; why: string }) {
  return (
    <p role="alert" className="mt-3 rounded-2xl bg-[#fbe9e6] px-4 py-3 text-[14px] text-[#b3382c]">
      {what} : données indisponibles ({why})
    </p>
  );
}

export function Pending({ height }: { height: number }) {
  return <div className={`mt-3 animate-pulse motion-reduce:animate-none ${card}`} style={{ height }} aria-hidden />;
}

/** One cell of a grid of figures: two per line on a phone, four on a computer. */
export function Figure({ label, value, note, color = "" }: { label: string; value: string; note?: string; color?: string }) {
  return (
    <div className="min-w-0 border-[#f1e0e7] p-4 max-md:odd:border-r max-md:[&:nth-child(n+3)]:border-t md:border-l md:first:border-l-0">
      <p className="text-[13px] text-[#6f5a64]">{label}</p>
      <p className={`mt-1 text-[27px] font-medium leading-tight tracking-[-0.02em] tabular-nums ${color}`}>{value}</p>
      {note && <p className="mt-1 text-[13px] leading-snug text-[#6f5a64]">{note}</p>}
    </div>
  );
}
