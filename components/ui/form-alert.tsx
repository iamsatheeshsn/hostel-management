"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { fieldLabel, focusField } from "@/lib/field-messages";

type State = { ok?: boolean; message?: string; errors?: Record<string, string> } | null | undefined;

const humanize = (key: string) => key.replace(/[_-]+/g, " ").replace(/^./, (c) => c.toUpperCase());

/**
 * The message at the top of a form after it is sent.
 * Errors: a red card that says how many things need fixing and lists them (tap one to jump to it);
 * the page scrolls to the first problem. Success: a green card.
 */
export function FormAlert({ state, className }: { state: State; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [closed, setClosed] = useState<State>(null);
  const [labels, setLabels] = useState<Record<string, string>>({});

  const errors = Object.entries(state?.errors ?? {}).filter(([, v]) => v);
  const isError = !!state && !state.ok && (!!state.message || errors.length > 0);
  const show = !!state && (!!state.message || errors.length > 0) && closed !== state;

  // Find each field's real label, and take the person to the first problem
  useEffect(() => {
    if (!state || state.ok || !ref.current) return;
    const form = ref.current.closest("form");
    const next: Record<string, string> = {};
    for (const [key] of Object.entries(state.errors ?? {})) {
      const el = form?.querySelector<HTMLElement>(`[name="${CSS.escape(key)}"]`);
      next[key] = (el && fieldLabel(el)) || humanize(key);
    }
    setLabels(next);

    const first = form?.querySelector<HTMLElement>('[data-invalid="true"] :is(input,select,textarea), [aria-invalid="true"]');
    const box = ref.current.getBoundingClientRect();
    if (first) focusField(first);
    else if (box.top < 0 || box.bottom > window.innerHeight) ref.current.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [state]);

  if (!show) return null;

  const count = errors.length;
  const title = state!.message || (count === 1 ? "Please fix 1 thing below" : `Please fix ${count} things below`);
  const list = isError && (count > 1 || (count === 1 && !!state!.message));

  return (
    <div
      ref={ref}
      role={isError ? "alert" : "status"}
      className={cn(
        "form-alert relative flex gap-3 overflow-hidden rounded-2xl p-3.5 pr-10 text-sm ring-1",
        isError ? "bg-gradient-to-br from-rose-50 to-white text-rose-900 ring-rose-200" : "bg-gradient-to-br from-brand-50 to-white text-brand-900 ring-brand-200",
        className
      )}
    >
      <span className={cn("absolute inset-y-0 left-0 w-1", isError ? "bg-rose-500" : "bg-brand-500")} aria-hidden />
      <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", isError ? "bg-rose-100 text-rose-600" : "bg-brand-100 text-brand-700")}>
        {isError ? <AlertTriangle className="size-[18px]" /> : <CheckCircle2 className="size-[18px]" />}
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="font-semibold leading-snug">{title}</p>
        {isError && count > 0 && !list && <p className="mt-0.5 text-[13px] text-rose-700/90">{errors[0][1]}</p>}
        {list && (
          <ul className="mt-2 space-y-1">
            {errors.slice(0, 6).map(([key, msg]) => (
              <li key={key}>
                <button
                  type="button"
                  onClick={() => {
                    const el = ref.current?.closest("form")?.querySelector<HTMLElement>(`[name="${CSS.escape(key)}"]`);
                    if (el) focusField(el);
                  }}
                  className="group flex w-full items-start gap-2 rounded-lg px-1.5 py-1 text-left text-[13px] transition hover:bg-rose-100/70"
                >
                  <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-rose-400" />
                  <span className="min-w-0 flex-1">
                    <b className="font-semibold text-rose-900">{labels[key] ?? humanize(key)}:</b> <span className="text-rose-700">{msg}</span>
                  </span>
                  <ChevronRight className="mt-0.5 size-3.5 shrink-0 text-rose-400 opacity-0 transition group-hover:opacity-100" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <button
        type="button"
        onClick={() => setClosed(state)}
        aria-label="Dismiss message"
        className={cn("absolute right-2 top-2 grid size-7 place-items-center rounded-lg transition", isError ? "text-rose-400 hover:bg-rose-100 hover:text-rose-700" : "text-brand-500 hover:bg-brand-100 hover:text-brand-800")}
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
