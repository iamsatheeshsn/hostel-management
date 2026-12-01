"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Hash, Link2, ListPlus, Plus, Trash2 } from "lucide-react";
import { ErrorText, Input, ResultText } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmButton } from "@/components/ui/confirm";
import { cn } from "@/lib/utils";
import type { MasterValue } from "@/lib/masters";
import { deleteMasterAction, saveMasterAction } from "../actions";

/** Fixed widths so the columns of every row line up on wider screens. */
const W = { order: "w-[4.5rem]", status: "sm:w-[8.5rem]", used: "sm:w-[7.5rem]", actions: "sm:w-[6.5rem]" };

function Row({ type, v, singular, can, showCode }: { type: string; v: MasterValue; singular: string; can: Can; showCode: boolean }) {
  const [save, saveAction] = useActionState(saveMasterAction, null);
  const [del, delAction] = useActionState(deleteMasterAction, null);
  const [label, setLabel] = useState(v.label);
  const [sort, setSort] = useState(String(v.sort_order));
  const [active, setActive] = useState(!!v.is_active);
  const dirty = label !== v.label || sort !== String(v.sort_order) || active !== !!v.is_active;
  const msg = del?.message && !del.ok ? del.message : save?.message && !save.ok ? save.message : null;
  return (
    <li className={cn("px-4 py-3 transition hover:bg-canvas/40 sm:px-5", dirty ? "bg-brand-50/40" : !v.is_active && "bg-stone-50/70")}>
      <form action={saveAction} className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
        <fieldset disabled={!can.edit} className="contents">
          <input type="hidden" name="type" value={type} />
          <input type="hidden" name="id" value={v.id} />
          <div className={cn("relative shrink-0", W.order)}>
            <Hash className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-ink-300" aria-hidden />
            <Input
              name="sort_order"
              type="number"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              aria-label="Display order"
              title="Display order (lower comes first)"
              className="num h-10 pl-7 pr-1.5 text-center font-semibold [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
          </div>
          <div className="min-w-0 grow basis-40">
            <Input
              name="label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              aria-label={`${singular} name`}
              className={cn("h-10 font-medium", !active && "text-muted line-through decoration-stone-300")}
            />
            {showCode && v.code && (
              <p className="mt-1 truncate pl-1 font-mono text-[11px] text-ink-400" title="Code stored on records">
                {v.code}
              </p>
            )}
          </div>
        </fieldset>
        <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-2 pl-[5.25rem] sm:w-auto sm:flex-nowrap sm:pl-0">
          <fieldset disabled={!can.edit} className="contents">
            <label className={cn("inline-flex cursor-pointer items-center gap-2 text-sm has-[:disabled]:cursor-default", W.status)}>
              <input type="checkbox" name="is_active" checked={active} onChange={(e) => setActive(e.target.checked)} className="peer sr-only" />
              <span
                aria-hidden
                className="relative h-5 w-9 shrink-0 rounded-full bg-stone-300 transition after:absolute after:left-0.5 after:top-0.5 after:size-4 after:rounded-full after:bg-white after:shadow-sm after:transition peer-checked:bg-brand-600 peer-checked:after:translate-x-4 peer-focus-visible:ring-4 peer-focus-visible:ring-brand-100 peer-disabled:opacity-60"
              />
              <span className={cn("whitespace-nowrap text-[13px]", active ? "font-semibold text-brand-700" : "font-medium text-muted")}>{active ? "In use" : "Switched off"}</span>
            </label>
          </fieldset>
          <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap text-xs", W.used, v.used ? "font-semibold text-body" : "text-muted")} title="Records that use this value">
            <Link2 className={cn("size-3.5 shrink-0", v.used ? "text-brand-600" : "text-ink-300")} />
            {v.used ? `${v.used} record${v.used > 1 ? "s" : ""}` : "Not used yet"}
          </span>
          <div className={cn("ml-auto flex items-center justify-end gap-1", W.actions)}>
            {dirty ? (
              <SubmitButton size="sm" pendingText="…">
                <Check className="size-3.5" /> Save
              </SubmitButton>
            ) : save?.ok ? (
              <span className="inline-flex items-center gap-1 px-2 text-xs font-semibold text-brand-700">
                <Check className="size-3.5" /> Saved
              </span>
            ) : null}
            {can.del && (
              <ConfirmButton
                action={delAction}
                fields={{ type, id: v.id }}
                title={`Delete "${v.label}"?`}
                message={`This ${singular} will be removed from the list for good. This can't be undone.`}
                disabled={v.used > 0}
                className="grid size-9 place-items-center rounded-lg text-muted transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 disabled:hover:bg-transparent"
                label={v.used ? "In use: switch it off instead" : `Delete ${v.label}`}
              >
                <Trash2 className="size-4" />
              </ConfirmButton>
            )}
          </div>
        </div>
      </form>
      {msg && <ErrorText className="mt-1.5 pl-[5.25rem]">{msg}</ErrorText>}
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
    <form ref={ref} action={action} className="border-b border-line bg-gradient-to-r from-brand-50/70 via-white to-white px-4 py-4 sm:px-5">
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="sort_order" value={nextSort} />
      <p className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-body">
        <span className="grid size-6 place-items-center rounded-lg bg-brand-600 text-white shadow-sm shadow-brand-600/30">
          <Plus className="size-3.5" />
        </span>
        Add a {singular}
        <span className="font-normal text-muted">· goes to the end of the list</span>
      </p>
      <div className="flex flex-wrap items-start gap-2.5">
        <div className="min-w-0 grow basis-56">
          <Input name="label" placeholder={example ? `New ${singular}, e.g. ${example}` : `New ${singular}`} className="h-10" aria-label={`New ${singular}`} required />
          <ResultText state={state} className="mt-1.5" />
        </div>
        <SubmitButton className="h-10" pendingText="Adding…">
          <Plus className="size-4" /> Add {singular}
        </SubmitButton>
      </div>
    </form>
  );
}

