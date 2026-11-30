"use client";

import { useActionState, useEffect, useState } from "react";
import { CalendarPlus, Clock } from "lucide-react";
import { Field, FormAlert, Input, Textarea } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import { SubmitButton } from "@/components/ui/submit-button";
import { Dialog } from "@/components/ui/dialog";
import { extendLeaveAction, submitLeaveAction } from "@/app/leave-actions";

const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export function LeaveRequestForm({ types }: { types: { value: string; label: string }[] }) {
  const [state, action] = useActionState(submitLeaveAction, null);
  const [key, setKey] = useState(0);
  useEffect(() => {
    if (state?.ok) setKey((k) => k + 1);
  }, [state]);
  const e = state?.errors ?? {};
  const v = (k: string, d = "") => state?.values?.[k] ?? d;
  const [type, setType] = useState(v("leave_type", types[0]?.value ?? ""));
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(16, 0, 0, 0);
  const back = new Date(tomorrow);
  back.setDate(back.getDate() + 2);
  back.setHours(18, 0, 0, 0);

  return (
    <form key={key} action={action} className="space-y-4">
      <FormAlert state={state} />
      <Field label="Type" error={e.leave_type}>
        <div role="radiogroup" aria-label="Type of leave" className="flex flex-wrap gap-2">
          {types.map((t) => (
            <label
              key={t.value}
              className={cn(
                "cursor-pointer rounded-full px-4 py-2 text-[13.5px] font-semibold transition active:scale-95",
                type === t.value ? "bg-brand-600 text-white shadow-md shadow-brand-600/25" : "bg-canvas text-body ring-1 ring-line"
              )}
            >
              <input type="radio" name="leave_type" value={t.value} checked={type === t.value} onChange={() => setType(t.value)} className="sr-only" />
              {t.label}
            </label>
          ))}
        </div>
      </Field>
      <div className="grid grid-cols-1 gap-4 rounded-[20px] bg-canvas/70 p-3 ring-1 ring-line/70">
        <Field label="Leaving on" htmlFor="from_at" error={e.from_at}>
          <Input id="from_at" name="from_at" type="datetime-local" defaultValue={v("from_at", local(tomorrow))} invalid={!!e.from_at} className="h-12 rounded-2xl text-base" />
        </Field>
        <Field label="Back by" htmlFor="to_at" error={e.to_at}>
          <Input id="to_at" name="to_at" type="datetime-local" defaultValue={v("to_at", local(back))} invalid={!!e.to_at} className="h-12 rounded-2xl text-base" />
        </Field>
      </div>
      <Field label="Reason" htmlFor="reason" error={e.reason}>
        <Textarea id="reason" name="reason" rows={2} defaultValue={v("reason")} placeholder="e.g. Sister's wedding" invalid={!!e.reason} className="rounded-2xl text-base" />
      </Field>
      <Field label="Going to" htmlFor="destination">
        <Input id="destination" name="destination" defaultValue={v("destination")} placeholder="e.g. Home, Thrissur" className="h-12 rounded-2xl text-base" />
      </Field>
      <Field label="Phone while away" htmlFor="contact_phone" error={e.contact_phone} hint="Leave empty to use your own number">
        <Input id="contact_phone" name="contact_phone" inputMode="tel" defaultValue={v("contact_phone")} invalid={!!e.contact_phone} className="h-12 rounded-2xl text-base" />
      </Field>
      <SubmitButton size="lg" className="h-14 w-full rounded-2xl bg-gradient-to-r from-brand-500 to-brand-700 text-base shadow-lg shadow-brand-600/30" pendingText="Sending…">
        <CalendarPlus className="size-5" /> Send request
      </SubmitButton>
      <p className="text-center text-xs text-muted">Your parent is told about the request and the decision. Meals are cancelled automatically once approved.</p>
    </form>
  );
}

export function ExtendButton({ id, toAt }: { id: number; toAt: string }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(extendLeaveAction, null);
  useEffect(() => {
    if (state?.ok) {
      const t = setTimeout(() => setOpen(false), 800);
      return () => clearTimeout(t);
    }
  }, [state]);
  const later = new Date(toAt.replace(" ", "T"));
  later.setDate(later.getDate() + 1);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-canvas px-4 text-sm font-semibold text-body ring-1 ring-line transition active:scale-95">
        <Clock className="size-4" /> Need more time
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Extend leave" description="The office has to approve the new return time.">
        <form action={action} className="space-y-4">
          <input type="hidden" name="id" value={id} />
          <FormAlert state={state} />
          <Field label="New return time" htmlFor="ext_to_at" error={state?.errors?.ext_to_at}>
            <Input id="ext_to_at" name="ext_to_at" type="datetime-local" defaultValue={local(later)} />
          </Field>
          <Field label="Reason" htmlFor="ext_reason" error={state?.errors?.ext_reason}>
            <Input id="ext_reason" name="ext_reason" placeholder="e.g. Train cancelled" />
          </Field>
          <SubmitButton className="w-full" pendingText="Sending…">
            Request extension
          </SubmitButton>
        </form>
      </Dialog>
    </>
  );
}
