"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Field, FormAlert, Input, Select } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { buttonClass } from "@/components/ui/button";
import { saveTechnicianAction } from "@/app/complaint-actions";

export type TechRow = { id: number; name: string; trade: string; email: string; phone: string | null; is_active: number };

export function TechnicianButton({ tech, trades }: { tech?: TechRow; trades: { value: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(0);
  const [state, action] = useActionState(saveTechnicianAction, null);
  const closeRef = useRef(() => setOpen(false));
  useEffect(() => {
    if (state?.ok) {
      const t = setTimeout(() => {
        closeRef.current();
        if (!tech) setKey((k) => k + 1);
      }, 700);
      return () => clearTimeout(t);
    }
  }, [state, tech]);
  const e = state?.errors ?? {};
  const v = (k: string, d = "") => state?.values?.[k] ?? d;
  return (
    <>
      {tech ? (
        <button type="button" onClick={() => setOpen(true)} className={buttonClass("ghost", "sm")} aria-label={`Edit ${tech.name}`}>
          <Pencil className="size-3.5" /> Edit
        </button>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className={buttonClass("primary")}>
          <Plus className="size-4" /> Add technician
        </button>
      )}
      <Dialog open={open} onClose={() => setOpen(false)} title={tech ? `Edit ${tech.name}` : "Add technician"} description="Complaints are forwarded to this email address.">
        <form key={key} action={action} className="space-y-4">
          {tech && <input type="hidden" name="id" value={tech.id} />}
          <FormAlert state={state} />
          <Field label="Name" htmlFor="tech-name" required error={e.name}>
            <Input id="tech-name" name="name" required defaultValue={v("name", tech?.name)} placeholder="e.g. Suresh Kumar" invalid={!!e.name} />
          </Field>
          <Field label="Trade" htmlFor="tech-trade" required error={e.trade} hint="Matching complaints suggest this technician first">
            <Select id="tech-trade" name="trade" required defaultValue={v("trade", tech?.trade)} invalid={!!e.trade}>
              <option value="">Choose…</option>
              {trades.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Email" htmlFor="tech-email" required error={e.email}>
              <Input id="tech-email" name="email" type="email" required defaultValue={v("email", tech?.email)} placeholder="name@example.com" invalid={!!e.email} />
            </Field>
            <Field label="Mobile" htmlFor="tech-phone" error={e.phone} hint="For calls and WhatsApp">
              <Input id="tech-phone" name="phone" inputMode="tel" defaultValue={v("phone", tech?.phone ?? "")} placeholder="10-digit mobile" invalid={!!e.phone} />
            </Field>
          </div>
          {tech && (
            <label className="flex items-center gap-2.5 text-sm">
              <input type="checkbox" name="is_active" defaultChecked={!!tech.is_active} className="size-4 accent-brand-600" />
              Available for new complaints
            </label>
          )}
          {!tech && <input type="hidden" name="is_active" value="on" />}
          <SubmitButton className="w-full" pendingText="Saving…">
            {tech ? "Save changes" : "Add technician"}
          </SubmitButton>
        </form>
      </Dialog>
    </>
  );
}
