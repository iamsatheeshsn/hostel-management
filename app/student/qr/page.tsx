import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { currentMeal, formatTime, getMeals, localDate, nextMeal } from "@/lib/meals";
import { mealDay, myStudent } from "@/lib/student";
import { formatDate } from "@/lib/utils";
import { MEAL_ICON } from "@/components/student/ui";
import { StudentQr } from "./student-qr";
import { StudentPhoto } from "@/components/student-photo";

export const metadata: Metadata = { title: "My meal QR" };

const SHORT: Record<string, string> = { served: "Taken ✓", serving: "Now", booked: "Booked", missed: "Missed", skipped: "Not booked", unmarked: "Not marked" };

/** The meal pass: a boarding-pass style ticket with the live QR code. */
export default async function QrPage() {
  const session = await requireRole("student");
  const me = await myStudent(session.uid);
  if (!me) redirect("/login/student");
  const meals = await getMeals();
  const cur = currentMeal(meals);
  const nxt = nextMeal(meals);
  const date = localDate();
  const day = await mealDay(me.id, date, meals);
  const meal = cur ?? nxt;
  const state = meal ? day.find((d) => d.code === meal.code)?.state : null;
  const Icon = meal ? MEAL_ICON[meal.code] : ShieldCheck;

  return (
    <div className="space-y-5 pt-2 text-white">
      <header>
        <p className="text-[13px] font-semibold text-saffron-300">{cur ? "Serving now" : meal ? "Up next" : "Kitchen closed"}</p>
        <h1 className="font-display text-[2rem] font-semibold leading-tight tracking-tight">Meal pass</h1>
      </header>

      <div className="animate-pop-in relative overflow-clip rounded-[30px] bg-white text-body shadow-[0_30px_60px_-20px_rgb(0_0_0/0.6)]">
        {/* Ticket head */}
        <div className="relative overflow-clip bg-gradient-to-br from-brand-500 via-brand-600 to-brand-800 px-5 pb-5 pt-5 text-white">
          <div className="grain absolute inset-0 opacity-60" aria-hidden />
          <Icon className="absolute -right-5 -top-5 size-32 text-white/[0.08]" aria-hidden />
          <div className="relative flex items-center gap-3">
            <StudentPhoto id={me.id} name={me.full_name} v={me.photo_v} size="lg" square className="ring-2 ring-white/40" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[17px] font-semibold">{me.full_name}</p>
              <p className="truncate text-xs text-white/70">
                {me.reg_no}
                {me.room_number ? ` · Room ${me.room_number}` : ""}
              </p>
            </div>
            <span className="rounded-full bg-saffron-400 px-2.5 py-1 text-[11px] font-bold text-ink-950">{me.food_preference === "veg" ? "Veg" : "Non-veg"}</span>
          </div>
          <div className="relative mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-black/15 p-3 text-center ring-1 ring-white/10">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/55">Meal</p>
              <p className="mt-0.5 truncate text-sm font-semibold">{meal ? meal.name.replace("Evening ", "") : "—"}</p>
            </div>
            <div className="border-x border-white/10">
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/55">Time</p>
              <p className="mt-0.5 text-sm font-semibold">{meal ? formatTime(meal.start_time) : "—"}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/55">Status</p>
              <p className="mt-0.5 truncate text-sm font-semibold">{state ? SHORT[state] : "—"}</p>
            </div>
          </div>
        </div>

        {/* Perforation */}
        <div className="relative h-5" aria-hidden>
          <span className="absolute -left-3 top-1/2 size-6 -translate-y-1/2 rounded-full bg-ink-950" />
          <span className="absolute -right-3 top-1/2 size-6 -translate-y-1/2 rounded-full bg-ink-950" />
          <span className="absolute inset-x-5 top-1/2 border-t-2 border-dashed border-line-strong" />
        </div>

        {/* Live code */}
        <div className="px-6 pb-6 pt-2">
          <StudentQr studentId={me.id} />
        </div>
      </div>

      <p className="flex items-start justify-center gap-2 px-4 text-center text-xs leading-relaxed text-white/55">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-saffron-300" />
        Hold the button under the code at the counter on {formatDate(date, { weekday: "long" })}. The code shows only while you hold it and changes every 30 seconds, so screenshots won&apos;t work.
      </p>
    </div>
  );
}
