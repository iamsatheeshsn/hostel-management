"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { Check, Loader2 } from "lucide-react";
import { FormAlert } from "@/components/ui/form";
import { MEAL_ICON } from "@/components/student/ui";
import { cn } from "@/lib/utils";
import { premarkAction } from "./actions";

/** Tomorrow's meals as toggle tiles: tap to switch a meal on or off, then save. */
export function PremarkForm({ meals, initial }: { meals: { code: string; name: string }[]; initial: Record<string, boolean> }) {
  const [state, action] = useActionState(premarkAction, null);
  const [on, setOn] = useState(initial);
  const count = meals.filter((m) => on[m.code]).length;
  return (
    <form action={action} className="space-y-3">
      <div className="grid grid-cols-2 gap-2.5">
        {meals.map((m) => {
          const Icon = MEAL_ICON[m.code];
          const active = !!on[m.code];
          return (
            <label
              key={m.code}
              className={cn(
                "relative flex cursor-pointer flex-col gap-3 rounded-[22px] p-3.5 transition active:scale-[0.97]",
                active ? "bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-md shadow-brand-600/30" : "bg-canvas text-muted ring-1 ring-line"
              )}
            >
              <input type="checkbox" name={m.code} checked={active} onChange={(e) => setOn((o) => ({ ...o, [m.code]: e.target.checked }))} className="sr-only" />
              <span className="flex items-center justify-between">
                <span className={cn("grid size-10 place-items-center rounded-2xl", active ? "bg-white/15" : "bg-white text-ink-400 ring-1 ring-line")}>
                  <Icon className="size-5" />
                </span>
                {/* switch */}
                <span className={cn("relative h-6 w-10 shrink-0 rounded-full transition-colors", active ? "bg-saffron-400" : "bg-line-strong")}>
                  <span className={cn("absolute top-0.5 grid size-5 place-items-center rounded-full bg-white shadow transition-all", active ? "left-[18px]" : "left-0.5")}>
                    {active && <Check className="size-3 text-brand-700" strokeWidth={3.5} />}
                  </span>
                </span>
              </span>
              <span className="leading-tight">
                <span className={cn("block text-[14px] font-semibold", active ? "text-white" : "text-body")}>{m.name.replace("Evening ", "")}</span>
                <span className={cn("text-[11.5px] font-medium", active ? "text-white/75" : "text-muted")}>{active ? "I'll eat" : "Skipping"}</span>
              </span>
            </label>
          );
        })}
      </div>
      <FormAlert state={state} />
      <SaveButton count={count} />
    </form>
  );
}

function SaveButton({ count }: { count: number }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-ink-900 text-[15px] font-bold text-white shadow-md shadow-ink-950/20 transition active:scale-[0.98] disabled:opacity-70"
    >
      {pending ? <Loader2 className="size-4 animate-spin" /> : null}
      {pending ? "Saving…" : `Save ${count} meal${count === 1 ? "" : "s"} for tomorrow`}
    </button>
  );
}
