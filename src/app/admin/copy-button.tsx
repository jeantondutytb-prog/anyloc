"use client";

import { useState } from "react";

export function CopyButton({ text, children }: { text: string; children: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  return (
    <button
      type="button"
      onClick={() =>
        navigator.clipboard.writeText(text).then(
          () => setState("copied"),
          () => setState("failed"),
        )
      }
      className="h-12 w-full rounded-lg bg-[#5a45df] text-[15px] font-medium text-white"
    >
      {state === "copied" ? "Copié" : state === "failed" ? "Copie refusée par le navigateur" : children}
    </button>
  );
}
