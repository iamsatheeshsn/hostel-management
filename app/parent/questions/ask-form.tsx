"use client";

import { useActionState, useEffect, useRef } from "react";
import { Send } from "lucide-react";
import { cn } from "@/lib/utils";
import { FormAlert } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { askQuestionAction } from "./actions";

/** New question: child (when there are several), topic chips and the message. */
export function AskForm({ kids, topics }: { kids: { id: number; name: string }[]; topics: Record<string, string> }) {
  const [state, action] = useActionState(askQuestionAction, null);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);
  const e = state?.errors ?? {};
  return (
    <form ref={formRef} action={action} className="space-y-3.5">
      <FormAlert state={state} />
      {kids.length > 1 && (
        <div>
          <p className="mb-1.5 text-[12.5px] font-semibold text-body">About</p>
          <div className="flex flex-wrap gap-2">
            {kids.map((k, i) => (
              <label key={k.id} className="cursor-pointer">
                <input type="radio" name="student_id" value={k.id} defaultChecked={i === 0} className="peer sr-only" />
                <span className="inline-flex rounded-full bg-canvas px-3 py-1.5 text-[13px] font-semibold text-muted ring-1 ring-line transition peer-checked:bg-ink-900 peer-checked:text-white peer-checked:ring-ink-900">{k.name}</span>
              </label>
            ))}
          </div>
        </div>
      )}
      {kids.length === 1 && <input type="hidden" name="student_id" value={kids[0].id} />}
      <div>
        <p className="mb-1.5 text-[12.5px] font-semibold text-body">Topic</p>
        <div className="flex flex-wrap gap-2">
          {Object.entries(topics).map(([key, label]) => (
            <label key={key} className="cursor-pointer">
              <input type="radio" name="topic" value={key} defaultChecked={(state?.values?.topic ?? "general") === key} className="peer sr-only" />
              <span className="inline-flex rounded-full bg-canvas px-3 py-1.5 text-[12.5px] font-semibold text-muted ring-1 ring-line transition peer-checked:bg-brand-600 peer-checked:text-white peer-checked:ring-brand-600">{label}</span>
            </label>
          ))}
        </div>
        {e.topic && <p className="mt-1 text-xs font-medium text-rose-600">{e.topic}</p>}
      </div>
      <div>
        <label htmlFor="q-message" className="mb-1.5 block text-[12.5px] font-semibold text-body">
          Your question
        </label>
        <textarea
          id="q-message"
          name="message"
          rows={4}
          maxLength={2000}
          defaultValue={state?.ok ? "" : state?.values?.message}
          placeholder="Write your question for the hostel office…"
          className={cn("w-full resize-y rounded-2xl border bg-white px-3.5 py-3 text-[14.5px] text-body outline-none transition placeholder:text-ink-300 focus:border-brand-400 focus:ring-4 focus:ring-brand-500/15", e.message ? "border-rose-300" : "border-line")}
        />
        {e.message && <p className="mt-1 text-xs font-medium text-rose-600">{e.message}</p>}
      </div>
      <SubmitButton pendingText="Sending…" className="h-12 w-full rounded-2xl text-[15px]">
        <Send className="size-4" /> Send question
      </SubmitButton>
    </form>
  );
}
