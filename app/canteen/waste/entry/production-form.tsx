"use client";

import { useActionState, useState } from "react";
import { CheckCircle2, Plus, Trash2, Users, UtensilsCrossed } from "lucide-react";
import { FormAlert } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmButton } from "@/components/ui/confirm";
import { MEAL_ICON } from "@/components/student/ui";
import { cn } from "@/lib/utils";
import { saveProductionAction } from "../actions";

type Row = { key: number; dish: string; prepared: string; wasted: string; reason: string };
/** Colour classes for the meal (from MEAL_COLORS, passed in by the page). */
type MealColor = { tile: string; bar: string; soft: string; text: string; ring: string };

/** Green when little is wasted, amber when it creeps up, rose when it is high (share of prepared, in %). */
const tone = (share: number) =>
  share < 5
    ? { text: "text-emerald-700", bar: "from-emerald-400 to-teal-600" }
    : share < 10
      ? { text: "text-amber-700", bar: "from-amber-300 to-orange-500" }
      : { text: "text-rose-600", bar: "from-rose-400 to-pink-600" };

const NUM =
  "h-14 w-full rounded-xl border bg-white pl-3.5 pr-11 text-xl font-semibold tabular-nums text-ink-900 placeholder:text-base placeholder:font-normal placeholder:text-ink-300 transition focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100 disabled:bg-canvas";

/** A big number box with "kg" inside it. */
function KgInput({ label, invalid, action, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; invalid?: boolean; action?: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="mb-1 flex h-6 items-center justify-between gap-2">
        <label htmlFor={props.id} className={cn("text-[11px] font-bold uppercase tracking-wider", invalid ? "text-rose-700" : "text-muted")}>
          {label}
        </label>
        {action}
      </div>
      <div className="relative">
        <input type="number" step="0.1" min="0" inputMode="decimal" aria-invalid={invalid || undefined} className={cn(NUM, invalid ? "border-rose-400 bg-rose-50/50 focus:border-rose-500 focus:ring-rose-100" : "border-line-strong")} {...props} />
        <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted">kg</span>
      </div>
    </div>
  );
}

