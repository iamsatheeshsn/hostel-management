"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { ArrowRightLeft, Tags, X } from "lucide-react";
import type { LocationOptions } from "@/lib/assets";
import { Badge, type Tone } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { Field, FormAlert, Input } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { buttonClass } from "@/components/ui/button";
import { LocationSelect } from "@/components/assets/location-select";
import { cn, formatDate } from "@/lib/utils";
import { moveAssetsAction } from "../actions";

export type RegisterRow = {
  id: number;
  asset_no: string;
  type: string;
  category: string;
  location: string | null;
  block: string | null;
  status: string;
  statusLabel: string;
  statusTone: Tone;
  purchase_date: string | null;
};

/** Asset table with row selection: move the selected assets or print their labels. */
export function RegisterTable({ rows, locations, canMove = true }: { rows: RegisterRow[]; locations: LocationOptions; canMove?: boolean }) {
  const [sel, setSel] = useState<number[]>([]);
  const [moving, setMoving] = useState(false);
  const [state, action] = useActionState(moveAssetsAction, null);
  const all = rows.length > 0 && sel.length === rows.length;
  const toggle = (id: number) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  useEffect(() => {
    if (state?.ok) {
      setSel([]);
      const t = setTimeout(() => setMoving(false), 900);
      return () => clearTimeout(t);
    }
  }, [state]);

  return (
    <>
      {sel.length > 0 && (
        <div className="sticky top-[76px] z-10 flex flex-wrap items-center gap-2 border-b border-brand-200 bg-brand-50/95 px-4 py-2.5 backdrop-blur sm:px-5">
          <span className="text-sm font-semibold text-brand-900">{sel.length} selected</span>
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
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead>
            <tr className="border-b border-brand-100 bg-gradient-to-b from-brand-50/90 to-brand-50/40 text-[11px] font-bold uppercase tracking-wider text-brand-800/70">
              <th className="w-12 px-5 py-3">
                <input type="checkbox" aria-label="Select all on this page" checked={all} onChange={() => setSel(all ? [] : rows.map((r) => r.id))} className="size-4 accent-brand-600" />
              </th>
              <th className="px-3 py-3">Asset no.</th>
              <th className="px-3 py-3">Item</th>
              <th className="px-3 py-3">Location</th>
              <th className="px-3 py-3">Status</th>
              <th className="px-5 py-3">Bought</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={cn("border-b border-line transition", sel.includes(r.id) ? "bg-brand-50/60" : "hover:bg-canvas/60")}>
                <td className="px-5 py-3">
                  <input type="checkbox" aria-label={`Select ${r.asset_no}`} checked={sel.includes(r.id)} onChange={() => toggle(r.id)} className="size-4 accent-brand-600" />
                </td>
                <td className="px-3 py-3">
                  <Link href={`/asset/items/${r.id}`} className="rounded-lg bg-ink-900 px-2.5 py-1 font-mono text-xs font-semibold text-saffron-300 transition hover:bg-ink-800">
                    {r.asset_no}
                  </Link>
                </td>
                <td className="px-3 py-3">
                  <span className="block font-semibold text-ink-900">{r.type}</span>
                  <span className="block text-xs text-muted">{r.category}</span>
                </td>
                <td className="px-3 py-3">
                  {r.location ? (
                    <>
                      <span className="block font-medium text-body">{r.location}</span>
                      {r.block && <span className="block text-xs text-muted">{r.block}</span>}
                    </>
                  ) : (
                    <span className="text-muted">In store</span>
                  )}
                </td>
                <td className="px-3 py-3">
                  <Badge tone={r.statusTone} dot>
                    {r.statusLabel}
                  </Badge>
                </td>
                <td className="whitespace-nowrap px-5 py-3 text-muted">{r.purchase_date ? formatDate(r.purchase_date) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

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
