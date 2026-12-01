"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { CalendarCheck2, RotateCcw } from "lucide-react";
import { FormAlert } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { MEAL_ICON } from "@/components/student/ui";
import { cn } from "@/lib/utils";
import { saveMenuAction } from "../waste/actions";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** Colour classes for one meal (from MEAL_COLORS, passed in by the page). */
export type MealColor = { tile: string; bar: string; soft: string; text: string; ring: string };
export type PlannerMeal = { code: string; name: string; time: string; color: MealColor };

const CARD_SHADOW = "shadow-[0_1px_2px_rgb(16_24_40/0.04),0_10px_30px_-14px_rgb(16_24_40/0.16)]";

/**
 * The week planner: 7 days × the meals of the day, every slot an inline text box.
 * Phones get one card per day; from tablet width up it is a grid with a column per meal.
 * Every slot is always in the form, because saving rewrites the whole week.
 */
export function MenuForm({ meals, menu, todayIdx, editable = true }: { meals: PlannerMeal[]; menu: Record<string, string>; todayIdx: number; editable?: boolean }) {
  const [state, action] = useActionState(saveMenuAction, null);
  const saved = useMemo(() => {
    const out: Record<string, string> = {};
    for (let d = 1; d <= 7; d++) for (const m of meals) out[`${d}_${m.code}`] = menu[`${d}_${m.code}`] ?? "";
    return out;
  }, [menu, meals]);
  const [values, setValues] = useState(saved);
  // A new menu from the server (after saving) is the new starting point
  useEffect(() => setValues(saved), [saved, state]);

  const changed = Object.keys(saved).filter((k) => (values[k] ?? "").trim() !== saved[k].trim()).length;
  const dishCount = (s: string) => s.split(/[,\n]/).filter((x) => x.trim()).length;

  return (
    <form action={action} onReset={() => setValues(saved)} className="space-y-4">
      <FormAlert state={state} />

      <div className="space-y-3 md:space-y-0 md:overflow-hidden md:rounded-[22px] md:border md:border-line/80 md:bg-white md:shadow-[0_1px_2px_rgb(16_24_40/0.04),0_10px_30px_-14px_rgb(16_24_40/0.16)]">
        {/* Meal column headers (tablet and up) */}
        <div className="hidden border-b border-line/80 bg-gradient-to-r from-brand-50/70 via-white to-saffron-50/40 md:grid md:grid-cols-[96px_repeat(4,minmax(0,1fr))] lg:grid-cols-[112px_repeat(4,minmax(0,1fr))]">
          <div className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-muted">Day</div>
          {meals.map((m) => {
            const Icon = MEAL_ICON[m.code];
            return (
              <div key={m.code} className="relative min-w-0 px-2.5 py-3">
                <span className={cn("absolute inset-x-2.5 top-0 h-1 rounded-b-full bg-gradient-to-r", m.color.bar)} aria-hidden />
                <div className="flex items-center gap-2">
                  <span className={cn("grid size-8 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-md", m.color.tile)}>{Icon && <Icon className="size-4" />}</span>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-ink-900">{m.name}</p>
                    <p className="truncate text-[11px] text-muted">{m.time}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {DAYS.map((day, i) => {
          const d = i + 1;
          const isToday = d === todayIdx;
          const set = meals.filter((m) => (values[`${d}_${m.code}`] ?? "").trim()).length;
          return (
            <section
              key={day}
              aria-label={day}
              className={cn(
                "overflow-hidden rounded-[22px] border bg-white md:grid md:grid-cols-[96px_repeat(4,minmax(0,1fr))] md:overflow-visible md:rounded-none md:border-0 md:border-b md:border-line/80 md:shadow-none md:last:border-b-0 lg:grid-cols-[112px_repeat(4,minmax(0,1fr))]",
                CARD_SHADOW,
                isToday ? "border-brand-300 ring-2 ring-brand-100 md:bg-brand-50/40 md:ring-0" : "border-line/80"
              )}
            >
              {/* Day */}
              <div className={cn("relative flex items-center justify-between gap-2 border-b border-line/70 px-4 py-3 md:block md:border-b-0 md:py-3.5", isToday ? "bg-brand-50/70 md:bg-transparent" : "bg-canvas/50 md:bg-transparent")}>
                {isToday && <span className="absolute inset-y-0 left-0 hidden w-1 bg-gradient-to-b from-brand-400 to-brand-600 md:block" aria-hidden />}
                <div className="flex items-center gap-2 md:block">
                  <p className={cn("font-semibold", isToday ? "text-brand-800" : "text-ink-900")}>
                    <span className="md:hidden">{day}</span>
                    <span className="hidden md:inline lg:hidden">{day.slice(0, 3)}</span>
                    <span className="hidden lg:inline">{day}</span>
                  </p>
                  {isToday && <span className="rounded-full bg-brand-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white md:mt-1 md:inline-block">Today</span>}
                </div>
                <p className={cn("text-[11px] font-semibold md:mt-1.5", set === meals.length ? "text-emerald-700" : set === 0 ? "text-rose-600" : "text-muted")}>
                  {set === meals.length ? (
                    <span className="inline-flex items-center gap-1">
                      <CalendarCheck2 className="size-3.5" /> All set
                    </span>
                  ) : (
                    `${set} of ${meals.length} set`
                  )}
                </p>
              </div>

              {/* Meals */}
              <div className="divide-y divide-line/60 md:contents">
                {meals.map((m) => {
                  const key = `${d}_${m.code}`;
                  const v = values[key] ?? "";
                  const empty = !v.trim();
                  const dirty = v.trim() !== saved[key].trim();
                  const Icon = MEAL_ICON[m.code];
                  return (
                    <label key={m.code} className="flex items-start gap-3 px-4 py-3 md:block md:min-w-0 md:px-1.5 md:py-2">
                      <span className={cn("mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-sm md:hidden", m.color.tile)}>{Icon && <Icon className="size-4" />}</span>
                      <span className="block min-w-0 flex-1">
                        <span className="mb-1 flex items-center justify-between gap-2 md:hidden">
                          <span className={cn("text-[11px] font-bold uppercase tracking-wider", m.color.text)}>{m.name}</span>
                          <span className="text-[11px] text-muted">{m.time}</span>
                        </span>
                        <span className="relative block">
                          <textarea
                            name={key}
                            defaultValue={menu[key] ?? ""}
                            onChange={(e) => {
                              const next = e.target.value;
                              setValues((all) => ({ ...all, [key]: next }));
                            }}
                            rows={2}
                            placeholder={editable ? "Add dishes, separated by commas" : "Not set"}
                            className={cn(
                              "block w-full resize-none rounded-xl border px-2.5 py-2 text-[13px] leading-snug text-body transition placeholder:text-ink-300 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-100",
                              dirty
                                ? "border-saffron-300 bg-saffron-50/70"
                                : empty
                                  ? "border-dashed border-line-strong bg-white hover:border-brand-300"
                                  : cn("border-transparent hover:border-line-strong", isToday ? "bg-white/80" : "bg-canvas/60")
                            )}
                          />
                          {dirty && <span className="pointer-events-none absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-saffron-500 ring-2 ring-white" title="Not saved yet" />}
                        </span>
                        {!empty && <span className="mt-1 block text-[10.5px] font-medium text-muted md:px-1">{dishCount(v)} dish{dishCount(v) === 1 ? "" : "es"}</span>}
                      </span>
                    </label>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {editable && (
        <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white/90 p-3 shadow-pop backdrop-blur">
          <p className="flex min-w-0 items-center gap-2 pl-1 text-sm text-muted">
            {changed ? (
              <>
                <span className="size-2 shrink-0 rounded-full bg-saffron-500" />
                <span>
                  <b className="text-body">{changed}</b> meal{changed === 1 ? "" : "s"} changed, not saved yet
                </span>
              </>
            ) : (
              <span>Tap a meal to change it. Separate dishes with commas.</span>
            )}
          </p>
          <div className="ml-auto flex items-center gap-2">
            {changed > 0 && (
              <button type="reset" className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-muted transition hover:bg-black/5 hover:text-body">
                <RotateCcw className="size-4" /> Undo
              </button>
            )}
            <SubmitButton pendingText="Saving…">Save menu</SubmitButton>
          </div>
        </div>
      )}
    </form>
  );
}
