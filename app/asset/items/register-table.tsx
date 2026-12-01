"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { ArrowRightLeft, BedDouble, MapPin, Tags, Warehouse, X } from "lucide-react";
import type { LocationOptions } from "@/lib/assets";
import { Badge, type Tone } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { Field, FormAlert, Input } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { buttonClass } from "@/components/ui/button";
import { LocationSelect } from "@/components/assets/location-select";
import { cn, formatDate } from "@/lib/utils";
import { assetIcon, categoryTile, rupees } from "./asset-meta";
import { moveAssetsAction } from "../actions";

export type RegisterRow = {
  id: number;
  asset_no: string;
  type: string;
  /** Category label, for showing. */
  category: string;
  /** Category code, for the icon and colour. */
  category_code: string;
  location: string | null;
  block: string | null;
  status: string;
  statusLabel: string;
  statusTone: Tone;
  purchase_date: string | null;
  cost: number | string | null;
  /** How long ago it was bought, e.g. "3 yrs" (worked out on the server). */
  age: string | null;
};

/** Where an asset is: a room (with its block), a place, or the store. */
function Where({ r, className }: { r: RegisterRow; className?: string }) {
  if (!r.location)
    return (
      <span className={cn("flex min-w-0 items-center gap-1.5 text-muted", className)}>
        <Warehouse className="size-3.5 shrink-0" /> <span className="truncate">In store</span>
      </span>
    );
  const Icon = r.block ? BedDouble : MapPin;
  return (
    <span className={cn("flex min-w-0 items-center gap-1.5", className)}>
      <Icon className="size-3.5 shrink-0 text-brand-600" />
      <span className="min-w-0 truncate">
        <span className="font-medium text-body">{r.location}</span>
        {r.block ? <span className="text-muted"> · {r.block}</span> : <span className="text-muted"> · common area</span>}
      </span>
    </span>
  );
}

