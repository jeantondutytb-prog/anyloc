import { RefreshCw } from "lucide-react";
import { PERIODS, type PeriodKey } from "@/lib/admin/periods";
import { Choice } from "./ui";

export function Periods({ value, onChange, onReload, only }: { value: PeriodKey; onChange: (period: PeriodKey) => void; onReload: () => void; only?: PeriodKey[] }) {
  return (
    <div className="mt-4">
      <Choice wide label="Période" options={PERIODS.filter((p) => !only || only.includes(p.key))} value={value} onChange={onChange}>
        <button type="button" onClick={onReload} aria-label="Actualiser" className="flex h-9 w-11 items-center justify-center rounded-full text-[#a5a2bd] hover:text-white">
          <RefreshCw className="size-4" aria-hidden />
        </button>
      </Choice>
    </div>
  );
}
