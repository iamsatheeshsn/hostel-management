"use client";

import { useActionState, useEffect, useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Field, FormAlert, Input, Select } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { buttonClass } from "@/components/ui/button";
import { savePlaceAction, saveTypeAction } from "../actions";

function useCloseOnSuccess(ok: boolean | undefined, close: () => void) {
  useEffect(() => {
    if (ok) {
      const t = setTimeout(close, 700);
      return () => clearTimeout(t);
    }
  }, [ok, close]);
}

export function TypeButton({
  type,
  categories,
}: {
  type?: { id: number; name: string; category: string; prefix: string; is_active: number; used: number };
  categories: { value: string; label: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(saveTypeAction, null);
  useCloseOnSuccess(state?.ok, () => setOpen(false));
  const e = state?.errors ?? {};
  const v = (k: "name" | "category" | "prefix", d = "") => state?.values?.[k] ?? d;
  return (
    <>
      {type ? (
        <button type="button" onClick={() => setOpen(true)} className={buttonClass("ghost", "sm")} aria-label={`Edit ${type.name}`}>
          <Pencil className="size-3.5" /> Edit
        </button>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className={buttonClass("primary")}>
          <Plus className="size-4" /> New asset type
        </button>
      )}
      <Dialog open={open} onClose={() => setOpen(false)} title={type ? `Edit ${type.name}` : "New asset type"} description="A kind of asset, e.g. Study chair. Each item gets a number with this prefix.">
        <form action={action} className="space-y-4">
          {type && <input type="hidden" name="id" value={type.id} />}
          <FormAlert state={state} />
          <Field label="Name" htmlFor="t-name" required error={e.name}>
            <Input id="t-name" name="name" defaultValue={v("name", type?.name)} placeholder="e.g. Study chair" required />
          </Field>
          <Field label="Category" htmlFor="t-cat" required error={e.category}>
            <Select id="t-cat" name="category" defaultValue={v("category", type?.category)} required>
              <option value="">Choose…</option>
              {categories.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Number prefix"
            htmlFor="t-prefix"
            required
            error={e.prefix}
            hint={type && type.used > 0 ? "Locked: assets already use this prefix." : "2–5 capital letters. Numbers will look like CHR-00001."}
          >
            <Input
              id="t-prefix"
              name="prefix"
              defaultValue={v("prefix", type?.prefix)}
              placeholder="e.g. CHR"
              maxLength={5}
              pattern="[A-Za-z]{2,5}"
              title="Use 2 to 5 letters, e.g. CHR"
              className="uppercase"
              readOnly={!!type && type.used > 0}
              required
            />
          </Field>
          {type && (
            <label className="flex items-center gap-3 text-sm">
              <input type="checkbox" name="is_active" defaultChecked={!!type.is_active} className="size-4 accent-brand-600" />
              In use (untick to hide it when adding new assets)
            </label>
          )}
          <div className="flex justify-end">
            <SubmitButton pendingText="Saving…">{type ? "Save" : "Add type"}</SubmitButton>
          </div>
        </form>
      </Dialog>
    </>
  );
}

export function PlaceButton({ place }: { place?: { id: number; name: string; code: string; is_active: number } }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(savePlaceAction, null);
  useCloseOnSuccess(state?.ok, () => setOpen(false));
  const e = state?.errors ?? {};
  return (
    <>
      {place ? (
        <button type="button" onClick={() => setOpen(true)} className={buttonClass("ghost", "sm")} aria-label={`Edit ${place.name}`}>
          <Pencil className="size-3.5" /> Edit
        </button>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className={buttonClass("secondary")}>
          <Plus className="size-4" /> New place
        </button>
      )}
      <Dialog open={open} onClose={() => setOpen(false)} title={place ? `Edit ${place.name}` : "New place"} description="A shared space that isn't a student room, e.g. Laundry room.">
        <form action={action} className="space-y-4">
          {place && <input type="hidden" name="id" value={place.id} />}
          <FormAlert state={state} />
          <Field label="Name" htmlFor="p-name" required error={e.name}>
            <Input id="p-name" name="name" defaultValue={state?.values?.name ?? place?.name} placeholder="e.g. Laundry room" required />
          </Field>
          <Field label="Short code" htmlFor="p-code" required error={e.code} hint="2–6 letters or numbers, e.g. LDY">
            <Input id="p-code" name="code" defaultValue={state?.values?.code ?? place?.code} maxLength={6} pattern="[A-Za-z0-9]{2,6}" title="Use 2 to 6 letters or numbers" className="uppercase" required />
          </Field>
          {place && (
            <label className="flex items-center gap-3 text-sm">
              <input type="checkbox" name="is_active" defaultChecked={!!place.is_active} className="size-4 accent-brand-600" />
              In use (untick to hide it from location lists)
            </label>
          )}
          <div className="flex justify-end">
            <SubmitButton pendingText="Saving…">{place ? "Save" : "Add place"}</SubmitButton>
          </div>
        </form>
      </Dialog>
    </>
  );
}
