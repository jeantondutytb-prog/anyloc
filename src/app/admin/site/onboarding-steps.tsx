"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { Details } from "@/lib/admin/data";
import { dayAt, int, pct } from "@/lib/admin/format";

type Line = { key: string; label: string; people: number; left: number };

/** People on each screen and how many stop there. The quiz is one line, opened on demand. */
export function OnboardingSteps({ data }: { data: Details["onboarding"] }) {
  const [open, setOpen] = useState(false);
  const { screens, worst, visitors, since } = data;
  const top = screens[0].people;
  const quiz = screens.filter((s) => s.part === "quiz");
  const whole: Line = { key: "quiz", label: `Quiz, ${quiz.length} écrans`, people: quiz[0].people, left: quiz.reduce((sum, s) => sum + s.left, 0) };
  const line = (s: Line) => <Step key={s.key} step={s} top={top} worst={s.key === worst?.key} />;

  return (
    <>
      <p className="text-[14px] leading-snug text-[#6f5a64]">
        {since ? `Depuis le ${dayAt(since, 0)}, ` : ""}
        {int(top)} visiteurs sur {int(visitors)} le commencent.
        {worst && (
          <>
            {" "}
            L&apos;écran qui en perd le plus : <span className="font-medium text-[#23151c]">{worst.label}</span>, {int(worst.left)} sur {int(worst.people)} s&apos;y arrêtent.
          </>
        )}
      </p>
      <ol className="mb-4 mt-4 space-y-3.5">
        {screens.filter((s) => s.part === "start").map(line)}
        <li>
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="block w-full text-left">
            <Bar step={whole} top={top} worst={!open && quiz.some((s) => s.key === worst?.key)} open={open} />
          </button>
          {open && <ol className="mt-3.5 space-y-3.5 border-l-2 border-[#f5c6d8] pl-4">{quiz.map(line)}</ol>}
        </li>
        {screens.filter((s) => s.part === "end").map(line)}
      </ol>
    </>
  );
}

function Step(props: { step: Line; top: number; worst: boolean }) {
  return (
    <li>
      <Bar {...props} />
    </li>
  );
}

function Bar({ step, top, worst, open }: { step: Line; top: number; worst: boolean; open?: boolean }) {
  return (
    <>
      <span className="flex items-baseline gap-3 text-[15px]">
        <span className="flex min-w-0 flex-1 items-center gap-1.5">
          <span className="truncate">{step.label}</span>
          {open !== undefined && <ChevronDown aria-hidden className={`size-4 shrink-0 text-[#b3245b] ${open ? "rotate-180" : ""}`} />}
        </span>
        {step.left > 0 && (
          <span className={`whitespace-nowrap text-[13px] tabular-nums ${worst ? "font-medium text-[#b3382c]" : "text-[#6f5a64]"}`}>
            {int(step.left)} {step.left > 1 ? "partent" : "part"}
            {step.left / step.people >= 0.005 && ` (${pct(step.left / step.people)})`}
          </span>
        )}
        <span className="w-12 text-right font-semibold tabular-nums">{int(step.people)}</span>
      </span>
      <span className="mt-1.5 block h-1.5 rounded-full bg-[#f6e9ee]">
        <span className="block h-full rounded-full bg-[#d63a76]" style={{ width: `${(step.people / top) * 100}%` }} />
      </span>
    </>
  );
}