/** Asset list with row selection: move the selected assets or print their labels. */
export function RegisterTable({ rows, locations, canMove = true }: { rows: RegisterRow[]; locations: LocationOptions; canMove?: boolean }) {
  const [sel, setSel] = useState<number[]>([]);
  const [moving, setMoving] = useState(false);
  const [state, action] = useActionState(moveAssetsAction, null);
  const all = rows.length > 0 && sel.length === rows.length;
  const some = sel.length > 0 && !all;
  const toggle = (id: number) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  useEffect(() => {
    if (state?.ok) {
      setSel([]);
      const t = setTimeout(() => setMoving(false), 900);
      return () => clearTimeout(t);
    }
  }, [state]);

  const box = "size-4 shrink-0 cursor-pointer accent-brand-600";

  return (
    <>
      {sel.length > 0 && (
        <div className="sticky top-[76px] z-10 flex flex-wrap items-center gap-2 border-b border-brand-200 bg-brand-50/95 px-4 py-2.5 backdrop-blur sm:px-5">
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-brand-900">
            <span className="num grid h-6 min-w-6 place-items-center rounded-full bg-brand-600 px-1.5 text-xs text-white">{sel.length}</span>
            selected
          </span>
          <div className="flex-1" />
          {canMove && (
            <button type="button" onClick={() => setMoving(true)} className={buttonClass("primary", "sm")}>
              <ArrowRightLeft className="size-3.5" /> Move / assign
            </button>
          )}
          <Link href={`/asset/labels?ids=${sel.join(",")}`} className={buttonClass("secondary", "sm")}>
            <Tags className="size-3.5" /> Print labels
          </Link>
          <button type="button" onClick={() => setSel([])} className={buttonClass("ghost", "sm")} aria-label="Clear selection">
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* Column heads (and select-all on every screen size) */}
      <div className="flex items-center gap-3 border-b border-brand-100 bg-gradient-to-b from-brand-50/90 to-brand-50/40 px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-brand-800/70 sm:px-5">
        <input
          type="checkbox"
          aria-label="Select all on this page"
          checked={all}
          ref={(el) => {
            if (el) el.indeterminate = some;
          }}
          onChange={() => setSel(all ? [] : rows.map((r) => r.id))}
          className={box}
        />
        <span className="flex-1 md:hidden">Select all {rows.length} on this page</span>
        <span className="hidden min-w-0 flex-1 pl-[3.25rem] md:block">Asset</span>
        <span className="hidden w-52 shrink-0 md:block lg:w-56">Location</span>
        <span className="hidden w-28 shrink-0 md:block">Status</span>
        <span className="hidden w-28 shrink-0 text-right md:block">Bought · cost</span>
      </div>

      <ul className="divide-y divide-line">
        {rows.map((r) => {
          const Icon = assetIcon(r.type, r.category_code);
          const on = sel.includes(r.id);
          const cost = rupees(r.cost);
          return (
            <li key={r.id} className={cn("transition", on ? "bg-brand-50/60" : "hover:bg-canvas/60")}>
              {/* Phones: a small card */}
              <div className="flex items-start gap-3 px-4 py-3.5 md:hidden">
                <input type="checkbox" aria-label={`Select ${r.asset_no}`} checked={on} onChange={() => toggle(r.id)} className={cn(box, "mt-3")} />
                <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl ring-1", categoryTile(r.category_code))}>
                  <Icon className="size-[18px]" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link href={`/asset/items/${r.id}`} className="inline-block rounded-lg bg-ink-900 px-2 py-0.5 font-mono text-xs font-semibold text-saffron-300 transition hover:bg-ink-800">
                        {r.asset_no}
                      </Link>
                      <p className="mt-1 truncate font-semibold text-ink-900">{r.type}</p>
                    </div>
                    <Badge tone={r.statusTone} dot className="shrink-0">
                      {r.statusLabel}
                    </Badge>
                  </div>
                  <Where r={r} className="mt-1.5 text-[13px]" />
                  <p className="mt-1 flex flex-wrap gap-x-2 text-xs text-muted">
                    <span>{r.category}</span>
                    {r.purchase_date && (
                      <span>
                        · Bought {formatDate(r.purchase_date, { month: "short", year: "numeric" })}
                        {r.age ? ` (${r.age})` : ""}
                      </span>
                    )}
                    {cost && <span className="num font-semibold text-body">· {cost}</span>}
                  </p>
                </div>
              </div>

              {/* Larger screens: one row that wraps instead of overflowing */}
              <div className="hidden flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3 md:flex">
                <input type="checkbox" aria-label={`Select ${r.asset_no}`} checked={on} onChange={() => toggle(r.id)} className={box} />
                <div className="flex min-w-[13rem] flex-1 items-center gap-3">
                  <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl ring-1", categoryTile(r.category_code))}>
                    <Icon className="size-[18px]" />
                  </span>
                  <div className="min-w-0">
                    <p className="flex min-w-0 items-center gap-2">
                      <Link href={`/asset/items/${r.id}`} className="shrink-0 rounded-lg bg-ink-900 px-2 py-0.5 font-mono text-xs font-semibold text-saffron-300 transition hover:bg-ink-800">
                        {r.asset_no}
                      </Link>
                      <span className="truncate font-semibold text-ink-900">{r.type}</span>
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted">{r.category}</p>
                  </div>
                </div>
                <Where r={r} className="w-52 shrink-0 text-[13px] lg:w-56" />
                <span className="w-28 shrink-0">
                  <Badge tone={r.statusTone} dot>
                    {r.statusLabel}
                  </Badge>
                </span>
                <span className="w-28 shrink-0 text-right">
                  <span className="num block text-sm font-semibold text-body">{cost ?? <span className="font-normal text-muted">—</span>}</span>
                  <span className="block whitespace-nowrap text-[11.5px] text-muted">
                    {r.purchase_date ? (
                      <>
                        {formatDate(r.purchase_date, { month: "short", year: "numeric" })}
                        {r.age ? ` · ${r.age}` : ""}
                      </>
                    ) : (
                      "Date not set"
                    )}
                  </span>
                </span>
              </div>
            </li>
          );
        })}
      </ul>

      <Dialog open={moving} onClose={() => setMoving(false)} title={`Move ${sel.length} asset${sel.length === 1 ? "" : "s"}`} description="Assign them to a room, the kitchen or another place, or send them back to the store.">
        <form action={action} className="space-y-4">
          <input type="hidden" name="ids" value={sel.join(",")} />
          <FormAlert state={state} />
          <Field label="Move to" htmlFor="move_loc" required error={state?.errors?.loc}>
            <LocationSelect id="move_loc" options={locations} required />
          </Field>
          <Field label="Note" htmlFor="move_note" hint="Optional, e.g. New student moved in">
            <Input id="move_note" name="note" maxLength={255} />
          </Field>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setMoving(false)} className={buttonClass("ghost")}>
              Cancel
            </button>
            <SubmitButton pendingText="Moving…">
              <ArrowRightLeft className="size-4" /> Move
            </SubmitButton>
          </div>
        </form>
      </Dialog>
    </>
  );
}
