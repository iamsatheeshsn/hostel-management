"use client";

import { useActionState, useEffect, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input, Select } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { adjustStockAction } from "./actions";

export function AdjustButton({ item }: { item: { id: number; name: string; unit: string; stock: number } }) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState("spoiled");
  const [state, action] = useActionState(adjustStockAction, null);
  useEffect(() => {
    if (state?.ok) {
      const t = setTimeout(() => setOpen(false), 800);
      return () => clearTimeout(t);
    }
  }, [state]);
  const e = state?.errors ?? {};
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)} aria-label={`Adjust ${item.name}`}>
        <SlidersHorizontal className="size-3.5" /> Adjust
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={`Adjust ${item.name}`} description={`In stock now: ${item.stock} ${item.unit}. Use this for spoiled, damaged or expired items, or to correct a count.`}>
        <form action={action} className="space-y-4">
          <input type="hidden" name="item_id" value={item.id} />
          <FormAlert state={state} />
          <Field label="What happened?" htmlFor="adj-type" error={e.type}>
            <Select id="adj-type" name="type" value={type} onChange={(ev) => setType(ev.target.value)}>
              <option value="spoiled">Spoiled</option>
              <option value="damaged">Damaged</option>
              <option value="expired">Expired</option>
              <option value="correction">Count correction</option>
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            {type === "correction" && (
              <Field label="Direction" htmlFor="adj-dir">
                <Select id="adj-dir" name="direction" defaultValue="remove">
                  <option value="remove">Less than recorded (remove)</option>
                  <option value="add">More than recorded (add)</option>
                </Select>
              </Field>
            )}
            <Field label={`Quantity (${item.unit})`} htmlFor="adj-qty" error={e.qty}>
              <Input id="adj-qty" name="qty" type="number" step="0.001" min="0" inputMode="decimal" invalid={!!e.qty} />
            </Field>
          </div>
          <Field label="Note" htmlFor="adj-reason" error={e.reason}>
            <Input id="adj-reason" name="reason" placeholder="e.g. Tomatoes rotten after rain" invalid={!!e.reason} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <SubmitButton pendingText="Saving…">Save adjustment</SubmitButton>
          </div>
        </form>
      </Dialog>
    </>
  );
}
