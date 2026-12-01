"use client";

import { useActionState, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { FormAlert, Input, Select } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmButton } from "@/components/ui/confirm";
import { cn } from "@/lib/utils";
import { saveProductionAction } from "../actions";

type Row = { key: number; dish: string; prepared: string; wasted: string; reason: string };

export function ProductionForm({
  date,
  meal,
  initial,
  plate,
  served,
  reasons,
}: {
  date: string;
  meal: string;
  initial: { dish: string; prepared: number | null; wasted: number | null; reason: string | null }[];
  plate: number | null;
  served: number;
  reasons: { value: string; label: string }[];
}) {
  const firstReason = reasons[0]?.value ?? "";
  const [state, action] = useActionState(saveProductionAction, null);
  const [rows, setRows] = useState<Row[]>(() =>
    (initial.length ? initial : [{ dish: "", prepared: null, wasted: null, reason: null }]).map((r, i) => ({
      key: i + 1,
      dish: r.dish,
      prepared: r.prepared == null ? "" : String(r.prepared),
      wasted: r.wasted == null ? "" : String(r.wasted),
      reason: r.reason ?? firstReason,
    }))
  );
  const [plateKg, setPlateKg] = useState(plate == null ? "" : String(plate));
  const set = (key: number, patch: Partial<Row>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const prepared = rows.reduce((a, r) => a + (Number(r.prepared) || 0), 0);
  const cooked = rows.reduce((a, r) => a + (Number(r.wasted) || 0), 0);
  const total = cooked + (Number(plateKg) || 0);

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="prod_date" value={date} />
      <input type="hidden" name="meal_code" value={meal} />
      <input type="hidden" name="rows" value={JSON.stringify(rows.map(({ dish, prepared, wasted, reason }) => ({ dish, prepared, wasted, reason })))} />
      <FormAlert state={state} />

      <Card className="overflow-hidden">
        <div className="hidden grid-cols-[1fr_130px_130px_80px_190px_40px] gap-3 border-b border-line bg-canvas/60 px-5 py-2.5 text-[11px] font-bold uppercase tracking-wider text-muted xl:grid">
          <span>Dish</span>
          <span>Prepared (kg)</span>
          <span>Wasted (kg)</span>
          <span className="text-right">Share</span>
          <span>Reason</span>
          <span />
        </div>
        <div className="divide-y divide-line">
          {rows.map((r) => {
            const p = Number(r.prepared) || 0;
            const waste = r.wasted === "" ? null : Number(r.wasted);
            const bad = waste != null && (waste < 0 || (p > 0 && waste > p));
            return (
              <div key={r.key} className="grid grid-cols-2 items-center gap-3 px-5 py-3.5 xl:grid-cols-[1fr_130px_130px_80px_190px_40px]">
                <div className="col-span-2 flex items-center gap-2 xl:contents">
                  <Input aria-label="Dish" value={r.dish} onChange={(e) => set(r.key, { dish: e.target.value })} placeholder="Dish, e.g. Rice" />
                  <ConfirmButton
                    onConfirm={() => setRows((all) => (all.length > 1 ? all.filter((x) => x.key !== r.key) : all))}
                    disabled={rows.length < 2}
                    title={r.dish ? `Remove ${r.dish}?` : "Remove this dish?"}
                    message="The dish and its kg figures will be taken off this meal's entry."
                    confirmLabel="Remove dish"
                    className="grid size-9 shrink-0 place-items-center justify-self-end rounded-lg text-muted hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 disabled:hover:bg-transparent xl:order-last"
                    label="Remove dish"
                  >
                    <Trash2 className="size-4" />
                  </ConfirmButton>
                </div>
                <Input aria-label="Prepared kg" type="number" step="0.1" min="0" inputMode="decimal" value={r.prepared} onChange={(e) => set(r.key, { prepared: e.target.value })} placeholder="Prepared kg" />
                <Input aria-label="Wasted kg" type="number" step="0.1" min="0" inputMode="decimal" value={r.wasted} onChange={(e) => set(r.key, { wasted: e.target.value })} placeholder="Wasted kg" invalid={bad} />
                <p className={cn("font-semibold tabular-nums xl:text-right", bad ? "text-rose-600" : waste && waste > 0 ? "text-saffron-700" : "text-muted")}>
                  <span className="text-xs font-medium text-muted xl:hidden">Share wasted: </span>
                  {bad ? "Too high" : waste == null || !p ? "—" : `${Math.round((waste / p) * 100)}%`}
                </p>
                <Select aria-label="Reason" value={r.reason} onChange={(e) => set(r.key, { reason: e.target.value })} disabled={!waste || waste <= 0} className="h-10 text-[13px]">
                  {reasons.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              </div>
            );
          })}
        </div>
        <div className="border-t border-line px-5 py-3">
          <button type="button" onClick={() => setRows((all) => [...all, { key: Date.now(), dish: "", prepared: "", wasted: "", reason: firstReason }])} className="inline-flex items-center gap-2 text-sm font-semibold text-brand-700">
            <Plus className="size-4" /> Add dish
          </button>
        </div>
      </Card>

      <Card className="grid gap-5 p-5 md:grid-cols-[1fr_auto]">
        <div className="max-w-xs">
          <label htmlFor="plate_kg" className="block text-[13px] font-semibold text-body">
            Plate / bin waste (kg)
          </label>
          <p className="mb-2 text-xs text-muted">Optional. Food left on plates, weighed after the meal.</p>
          <Input id="plate_kg" name="plate_kg" type="number" step="0.1" min="0" inputMode="decimal" value={plateKg} onChange={(e) => setPlateKg(e.target.value)} />
        </div>
        <div className="grid grid-cols-3 gap-6 self-end text-center">
          {[
            ["Prepared", `${prepared.toFixed(1)} kg`],
            ["Wasted", `${total.toFixed(1)} kg`],
            ["Per student", served ? `${((total * 1000) / served).toFixed(0)} g` : "—"],
          ].map(([k, v]) => (
            <div key={k}>
              <p className={cn("num text-2xl font-semibold", k === "Wasted" && total > 0 ? "text-saffron-600" : "text-ink-900")}>{v}</p>
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{k}</p>
            </div>
          ))}
        </div>
      </Card>

      <div className="sticky bottom-4 z-10 flex items-center justify-between gap-3 rounded-2xl border border-line bg-white/90 p-3 shadow-pop backdrop-blur">
        <p className="pl-2 text-sm text-muted">
          Enter what was cooked and what was thrown away. {served} student{served === 1 ? "" : "s"} were served.
        </p>
        <SubmitButton pendingText="Saving…">Save</SubmitButton>
      </div>
    </form>
  );
}
