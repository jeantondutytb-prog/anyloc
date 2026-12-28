import { RefreshCw } from "lucide-react";
import { PERIODS, type PeriodKey } from "@/lib/admin/periods";
import { Choice } from "./ui";

export function Periods({ value, onChange, onReload, loading, only }: { value: PeriodKey; onChange: (period: PeriodKey) => void; onReload: () => void; loading?: boolean; only?: PeriodKey[] }) {
  return (
    <div className="mt-4 md:mt-0">
      <Choice wide label="Période" options={PERIODS.filter((p) => !only || only.includes(p.key))} value={value} onChange={onChange}>
        <button type="button" onClick={onReload} aria-label="Actualiser" className="flex h-9 w-11 items-center justify-center rounded-full text-[#6f5a64] hover:text-[#23151c]">
          <RefreshCw className={`size-4 ${loading ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden />
        </button>
      </Choice>
    </div>
  );
}