type Can = { add: boolean; edit: boolean; del: boolean };

export function MasterEditor({
  type,
  values,
  singular,
  example,
  showCode = false,
  can = { add: true, edit: true, del: true },
}: {
  type: string;
  values: MasterValue[];
  singular: string;
  example: string;
  showCode?: boolean;
  can?: Can;
}) {
  const nextSort = values.reduce((m, v) => Math.max(m, v.sort_order), 0) + 1;
  return (
    <div>
      {can.add && <AddRow type={type} singular={singular} example={example} nextSort={nextSort} />}
      {values.length > 0 && (
        <div className="hidden items-center gap-3 border-b border-line bg-canvas/60 px-5 py-2 text-[11px] font-bold uppercase tracking-wider text-muted sm:flex">
          <span className={W.order}>Order</span>
          <span className="flex-1">Name</span>
          <span className={W.status}>Status</span>
          <span className={W.used}>Used by</span>
          <span className={W.actions} />
        </div>
      )}
      {values.length === 0 ? (
        <div className="flex flex-col items-center px-6 py-12 text-center">
          <span className="mb-3 grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-brand-50 to-saffron-50 text-brand-500 ring-1 ring-brand-100">
            <ListPlus className="size-5" />
          </span>
          <p className="text-sm text-muted">Nothing here yet.{can.add ? ` Add the first ${singular} above.` : ""}</p>
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {values.map((v) => (
            <Row key={`${v.id}-${v.label}-${v.sort_order}-${v.is_active}`} type={type} v={v} singular={singular} can={can} showCode={showCode} />
          ))}
        </ul>
      )}
    </div>
  );
}

type SwitcherList = { type: string; title: string; group: string; isSystem: boolean; isActive: boolean; count: number };

/**
 * Picks which master list to edit: a scrolling strip of chips (grouped, never wider than the page)
 * on tablets and up, a drop-down on phones. The current chip is scrolled into view.
 */
export function ListSwitcher({ lists, current }: { lists: SwitcherList[]; current: string }) {
  const router = useRouter();
  const strip = useRef<HTMLDivElement>(null);
  const groups = [...new Set(lists.map((l) => l.group))];
  useEffect(() => {
    const el = strip.current;
    const on = el?.querySelector<HTMLElement>("[aria-current='page']");
    if (el && on) el.scrollLeft = on.offsetLeft - el.clientWidth / 2 + on.offsetWidth / 2;
  }, [current]);
  return (
    <>
      <div className="relative sm:hidden">
        <select
          value={current}
          onChange={(e) => router.push(`/admin/masters/${e.target.value}`)}
          aria-label="Master list"
          className="h-11 w-full appearance-none rounded-xl border border-line-strong bg-white pl-3.5 pr-9 text-sm font-semibold text-body focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100"
        >
          {groups.map((g) => (
            <optgroup key={g} label={g}>
              {lists
                .filter((l) => l.group === g)
                .map((l) => (
                  <option key={l.type} value={l.type}>
                    {l.title} ({l.count}){l.isActive ? "" : " · off"}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
      </div>
      <div ref={strip} className="no-scrollbar relative hidden min-w-0 items-center gap-1.5 overflow-x-auto scroll-smooth py-0.5 sm:flex" aria-label="Master lists">
        {groups.map((g, gi) => (
          <div key={g} className="flex shrink-0 items-center gap-1.5">
            {gi > 0 && <span className="mx-1 h-5 w-px shrink-0 bg-line" aria-hidden />}
            <span className="shrink-0 pr-0.5 text-[10.5px] font-bold uppercase tracking-wider text-ink-300">{g}</span>
            {lists
              .filter((l) => l.group === g)
              .map((l) => {
                const on = l.type === current;
                return (
                  <Link
                    key={l.type}
                    href={`/admin/masters/${l.type}`}
                    aria-current={on ? "page" : undefined}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition",
                      on ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-muted ring-line hover:text-body",
                      !l.isActive && !on && "opacity-60"
                    )}
                  >
                    {!l.isSystem && <span className={cn("size-1.5 rounded-full", on ? "bg-violet-300" : "bg-violet-500")} title="Custom list" />}
                    {l.title}
                    <span className={cn("num rounded-full px-1.5 text-[10.5px]", on ? "bg-white/15 text-white" : "bg-canvas text-muted")}>{l.count}</span>
                  </Link>
                );
              })}
          </div>
        ))}
      </div>
    </>
  );
}
