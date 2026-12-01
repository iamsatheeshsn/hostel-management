"use client";

import { useActionState, useEffect, useState } from "react";
import { Leaf, Pencil, Plus, Power } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input, Select } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { saveItemAction, saveSupplierAction } from "../actions";


type Opt = { value: string; label: string };
type Cat = { id: number; name: string; is_active?: number };
type Item = { id: number; name: string; category_id: number; unit: string; min_stock: number; perishable: number; is_active: number };
type Supplier = { id: number; name: string; contact_person: string | null; phone: string | null; gstin: string | null; address: string | null };

const toggleCard =
  "flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-canvas/40 px-3.5 py-3 text-sm transition hover:border-brand-200 has-[:checked]:border-brand-300 has-[:checked]:bg-brand-50/50";

function useAutoClose(ok: boolean | undefined, close: () => void) {
  useEffect(() => {
    if (ok) {
      const t = setTimeout(close, 700);
      return () => clearTimeout(t);
    }
  }, [ok, close]);
}

function ItemForm({ item, categories, units, onDone }: { item?: Item; categories: Cat[]; units: Opt[]; onDone: () => void }) {
  const [state, action] = useActionState(saveItemAction, null);
  useAutoClose(state?.ok, onDone);
  const e = state?.errors ?? {};
  return (
    <form action={action} className="space-y-4">
      {item && <input type="hidden" name="id" value={item.id} />}
      <FormAlert state={state} />
      <Field label="Item name" htmlFor="i-name" required error={e.name}>
        <Input id="i-name" name="name" defaultValue={item?.name} placeholder="e.g. Tomato" invalid={!!e.name} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Category" htmlFor="i-cat" required error={e.category_id}>
          <Select id="i-cat" name="category_id" defaultValue={item?.category_id ?? ""} invalid={!!e.category_id}>
            <option value="">Choose…</option>
            {categories.filter((c) => c.is_active !== 0 || c.id === item?.category_id).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Unit" htmlFor="i-unit" required error={e.unit}>
          <Select id="i-unit" name="unit" defaultValue={item?.unit ?? "kg"}>
            {units.map((u) => (
              <option key={u.value} value={u.value}>
                {u.label}
              </option>
            ))}
            {item && !units.some((u) => u.value === item.unit) && <option value={item.unit}>{item.unit}</option>}
          </Select>
        </Field>
        <Field label="Minimum stock" htmlFor="i-min" error={e.min_stock} hint="Alert when stock falls to this level">
          <Input id="i-min" name="min_stock" type="number" step="0.01" min="0" defaultValue={item?.min_stock ?? 0} invalid={!!e.min_stock} />
        </Field>
        {!item && (
          <Field label="Opening stock" htmlFor="i-open" error={e.opening_stock} hint="What's in the store today">
            <Input id="i-open" name="opening_stock" type="number" step="0.001" min="0" defaultValue={0} invalid={!!e.opening_stock} />
          </Field>
        )}
      </div>
      <div className={item ? "grid gap-3 sm:grid-cols-2" : "grid gap-3"}>
        <label className={toggleCard}>
          <input type="checkbox" name="perishable" defaultChecked={!!item?.perishable} className="mt-0.5 size-4 shrink-0 accent-brand-600" />
          <span>
            <span className="flex items-center gap-1.5 font-semibold text-body">
              <Leaf className="size-3.5 text-sky-600" /> Perishable
            </span>
            <span className="block text-xs text-muted">Fish, meat, vegetables, milk. Shows how many days since it was bought.</span>
          </span>
        </label>
        {item && (
          <label className={toggleCard}>
            <input type="checkbox" name="is_active" defaultChecked={!!item.is_active} className="mt-0.5 size-4 shrink-0 accent-brand-600" />
            <span>
              <span className="flex items-center gap-1.5 font-semibold text-body">
                <Power className="size-3.5 text-emerald-600" /> Active
              </span>
              <span className="block text-xs text-muted">Untick to hide an item you no longer buy.</span>
            </span>
          </label>
        )}
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <SubmitButton pendingText="Saving…">{item ? "Save item" : "Add item"}</SubmitButton>
      </div>
    </form>
  );
}

export function ItemButton({ item, categories, units }: { item?: Item; categories: Cat[]; units: Opt[] }) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(0);
  return (
    <>
      {item ? (
        <Button variant="ghost" size="sm" onClick={() => (setKey((k) => k + 1), setOpen(true))}>
          <Pencil className="size-3.5" /> Edit
        </Button>
      ) : (
        <Button size="sm" onClick={() => (setKey((k) => k + 1), setOpen(true))}>
          <Plus className="size-3.5" /> Add item
        </Button>
      )}
      <Dialog open={open} onClose={() => setOpen(false)} title={item ? `Edit ${item.name}` : "Add item"}>
        <ItemForm key={key} item={item} categories={categories} units={units} onDone={() => setOpen(false)} />
      </Dialog>
    </>
  );
}

function SupplierForm({ supplier, onDone }: { supplier?: Supplier; onDone: () => void }) {
  const [state, action] = useActionState(saveSupplierAction, null);
  useAutoClose(state?.ok, onDone);
  const e = state?.errors ?? {};
  return (
    <form action={action} className="space-y-4">
      {supplier && <input type="hidden" name="id" value={supplier.id} />}
      <FormAlert state={state} />
      <Field label="Supplier / shop name" htmlFor="s-name" required error={e.name}>
        <Input id="s-name" name="name" defaultValue={supplier?.name} invalid={!!e.name} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Contact person" htmlFor="s-contact">
          <Input id="s-contact" name="contact_person" defaultValue={supplier?.contact_person ?? ""} />
        </Field>
        <Field label="Phone" htmlFor="s-phone" error={e.phone}>
          <Input id="s-phone" name="phone" inputMode="tel" defaultValue={supplier?.phone ?? ""} invalid={!!e.phone} />
        </Field>
        <Field label="GSTIN" htmlFor="s-gst">
          <Input id="s-gst" name="gstin" defaultValue={supplier?.gstin ?? ""} className="uppercase" />
        </Field>
        <Field label="Address" htmlFor="s-addr">
          <Input id="s-addr" name="address" defaultValue={supplier?.address ?? ""} />
        </Field>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <SubmitButton pendingText="Saving…">{supplier ? "Save supplier" : "Add supplier"}</SubmitButton>
      </div>
    </form>
  );
}

export function SupplierButton({ supplier }: { supplier?: Supplier }) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(0);
  return (
    <>
      {supplier ? (
        <Button variant="ghost" size="sm" onClick={() => (setKey((k) => k + 1), setOpen(true))} aria-label={`Edit ${supplier.name}`} title={`Edit ${supplier.name}`}>
          <Pencil className="size-3.5" />
        </Button>
      ) : (
        <Button size="sm" variant="secondary" onClick={() => (setKey((k) => k + 1), setOpen(true))}>
          <Plus className="size-3.5" /> Add supplier
        </Button>
      )}
      <Dialog open={open} onClose={() => setOpen(false)} title={supplier ? `Edit ${supplier.name}` : "Add supplier"}>
        <SupplierForm key={key} supplier={supplier} onDone={() => setOpen(false)} />
      </Dialog>
    </>
  );
}