export function ProductionForm({
  date,
  meal,
  initial,
  plate,
  served,
  reasons,
  mealName,
  dateLabel,
  color,
  saved,
}: {
  date: string;
  meal: string;
  initial: { dish: string; prepared: number | null; wasted: number | null; reason: string | null }[];
  plate: number | null;
  served: number;
  reasons: { value: string; label: string }[];
  mealName?: string;
  dateLabel?: string;
  color?: MealColor;
  saved?: boolean;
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
  const share = prepared ? (total / prepared) * 100 : null;
  const t = share === null ? null : tone(share);
  const Icon = MEAL_ICON[meal] ?? UtensilsCrossed;
  const c = color;

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="prod_date" value={date} />
      <input type="hidden" name="meal_code" value={meal} />
      <input type="hidden" name="rows" value={JSON.stringify(rows.map(({ dish, prepared, wasted, reason }) => ({ dish, prepared, wasted, reason })))} />
      <FormAlert state={state} />

      {/* The meal and its running totals */}
      <section className="relative overflow-clip rounded-[22px] border border-line/80 bg-white shadow-[0_1px_2px_rgb(16_24_40/0.04),0_10px_30px_-14px_rgb(16_24_40/0.16)]">
        {c && <span className={cn("absolute inset-x-0 top-0 h-1 bg-gradient-to-r", c.bar)} aria-hidden />}
        <div className="flex flex-col gap-4 p-4 sm:p-5 md:flex-row md:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className={cn("grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-lg", c?.tile ?? "from-brand-400 to-brand-600")}>
              <Icon className="size-6" />
            </span>
            <div className="min-w-0">
              <p className="truncate font-display text-xl font-semibold text-ink-900">
                {mealName ?? "Meal"}
                {dateLabel && <span className="font-sans text-sm font-medium text-muted"> · {dateLabel}</span>}
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                <span className="inline-flex items-center gap-1">
                  <Users className="size-3.5" /> {served} student{served === 1 ? "" : "s"} served
                </span>
                {saved ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 ring-1 ring-emerald-200">
                    <CheckCircle2 className="size-3" /> Entered · editing
                  </span>
                ) : (
                  <span className="rounded-full bg-saffron-50 px-2 py-0.5 font-semibold text-saffron-800 ring-1 ring-saffron-200">Not entered yet</span>
                )}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-4 gap-2 md:w-[400px] md:shrink-0">
            {[
              { k: "Prepared", v: `${prepared.toFixed(1)}`, u: "kg", cls: "text-ink-900" },
              { k: "Wasted", v: `${total.toFixed(1)}`, u: "kg", cls: total > 0 ? "text-saffron-600" : "text-ink-900" },
              { k: "Wasted %", v: share === null ? "—" : `${share.toFixed(0)}`, u: share === null ? "" : "%", cls: t?.text ?? "text-muted" },
              { k: "Per student", v: served ? `${((total * 1000) / served).toFixed(0)}` : "—", u: served ? "g" : "", cls: "text-ink-900" },
            ].map((s) => (
              <div key={s.k} className="min-w-0 rounded-xl bg-canvas/70 px-2 py-2 text-center ring-1 ring-line/70">
                <p className={cn("num truncate text-lg font-semibold leading-tight", s.cls)}>
                  {s.v}
                  <span className="ml-0.5 text-xs font-medium text-muted">{s.u}</span>
                </p>
                <p className="truncate text-[10px] font-bold uppercase tracking-wide text-muted">{s.k}</p>
              </div>
            ))}
          </div>
        </div>
        {share !== null && (
          <div className={cn("h-1.5", c?.soft ?? "bg-canvas")}>
            <div className={cn("h-full bg-gradient-to-r transition-all", t?.bar)} style={{ width: `${Math.min(100, share)}%` }} />
          </div>
        )}
      </section>

      {/* One card per dish */}
      <div className="grid gap-3 md:grid-cols-2">
        {rows.map((r, idx) => {
          const p = Number(r.prepared) || 0;
          const waste = r.wasted === "" ? null : Number(r.wasted);
          const bad = waste != null && (waste < 0 || (p > 0 && waste > p));
          const pctW = waste != null && p > 0 && !bad ? (waste / p) * 100 : null;
          const rt = pctW === null ? null : tone(pctW);
          const filled = p > 0 && waste != null && !bad;
          return (
            <div
              key={r.key}
              className={cn(
                "rounded-[20px] border bg-white p-4 shadow-[0_1px_2px_rgb(16_24_40/0.04),0_8px_24px_-14px_rgb(16_24_40/0.16)] transition",
                bad ? "border-rose-300 ring-2 ring-rose-100" : filled ? "border-emerald-200" : "border-line/80"
              )}
            >
              <div className="flex items-center gap-2">
                <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg text-xs font-bold", filled ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200" : cn(c?.soft ?? "bg-canvas", c?.text ?? "text-muted"))}>
                  {filled ? <CheckCircle2 className="size-4" /> : idx + 1}
                </span>
                <input
                  aria-label="Dish"
                  value={r.dish}
                  onChange={(e) => set(r.key, { dish: e.target.value })}
                  placeholder="Dish, e.g. Rice"
                  className="h-11 min-w-0 flex-1 rounded-xl border border-transparent bg-canvas/60 px-3 text-[15px] font-semibold text-ink-900 placeholder:font-normal placeholder:text-ink-300 transition hover:border-line-strong focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-100"
                />
                <ConfirmButton
                  onConfirm={() => setRows((all) => (all.length > 1 ? all.filter((x) => x.key !== r.key) : all))}
                  disabled={rows.length < 2}
                  title={r.dish ? `Remove ${r.dish}?` : "Remove this dish?"}
                  message="The dish and its kg figures will be taken off this meal's entry."
                  confirmLabel="Remove dish"
                  className="grid size-10 shrink-0 place-items-center rounded-xl text-muted hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 disabled:hover:bg-transparent"
                  label="Remove dish"
                >
                  <Trash2 className="size-4" />
                </ConfirmButton>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3">
                <KgInput id={`prep-${r.key}`} label="Prepared" aria-label="Prepared kg" value={r.prepared} onChange={(e) => set(r.key, { prepared: e.target.value })} placeholder="0.0" />
                <KgInput
                  id={`waste-${r.key}`}
                  label="Wasted"
                  aria-label="Wasted kg"
                  value={r.wasted}
                  onChange={(e) => set(r.key, { wasted: e.target.value })}
                  placeholder="0.0"
                  invalid={bad}
                  action={
                    r.wasted === "" ? (
                      <button type="button" onClick={() => set(r.key, { wasted: "0" })} className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700 ring-1 ring-emerald-200 transition hover:bg-emerald-100">
                        None
                      </button>
                    ) : null
                  }
                />
              </div>

              <div className="mt-3 flex items-center gap-3">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-canvas ring-1 ring-inset ring-line/70">
                  {bad ? <div className="h-full w-full rounded-full bg-rose-500" /> : pctW !== null && <div className={cn("h-full rounded-full bg-gradient-to-r transition-all", rt?.bar)} style={{ width: `${Math.max(pctW > 0 ? 3 : 0, Math.min(100, pctW))}%` }} />}
                </div>
                <p className={cn("w-24 shrink-0 text-right text-sm font-semibold tabular-nums", bad ? "text-rose-600" : rt ? rt.text : "text-muted")}>{bad ? "Too high" : pctW === null ? "— wasted" : `${Math.round(pctW)}% wasted`}</p>
              </div>
              {bad && <p className="mt-1.5 text-xs font-medium text-rose-600">Wasted can&apos;t be more than prepared.</p>}

              {waste != null && waste > 0 ? (
                <div className="mt-3">
                  <label htmlFor={`reason-${r.key}`} className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-muted">
                    Why was it wasted?
                  </label>
                  <select
                    id={`reason-${r.key}`}
                    aria-label="Reason"
                    value={r.reason}
                    onChange={(e) => set(r.key, { reason: e.target.value })}
                    className="h-11 w-full rounded-xl border border-line-strong bg-white px-3 pr-8 text-sm text-body transition focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100"
                  >
                    {reasons.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => setRows((all) => [...all, { key: Date.now(), dish: "", prepared: "", wasted: "", reason: firstReason }])}
          className="flex min-h-24 items-center justify-center gap-2 rounded-[20px] border-2 border-dashed border-line-strong bg-white/50 p-4 text-sm font-semibold text-brand-700 transition hover:border-brand-300 hover:bg-brand-50/40"
        >
          <Plus className="size-4" /> Add dish
        </button>
      </div>

      {/* Plate waste */}
      <section className="flex flex-col gap-4 rounded-[22px] border border-line/80 bg-white p-4 shadow-[0_1px_2px_rgb(16_24_40/0.04),0_10px_30px_-14px_rgb(16_24_40/0.16)] sm:flex-row sm:items-end sm:p-5">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-600 ring-1 ring-rose-100">
            <Trash2 className="size-[18px]" />
          </span>
          <div className="min-w-0">
            <label htmlFor="plate_kg" className="block text-[15px] font-semibold text-ink-900">
              Plate / bin waste
            </label>
            <p className="text-xs text-muted">Optional. Food left on plates, weighed after the meal.</p>
          </div>
        </div>
        <div className="relative sm:w-48">
          <input id="plate_kg" name="plate_kg" type="number" step="0.1" min="0" inputMode="decimal" value={plateKg} onChange={(e) => setPlateKg(e.target.value)} placeholder="0.0" className={cn(NUM, "border-line-strong")} />
          <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted">kg</span>
        </div>
      </section>

      {/* Save */}
      <div className="sticky bottom-4 z-10 flex items-center justify-between gap-3 rounded-2xl border border-line bg-white/90 p-3 shadow-pop backdrop-blur">
        <div className="min-w-0 pl-1.5 leading-tight">
          <p className="truncate text-sm font-semibold text-ink-900">
            <span className="num">{total.toFixed(1)} kg</span> wasted
            {share !== null && <span className={cn("ml-1.5", t?.text)}>· {share.toFixed(0)}%</span>}
          </p>
          <p className="truncate text-xs text-muted">
            of {prepared.toFixed(1)} kg cooked · {served} served
          </p>
        </div>
        <SubmitButton pendingText="Saving…" size="lg" className="shrink-0">
          Save
        </SubmitButton>
      </div>
    </form>
  );
}
