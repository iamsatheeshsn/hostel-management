"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, CheckCircle2, Lock, Moon, Plane, Sparkles, UserCheck, UserX, Utensils, X } from "lucide-react";
import { StudentPhoto } from "@/components/student-photo";
import { MEAL_ICON } from "@/components/student/ui";
import { FormAlert } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/utils";
import type { RoundStudent } from "@/lib/round";
import { saveRoomRoundAction } from "@/app/round-actions";

/** A meal of the day, with its colour classes (from MEAL_COLORS, passed in by the server page). */
type Meal = { code: string; name: string; tone?: { tile: string; soft: string; text: string; ring: string } };
type Entry = { studentId: number; presence: "present" | "absent"; meals: Record<string, boolean> };

export function RoomRoundForm({
  roomId,
  students,
  photos = {},
  meals,
  locked,
  lateEdit = false,
  cutoff,
  nextHref,
  doneHref,
}: {
  roomId: number;
  students: RoundStudent[];
  /** Photo version per student id (null when there is no photo). */
  photos?: Record<number, number | null>;
  meals: Meal[];
  locked: boolean;
  /** The round has closed but this person (the admin) may still change it: a reason is required (FH-08). */
  lateEdit?: boolean;
  /** Cut-off time, shown with the late-change note */
  cutoff?: string;
  nextHref: string | null;
  doneHref: string;
}) {
  const router = useRouter();
  const [state, action] = useActionState(saveRoomRoundAction, null);
  const [entries, setEntries] = useState<Entry[]>(() =>
    students.map((s) => ({
      studentId: s.id,
      presence: s.presence ?? "present",
      meals: Object.fromEntries(meals.map((m) => [m.code, s.status === "on_leave" ? false : s.avail[m.code as keyof typeof s.avail] ? !!s.avail[m.code as keyof typeof s.avail]!.available : true])),
    }))
  );

  useEffect(() => {
    if (state?.ok) router.push(nextHref ?? doneHref);
  }, [state, nextHref, doneHref, router]);

  const update = (i: number, fn: (e: Entry) => Entry) => setEntries((all) => all.map((e, j) => (j === i ? fn(e) : e)));

  const absent = entries.filter((e) => e.presence === "absent").length;
  const present = entries.length - absent;
  const booked = entries.reduce((a, e) => a + Object.values(e.meals).filter(Boolean).length, 0);

  return (
    <form action={action} className="space-y-4 pb-40 sm:pb-28">
      <input type="hidden" name="room_id" value={roomId} />
      <input type="hidden" name="entries" value={JSON.stringify(entries)} />
      {locked && (
        <div className="flex items-center gap-2.5 rounded-2xl bg-saffron-50 px-4 py-3 text-sm font-medium text-saffron-700 ring-1 ring-saffron-100">
          <Lock className="size-4 shrink-0" /> Headcount is closed for tonight. Only the admin can make late changes.
        </div>
      )}
      {lateEdit && (
        <div className="space-y-2 rounded-2xl bg-amber-50 px-4 py-3 ring-1 ring-amber-200">
          <p className="flex items-center gap-2 text-sm font-semibold text-amber-800">
            <Lock className="size-4 shrink-0" /> The round closed{cutoff ? ` at ${cutoff}` : ""}. A late change needs a reason; it is kept in the Activity log.
          </p>
          <input
            name="late_reason"
            required
            minLength={3}
            maxLength={200}
            placeholder="Reason for the late change (for example: student came back at 11 PM)"
            className="h-11 w-full rounded-xl border border-amber-200 bg-white px-3.5 text-sm text-body outline-none placeholder:text-ink-300 focus:border-amber-400 focus:ring-4 focus:ring-amber-100"
          />
          {state?.errors?.late_reason && <p className="text-xs font-medium text-rose-600">{state.errors.late_reason}</p>}
        </div>
      )}
      {state && !state.ok && <FormAlert state={state} />}

      <div className="grid items-start gap-4 xl:grid-cols-2 2xl:grid-cols-3">
        {students.map((s, i) => {
          const e = entries[i];
          const onLeave = s.status === "on_leave";
          const premarked = Object.values(s.avail).some((a) => a?.source === "student");
          const isAbsent = e.presence === "absent";
          const veg = s.food_preference === "veg";
          const nMeals = Object.values(e.meals).filter(Boolean).length;
          return (
            <div
              key={s.id}
              className={cn(
                "relative animate-fade-up overflow-hidden rounded-[22px] border bg-white shadow-[0_1px_2px_rgb(16_24_40/0.04),0_10px_30px_-14px_rgb(16_24_40/0.16)] transition-colors",
                isAbsent ? "border-rose-200" : "border-line/80"
              )}
            >
              <span
                className={cn("absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b", isAbsent ? "from-rose-400 to-pink-600" : onLeave ? "from-amber-300 to-orange-500" : "from-emerald-400 to-teal-600")}
                aria-hidden
              />

              {/* Who */}
              <div className={cn("flex items-center gap-3 py-3.5 pl-5 pr-4", isAbsent ? "bg-gradient-to-r from-rose-50 to-white" : "bg-gradient-to-r from-canvas/70 to-white")}>
                <StudentPhoto id={s.id} name={s.full_name} v={photos[s.id]} size="lg" square className="shadow-sm ring-2 ring-white" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold text-body">{s.full_name}</p>
                  <p className="truncate text-xs text-muted">
                    Bed <span className="num font-semibold text-body">{s.bed_no}</span> · {s.reg_no}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ring-1",
                        veg ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-rose-50 text-rose-700 ring-rose-200"
                      )}
                    >
                      <span className={cn("grid size-3 place-items-center rounded-[3px] border", veg ? "border-emerald-600" : "border-rose-600")} aria-hidden>
                        <span className={cn("size-1.5 rounded-full", veg ? "bg-emerald-600" : "bg-rose-600")} />
                      </span>
                      {veg ? "Veg" : "Non-veg"}
                    </span>
                    {onLeave && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700 ring-1 ring-amber-200">
                        <Plane className="size-3" /> On leave
                      </span>
                    )}
                    {!onLeave && premarked && !s.presence && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-700 ring-1 ring-sky-200">
                        <Sparkles className="size-3" /> Self-marked
                      </span>
                    )}
                    {s.presence && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-canvas px-2 py-0.5 text-[11px] font-semibold text-muted ring-1 ring-line">
                        <CheckCircle2 className="size-3 text-emerald-600" /> Saved
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* In room tonight */}
              <div className="pl-5 pr-4 pt-3.5">
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted">In room tonight</p>
                <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-canvas p-1.5 ring-1 ring-line/70">
                  {(["present", "absent"] as const).map((p) => {
                    const on = e.presence === p;
                    return (
                      <button
                        key={p}
                        type="button"
                        disabled={locked}
                        onClick={() => update(i, (x) => ({ ...x, presence: p }))}
                        className={cn(
                          "flex h-14 items-center justify-center gap-2 rounded-xl text-[15px] font-bold transition active:scale-[0.98] disabled:cursor-not-allowed",
                          on
                            ? p === "present"
                              ? "bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-600/25"
                              : "bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-md shadow-rose-600/25"
                            : "text-muted hover:bg-white hover:text-body"
                        )}
                        aria-pressed={on}
                      >
                        {p === "present" ? <UserCheck className="size-5" /> : <UserX className="size-5" />}
                        {p === "present" ? "Present" : "Absent"}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tomorrow's meals */}
              <div className="pb-4 pl-5 pr-4 pt-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                    Tomorrow&apos;s meals <span className="num normal-case tracking-normal text-ink-400">· {nMeals}/{meals.length}</span>
                  </p>
                  {!onLeave && !locked && (
                    <div className="flex gap-1 text-xs font-semibold">
                      <button
                        type="button"
                        className="rounded-lg px-2.5 py-1.5 text-brand-700 ring-1 ring-brand-100 hover:bg-brand-50"
                        onClick={() => update(i, (x) => ({ ...x, meals: Object.fromEntries(meals.map((m) => [m.code, true])) }))}
                      >
                        All
                      </button>
                      <button
                        type="button"
                        className="rounded-lg px-2.5 py-1.5 text-rose-700 ring-1 ring-rose-100 hover:bg-rose-50"
                        onClick={() => update(i, (x) => ({ ...x, meals: Object.fromEntries(meals.map((m) => [m.code, false])) }))}
                      >
                        None
                      </button>
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-[repeat(auto-fit,minmax(68px,1fr))] gap-2">
                  {meals.map((m) => {
                    const on = e.meals[m.code];
                    const Icon = MEAL_ICON[m.code] ?? Utensils;
                    return (
                      <button
                        key={m.code}
                        type="button"
                        disabled={locked || onLeave}
                        onClick={() => update(i, (x) => ({ ...x, meals: { ...x.meals, [m.code]: !x.meals[m.code] } }))}
                        className={cn(
                          "relative flex min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl px-1.5 py-2.5 text-center text-xs font-semibold ring-1 transition active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60",
                          on ? cn(m.tone?.soft ?? "bg-brand-50", m.tone?.text ?? "text-brand-800", m.tone?.ring ?? "ring-brand-200") : "bg-white text-muted ring-line"
                        )}
                        aria-pressed={on}
                      >
                        <span
                          className={cn(
                            "grid size-9 place-items-center rounded-xl transition",
                            on ? cn("bg-gradient-to-br text-white shadow-md", m.tone?.tile ?? "from-brand-400 to-brand-600") : "bg-canvas text-ink-300"
                          )}
                        >
                          <Icon className="size-[18px]" />
                        </span>
                        <span className={cn("w-full truncate leading-tight", !on && "line-through decoration-ink-300")}>{m.name}</span>
                        <span
                          className={cn("absolute right-1.5 top-1.5 grid size-4 place-items-center rounded-full", on ? "bg-white text-emerald-600 shadow-sm" : "bg-canvas text-ink-300")}
                          aria-hidden
                        >
                          {on ? <Check className="size-3" strokeWidth={3} /> : <X className="size-3" strokeWidth={3} />}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {onLeave && <p className="mt-2 text-xs text-amber-700">On leave, so no meals are booked for tomorrow.</p>}
              </div>
            </div>
          );
        })}
      </div>

      {students.length === 0 && (
        <div className="rounded-3xl border border-dashed border-line-strong bg-white p-10 text-center text-sm text-muted">
          <Moon className="mx-auto mb-3 size-6 text-ink-300" /> Nobody lives in this room right now.
        </div>
      )}

      {!locked && students.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white/95 p-3 shadow-[0_-12px_30px_-18px_rgb(16_24_40/0.35)] backdrop-blur lg:left-[272px]">
          <div className="flex flex-col gap-2.5 px-1 sm:flex-row sm:items-center sm:gap-4 lg:px-5">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-[13px] font-semibold">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700 ring-1 ring-emerald-200">
                <UserCheck className="size-3.5" /> <span className="num">{present}</span> present
              </span>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 ring-1",
                  absent ? "bg-rose-50 text-rose-700 ring-rose-200" : "bg-canvas text-muted ring-line"
                )}
              >
                <UserX className="size-3.5" /> <span className="num">{absent}</span> absent
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-brand-800 ring-1 ring-brand-200">
                <Utensils className="size-3.5" /> <span className="num">{booked}</span> meals booked
              </span>
              <span className="hidden items-center gap-2 pl-1 text-xs font-medium text-muted md:inline-flex">
                {meals.map((m) => {
                  const Icon = MEAL_ICON[m.code] ?? Utensils;
                  return (
                    <span key={m.code} className="inline-flex items-center gap-0.5" title={m.name}>
                      <Icon className={cn("size-3.5", m.tone?.text)} />
                      <span className="num">{entries.filter((x) => x.meals[m.code]).length}</span>
                    </span>
                  );
                })}
              </span>
            </div>
            <SubmitButton size="lg" className="w-full sm:w-auto" pendingText="Saving…">
              <Check className="size-4" /> {nextHref ? "Save & next room" : "Save & finish"}
            </SubmitButton>
          </div>
        </div>
      )}
    </form>
  );
}
