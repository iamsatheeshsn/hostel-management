"use client";

import { useActionState } from "react";
import { ArrowRightLeft, Save, ShieldCheck } from "lucide-react";
import type { LocationOptions } from "@/lib/assets";
import { Field, FormAlert, Input, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { LocationSelect } from "@/components/assets/location-select";
import { moveAssetsAction, setStatusAction, updateAssetAction } from "../../actions";

export function MoveForm({ id, locations, current }: { id: number; locations: LocationOptions; current: string }) {
  const [state, action] = useActionState(moveAssetsAction, null);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="ids" value={id} />
      <FormAlert state={state} />
      <Field label="Move to" htmlFor="loc" required error={state?.errors?.loc}>
        <LocationSelect options={locations} defaultValue={current} required />
      </Field>
      <Field label="Note" htmlFor="move-note" hint="Optional: shows in the history">
        <Input id="move-note" name="note" placeholder="e.g. Swapped with a broken one" maxLength={255} />
      </Field>
      <SubmitButton className="w-full" pendingText="Moving…">
        <ArrowRightLeft className="size-4" /> Move
      </SubmitButton>
    </form>
  );
}

export function StatusForm({ id, status, options }: { id: number; status: string; options: { value: string; label: string }[] }) {
  const [state, action] = useActionState(setStatusAction, null);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <FormAlert state={state} />
      <Field label="Condition" htmlFor="status">
        <Select id="status" name="status" defaultValue={status}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Note" htmlFor="status-note" hint="Optional: shows in the history">
        <Input id="status-note" name="note" placeholder="e.g. Leg broken, sent to carpenter" maxLength={255} />
      </Field>
      <SubmitButton variant="dark" className="w-full" pendingText="Saving…">
        <ShieldCheck className="size-4" /> Update condition
      </SubmitButton>
    </form>
  );
}

export function DetailsForm({ id, values }: { id: number; values: { purchase_date: string | null; cost: number | null; supplier: string | null; warranty_until: string | null; notes: string | null } }) {
  const [state, action] = useActionState(updateAssetAction, null);
  const e = state?.errors ?? {};
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="id" value={id} />
      <div className="sm:col-span-2">
        <FormAlert state={state} />
      </div>
      <Field label="Purchase date" htmlFor="purchase_date" error={e.purchase_date}>
        <Input id="purchase_date" name="purchase_date" type="date" defaultValue={values.purchase_date ?? ""} />
      </Field>
      <Field label="Cost (₹)" htmlFor="cost" error={e.cost}>
        <Input id="cost" name="cost" type="number" min={0} step="0.01" defaultValue={values.cost ?? ""} />
      </Field>
      <Field label="Supplier" htmlFor="supplier">
        <Input id="supplier" name="supplier" defaultValue={values.supplier ?? ""} />
      </Field>
      <Field label="Warranty until" htmlFor="warranty_until" error={e.warranty_until}>
        <Input id="warranty_until" name="warranty_until" type="date" defaultValue={values.warranty_until ?? ""} />
      </Field>
      <Field label="Notes" htmlFor="notes" hint="Up to 255 characters" className="sm:col-span-2">
        <Textarea id="notes" name="notes" rows={2} defaultValue={values.notes ?? ""} maxLength={255} />
      </Field>
      <div className="flex justify-end border-t border-line/80 pt-4 sm:col-span-2">
        <SubmitButton variant="secondary" pendingText="Saving…">
          <Save className="size-4" /> Save details
        </SubmitButton>
      </div>
    </form>
  );
}
