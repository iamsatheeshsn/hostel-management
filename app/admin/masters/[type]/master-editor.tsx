"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Check, Plus, Trash2 } from "lucide-react";
import { ErrorText, Input, ResultText } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmButton } from "@/components/ui/confirm";
import { cn } from "@/lib/utils";
import type { MasterValue } from "@/lib/masters";
import { deleteMasterAction, saveMasterAction } from "../actions";

function Row({ type, v, singular, can }: { type: string; v: MasterValue; singular: string; can: Can }) {
  const [save, saveAction] = useActionState(saveMasterAction, null);
  const [del, delAction] = useActionState(deleteMasterAction, null);
  const [label, setLabel] = useState(v.label);
  const [sort, setSort] = useState(String(v.sort_order));
  const [active, setActive] = useState(!!v.is_active);
  const dirty = label !== v.label || sort !== String(v.sort_order) || active !== !!v.is_active;
  const msg = del?.message && !del.ok ? del.message : save?.message && !save.ok ? save.message : null;
  return (
    <li className={cn("px-5 py-3", !v.is_active && "bg-canvas/50")}>
      <form action={saveAction} className="grid grid-cols-[1fr_auto] items-center gap-3 sm:grid-cols-[minmax(0,1fr)_64px_108px_96px_6.5rem]">
        <fieldset disabled={!can.edit} className="contents">
        <input type="hidden" name="type" value={type} />
        <input type="hidden" name="id" value={v.id} />
        <Input name="label" value={label} onChange={(e) => setLabel(e.target.value)} aria-label={`${singular} name`} className={cn("h-10", !active && "text-muted")} />
        <Input name="sort_order" type="number" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Display order" className="hidden h-10 sm:block" title="Display order (lower comes first)" />
        <label className="hidden cursor-pointer items-center gap-2 text-sm sm:flex">
          <input type="checkbox" name="is_active" checked={active} onChange={(e) => setActive(e.target.checked)} className="size-4 accent-brand-600" />
          <span className={active ? "font-medium text-brand-700" : "text-muted"}>{active ? "In use" : "Switched off"}</span>
        </label>
        </fieldset>
        <span className="hidden text-xs text-muted sm:block">{v.used ? `${v.used} record${v.used > 1 ? "s" : ""}` : "Not used yet"}</span>
        <div className="flex items-center justify-end gap-1">
          {dirty ? (
            <SubmitButton size="sm" pendingText="…">
              <Check className="size-3.5" /> Save
            </SubmitButton>
          ) : save?.ok ? (
            <span className="px-2 text-xs font-semibold text-brand-700">Saved</span>
          ) : null}
          {can.del && <ConfirmButton
            action={delAction}
            fields={{ type, id: v.id }}
            title={`Delete "${v.label}"?`}
            message={`This ${singular} will be removed from the list for good. This can't be undone.`}
            disabled={v.used > 0}
            className="grid size-9 place-items-center rounded-lg text-muted transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 disabled:hover:bg-transparent"
            label={v.used ? "In use: switch it off instead" : `Delete ${v.label}`}
          >
            <Trash2 className="size-4" />
          </ConfirmButton>}
        </div>
      </form>
      {msg && <ErrorText className="mt-1.5">{msg}</ErrorText>}
    </li>
  );
}

function AddRow({ type, singular, example, nextSort }: { type: string; singular: string; example: string; nextSort: number }) {
  const [state, action] = useActionState(saveMasterAction, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="flex flex-wrap items-start gap-3 border-b border-line bg-brand-50/40 px-5 py-4">
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="sort_order" value={nextSort} />
      <div className="min-w-56 flex-1">
        <Input name="label" placeholder={example ? `New ${singular}, e.g. ${example}` : `New ${singular}`} className="h-10" aria-label={`New ${singular}`} required />
        <ResultText state={state} className="mt-1.5" />
      </div>
      <SubmitButton className="h-10" pendingText="Adding…">
        <Plus className="size-4" /> Add {singular}
      </SubmitButton>
    </form>
  );
}

type Can = { add: boolean; edit: boolean; del: boolean };

export function MasterEditor({ type, values, singular, example, can = { add: true, edit: true, del: true } }: { type: string; values: MasterValue[]; singular: string; example: string; can?: Can }) {
  const nextSort = values.reduce((m, v) => Math.max(m, v.sort_order), 0) + 1;
  return (
    <div>
      {can.add && <AddRow type={type} singular={singular} example={example} nextSort={nextSort} />}
      <div className="hidden grid-cols-[minmax(0,1fr)_64px_108px_96px_6.5rem] gap-3 border-b border-line bg-canvas/60 px-5 py-2.5 text-[11px] font-bold uppercase tracking-wider text-muted sm:grid">
        <span>Name</span>
        <span>Order</span>
        <span>Status</span>
        <span>Used by</span>
        <span />
      </div>
      {values.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-muted">Nothing here yet.{can.add ? ` Add the first ${singular} above.` : ""}</p>
      ) : (
        <ul className="divide-y divide-line">
          {values.map((v) => (
            <Row key={`${v.id}-${v.label}-${v.sort_order}-${v.is_active}`} type={type} v={v} singular={singular} can={can} />
          ))}
        </ul>
      )}
    </div>
  );
}
