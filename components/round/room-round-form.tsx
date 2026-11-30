"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Lock, Moon, UserCheck, UserX, X } from "lucide-react";
import { Avatar } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { FormAlert } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/utils";
import type { RoundStudent } from "@/lib/round";
import { saveRoomRoundAction } from "@/app/round-actions";

type Meal = { code: string; name: string };
type Entry = { studentId: number; presence: "present" | "absent"; meals: Record<string, boolean> };

export function RoomRoundForm({
  roomId,
  students,
  meals,
  locked,
  nextHref,
  doneHref,
}: {
  roomId: number;
  students: RoundStudent[];
  meals: Meal[];
  locked: boolean;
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

  return (
    <form action={action} className="space-y-4 pb-28">
      <input type="hidden" name="room_id" value={roomId} />
      <input type="hidden" name="entries" value={JSON.stringify(entries)} />
      {locked && (
        <div className="flex items-center gap-2.5 rounded-2xl bg-saffron-50 px-4 py-3 text-sm font-medium text-saffron-700 ring-1 ring-saffron-100">
          <Lock className="size-4" /> Headcount is closed for tonight. Only the admin can make late changes.
        </div>
      )}
      {state && !state.ok && <FormAlert state={state} />}

      <div className="grid items-start gap-4 xl:grid-cols-2 2xl:grid-cols-3">
      {students.map((s, i) => {
        const e = entries[i];
        const onLeave = s.status === "on_leave";
        const premarked = Object.values(s.avail).some((a) => a?.source === "student");
        return (
          <div key={s.id} className="animate-fade-up overflow-hidden rounded-3xl border border-line bg-white shadow-card">
            <div className="flex items-center gap-3 px-4 pt-4">
              <Avatar name={s.full_name} size="lg" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-body">{s.full_name}</p>
                <p className="text-xs text-muted">
                  Bed {s.bed_no} · {s.reg_no}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1">
                <Badge tone={s.food_preference === "veg" ? "green" : "rose"}>{s.food_preference === "veg" ? "Veg" : "Non-veg"}</Badge>
                {onLeave && <Badge tone="amber">On leave</Badge>}
                {!onLeave && premarked && !s.presence && <Badge tone="sky">Self-marked</Badge>}
              </div>
            </div>

            <div className="px-4 pt-4">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted">In room tonight</p>
              <div className="grid grid-cols-2 gap-2 rounded-2xl bg-canvas p-1">
                {(["present", "absent"] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    disabled={locked}
                    onClick={() => update(i, (x) => ({ ...x, presence: p }))}
                    className={cn(
                      "flex h-12 items-center justify-center gap-2 rounded-xl text-sm font-bold transition",
                      e.presence === p ? (p === "present" ? "bg-brand-600 text-white shadow-sm" : "bg-rose-600 text-white shadow-sm") : "text-muted"
                    )}
                    aria-pressed={e.presence === p}
                  >
                    {p === "present" ? <UserCheck className="size-4" /> : <UserX className="size-4" />}
                    {p === "present" ? "Present" : "Absent"}
                  </button>
                ))}
              </div>
            </div>

            <div className="px-4 pb-4 pt-4">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted">Tomorrow&apos;s meals</p>
                {!onLeave && !locked && (
                  <div className="flex gap-1 text-xs font-semibold">
                    <button type="button" className="rounded-lg px-2 py-1 text-brand-700 hover:bg-brand-50" onClick={() => update(i, (x) => ({ ...x, meals: Object.fromEntries(meals.map((m) => [m.code, true])) }))}>
                      All
                    </button>
                    <button type="button" className="rounded-lg px-2 py-1 text-rose-700 hover:bg-rose-50" onClick={() => update(i, (x) => ({ ...x, meals: Object.fromEntries(meals.map((m) => [m.code, false])) }))}>
                      None
                    </button>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {meals.map((m) => {
                  const on = e.meals[m.code];
                  return (
                    <button
                      key={m.code}
                      type="button"
                      disabled={locked || onLeave}
                      onClick={() => update(i, (x) => ({ ...x, meals: { ...x.meals, [m.code]: !x.meals[m.code] } }))}
                      className={cn(
                        "flex h-14 items-center gap-2.5 rounded-2xl border px-3 text-left text-[13px] font-semibold transition disabled:opacity-60",
                        on ? "border-brand-300 bg-brand-50 text-brand-800" : "border-line bg-white text-muted"
                      )}
                      aria-pressed={on}
                    >
                      <span className={cn("grid size-6 shrink-0 place-items-center rounded-full", on ? "bg-brand-600 text-white" : "bg-canvas text-ink-400")}>
                        {on ? <Check className="size-3.5" strokeWidth={3} /> : <X className="size-3.5" strokeWidth={3} />}
                      </span>
                      <span className="leading-tight">{m.name}</span>
                    </button>
                  );
                })}
              </div>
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
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white/95 p-3 backdrop-blur lg:left-[272px]">
          <div className="flex items-center gap-3 px-1 lg:px-5">
            <p className="hidden flex-1 text-sm text-muted sm:block">
              {entries.filter((e) => e.presence === "absent").length} absent · {entries.reduce((a, e) => a + Object.values(e.meals).filter(Boolean).length, 0)} meals booked
            </p>
            <SubmitButton size="lg" className="flex-1 sm:flex-none" pendingText="Saving…">
              <Check className="size-4" /> {nextHref ? "Save & next room" : "Save & finish"}
            </SubmitButton>
          </div>
        </div>
      )}
    </form>
  );
}
