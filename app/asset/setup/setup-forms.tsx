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

/** The "add" strip at the top of a list: a clear, separate place to add something new. */
function AddStrip({ title, hint, label, onClick }: { title: string; hint: string; label: string; onClick: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 border-b border-line bg-gradient-to-r from-brand-50/70 via-white to-white px-4 py-3.5 sm:px-5">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-brand-600 text-white shadow-sm shadow-brand-600/30">
          <Plus className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-body">{title}</p>
          <p className="text-xs text-muted">{hint}</p>
        </div>
      </div>
      <button type="button" onClick={onClick} className={buttonClass("primary", "sm", "h-9 px-3.5")}>
        <Plus className="size-3.5" /> {label}
      </button>
    </div>
  );
}

/** Small "Edit" button at the end of a row. */
function EditButton({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={buttonClass("secondary", "sm", "h-8 px-2.5")} aria-label={`Edit ${name}`} title={`Edit ${name}`}>
      <Pencil className="size-3.5" /> <span className="hidden sm:inline">Edit</span>
    </button>
  );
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
  const locked = !!type && type.used > 0;
  return (
    <>
      {type ? (
        <EditButton name={type.name} onClick={() => setOpen(true)} />
      ) : (
        <AddStrip title="Add an asset type" hint="A kind of asset, with its own number prefix." label="New asset type" onClick={() => setOpen(true)} />
      )}
      <Dialog open={open} onClose={() => setOpen(false)} title={type ? `Edit ${type.name}` : "New asset type"} description="A kind of asset, e.g. Study chair. Each item gets a number with this prefix.">
        <form action={action} className="space-y-4">
          {type && <input type="hidden" name="id" value={type.id} />}
          <FormAlert state={state} />
          <Field label="Name" htmlFor="t-name" required error={e.name}>
            <Input id="t-name" name="name" defaultValue={v("name", type?.name)} placeholder="e.g. Study chair" required />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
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
            <Field label="Number prefix" htmlFor="t-prefix" required error={e.prefix} hint={locked ? "Locked: assets already use this prefix." : "2–5 capital letters, e.g. CHR."}>
              <Input
                id="t-prefix"
                name="prefix"
                defaultValue={v("prefix", type?.prefix)}
                placeholder="e.g. CHR"
                maxLength={5}
                pattern="[A-Za-z]{2,5}"
                title="Use 2 to 5 letters, e.g. CHR"
                className={locked ? "bg-canvas font-mono uppercase text-muted" : "font-mono uppercase"}
                readOnly={locked}
                required
              />
            </Field>
          </div>
          <p className="rounded-xl bg-canvas px-3 py-2 text-xs text-muted">
            Numbers will look like <span className="rounded-md bg-ink-900 px-1.5 py-0.5 font-mono font-semibold text-saffron-300">{(type?.prefix ?? "CHR").toUpperCase()}-00001</span>
          </p>
          {type && (
            <label className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm ring-1 ring-line">
              <input type="checkbox" name="is_active" defaultChecked={!!type.is_active} className="size-4 accent-brand-600" />
              In use (untick to hide it when adding new assets)
            </label>
          )}
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <button type="button" onClick={() => setOpen(false)} className={buttonClass("ghost")}>
              Cancel
            </button>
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
        <EditButton name={place.name} onClick={() => setOpen(true)} />
      ) : (
        <AddStrip title="Add a place" hint="A shared space that isn't a student room." label="New place" onClick={() => setOpen(true)} />
      )}
      <Dialog open={open} onClose={() => setOpen(false)} title={place ? `Edit ${place.name}` : "New place"} description="A shared space that isn't a student room, e.g. Laundry room.">
        <form action={action} className="space-y-4">
          {place && <input type="hidden" name="id" value={place.id} />}
          <FormAlert state={state} />
          <Field label="Name" htmlFor="p-name" required error={e.name}>
            <Input id="p-name" name="name" defaultValue={state?.values?.name ?? place?.name} placeholder="e.g. Laundry room" required />
          </Field>
          <Field label="Short code" htmlFor="p-code" required error={e.code} hint="2–6 letters or numbers, e.g. LDY">
            <Input id="p-code" name="code" defaultValue={state?.values?.code ?? place?.code} maxLength={6} pattern="[A-Za-z0-9]{2,6}" title="Use 2 to 6 letters or numbers" className="max-w-[12rem] font-mono uppercase" required />
          </Field>
          {place && (
            <label className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm ring-1 ring-line">
              <input type="checkbox" name="is_active" defaultChecked={!!place.is_active} className="size-4 accent-brand-600" />
              In use (untick to hide it from location lists)
            </label>
          )}
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <button type="button" onClick={() => setOpen(false)} className={buttonClass("ghost")}>
              Cancel
            </button>
            <SubmitButton pendingText="Saving…">{place ? "Save" : "Add place"}</SubmitButton>
          </div>
        </form>
      </Dialog>
    </>
  );
}
