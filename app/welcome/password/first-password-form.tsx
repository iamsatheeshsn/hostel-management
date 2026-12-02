"use client";

import { useActionState, useState } from "react";
import { Check, Eye, EyeOff, LockKeyhole } from "lucide-react";
import { cn } from "@/lib/utils";
import { FormAlert } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { firstPasswordAction } from "./actions";

/** New password + confirm, with a show/hide toggle and live checks for the two rules. */
export function FirstPasswordForm({ next }: { next?: string }) {
  const [state, action] = useActionState(firstPasswordAction, null);
  const [show, setShow] = useState(false);
  const [value, setValue] = useState("");
  const rules = [
    { ok: value.length >= 8, label: "At least 8 characters" },
    { ok: /[A-Za-z]/.test(value) && /\d/.test(value), label: "A letter and a number" },
  ];
  const e = state?.errors ?? {};
  const field = (invalid: boolean) =>
    cn(
      "h-12 w-full rounded-2xl border bg-white pl-11 pr-12 text-[15px] text-body outline-none transition placeholder:text-ink-300 focus:border-brand-400 focus:ring-4 focus:ring-brand-500/15",
      invalid ? "border-rose-300" : "border-line"
    );
  return (
    <form action={action} className="space-y-4">
      <FormAlert state={state} />
      <input type="hidden" name="next" value={next ?? ""} />
      <div>
        <label htmlFor="fp-new" className="mb-1.5 block text-[13px] font-semibold text-body">
          New password
        </label>
        <div className="relative">
          <LockKeyhole className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-ink-300" />
          <input
            id="fp-new"
            name="new"
            type={show ? "text" : "password"}
            autoComplete="new-password"
            autoFocus
            value={value}
            onChange={(ev) => setValue(ev.target.value)}
            className={field(!!e.new)}
          />
          <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-2 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-xl text-ink-400 hover:text-body">
            {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
          </button>
        </div>
        {e.new && <p className="mt-1.5 text-xs font-medium text-rose-600">{e.new}</p>}
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
          {rules.map((r) => (
            <li key={r.label} className={cn("flex items-center gap-1.5 text-xs font-medium", r.ok ? "text-emerald-600" : "text-muted")}>
              <span className={cn("grid size-4 place-items-center rounded-full", r.ok ? "bg-emerald-500 text-white" : "bg-canvas ring-1 ring-line")}>{r.ok && <Check className="size-3" strokeWidth={3} />}</span>
              {r.label}
            </li>
          ))}
        </ul>
      </div>
      <div>
        <label htmlFor="fp-confirm" className="mb-1.5 block text-[13px] font-semibold text-body">
          Type it again
        </label>
        <div className="relative">
          <LockKeyhole className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-ink-300" />
          <input id="fp-confirm" name="confirm" type={show ? "text" : "password"} autoComplete="new-password" className={field(!!e.confirm)} />
        </div>
        {e.confirm && <p className="mt-1.5 text-xs font-medium text-rose-600">{e.confirm}</p>}
      </div>
      <SubmitButton pendingText="Saving…" className="h-12 w-full rounded-2xl text-[15px]">
        Save and continue
      </SubmitButton>
    </form>
  );
}
