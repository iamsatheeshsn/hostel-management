import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ShieldCheck, Sun } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { currentMeal, formatTime, getMeals, localDate, nextMeal } from "@/lib/meals";
import { mealDay, myStudent, type MealState } from "@/lib/student";
import { cn, formatDate } from "@/lib/utils";
import { MEAL_ICON } from "@/components/student/ui";
import { StudentQr } from "./student-qr";
import { StudentPhoto } from "@/components/student-photo";

export const metadata: Metadata = { title: "My meal QR" };

const STATE: Record<MealState, { label: string; pill: string; tile: string }> = {
  served: { label: "Taken", pill: "bg-emerald-100 text-emerald-700", tile: "bg-brand-600 text-white" },
  serving: { label: "Serving now", pill: "bg-saffron-300 text-ink-950", tile: "bg-saffron-300 text-ink-950 ring-2 ring-saffron-200/60" },
  booked: { label: "Booked", pill: "bg-brand-100 text-brand-700", tile: "bg-white/10 text-white ring-1 ring-white/25" },
  missed: { label: "Missed", pill: "bg-rose-100 text-rose-600", tile: "bg-rose-500/20 text-rose-200 ring-1 ring-rose-300/30" },
  skipped: { label: "Not booked", pill: "bg-stone-100 text-stone-500", tile: "bg-white/5 text-white/35" },
  unmarked: { label: "Not marked", pill: "bg-stone-100 text-stone-500", tile: "bg-white/5 text-white/35" },
};

/** The meal pass: a ticket with the live QR code, sized so the code and the hold button fit on one phone screen. */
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
    <div className="space-y-4 pt-1 text-white">
      <header className="flex items-end justify-between gap-3">
        <div>
          <p className="text-[12.5px] font-semibold text-saffron-300">{cur ? "Serving now" : meal ? "Up next" : "Kitchen closed"}</p>
          <h1 className="font-display text-[1.75rem] font-semibold leading-tight tracking-tight">Meal pass</h1>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-[11.5px] font-semibold text-white/80 ring-1 ring-white/15">
          <Sun className="size-3.5 text-saffron-300" /> Brightness up
        </span>
      </header>

      <div className="animate-pop-in relative overflow-clip rounded-[28px] bg-white text-body shadow-[0_30px_60px_-20px_rgb(0_0_0/0.6)]">
        {/* Ticket head */}
        <div className="relative overflow-clip bg-gradient-to-br from-brand-500 via-brand-600 to-brand-800 px-4 pb-4 pt-4 text-white">
          <div className="grain absolute inset-0 opacity-60" aria-hidden />
          <Icon className="absolute -right-4 -top-4 size-28 text-white/[0.08]" aria-hidden />
          <div className="relative flex items-center gap-3">
            <StudentPhoto id={me.id} name={me.full_name} v={me.photo_v} size="md" square className="ring-2 ring-white/40" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[16px] font-semibold leading-tight">{me.full_name}</p>
              <p className="truncate text-[11.5px] text-white/70">
                {me.reg_no}
                {me.room_number ? ` · Room ${me.room_number}` : ""}
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-saffron-400 px-2.5 py-1 text-[11px] font-bold text-ink-950">{me.food_preference === "veg" ? "Veg" : "Non-veg"}</span>
          </div>
          <div className="relative mt-3 flex items-center gap-3 rounded-2xl bg-black/15 px-3 py-2.5 ring-1 ring-white/10">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/15">
              <Icon className="size-[18px]" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-semibold leading-tight">{meal ? meal.name : "No more meals today"}</p>
              <p className="truncate text-[11.5px] text-white/65">{meal ? `${formatTime(meal.start_time)} – ${formatTime(meal.end_time)}` : "See you tomorrow"}</p>
            </div>
            {state && <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold", STATE[state].pill)}>{STATE[state].label}</span>}
          </div>
        </div>

        {/* Perforation */}
        <div className="relative h-4" aria-hidden>
          <span className="absolute -left-3 top-1/2 size-6 -translate-y-1/2 rounded-full bg-ink-950" />
          <span className="absolute -right-3 top-1/2 size-6 -translate-y-1/2 rounded-full bg-ink-950" />
          <span className="absolute inset-x-5 top-1/2 border-t-2 border-dashed border-line-strong" />
        </div>

        {/* Live code */}
        <div className="px-5 pb-5 pt-1">
          <StudentQr studentId={me.id} />
        </div>
      </div>

      {/* Today */}
      <section className="rounded-[24px] bg-white/[0.06] p-3 ring-1 ring-white/10">
        <p className="mb-2 px-1 text-[11px] font-bold uppercase tracking-[0.14em] text-white/50">Today · {formatDate(date, { weekday: "long", day: "numeric", month: "short" })}</p>
        <div className="grid grid-cols-4 gap-2">
          {day.map((m) => {
            const MIcon = MEAL_ICON[m.code];
            const s = STATE[m.state];
            return (
              <div key={m.code} className="flex flex-col items-center gap-1 text-center">
                <span className={cn("grid size-11 place-items-center rounded-[15px]", s.tile)}>
                  <MIcon className="size-5" />
                </span>
                <span className="w-full truncate text-[11px] font-semibold text-white/85">{m.name.replace("Evening ", "")}</span>
                <span className="w-full truncate text-[10px] text-white/50">{s.label}</span>
              </div>
            );
          })}
        </div>
      </section>

      <p className="flex items-start justify-center gap-2 px-3 pb-1 text-center text-[11.5px] leading-relaxed text-white/55">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-saffron-300" />
        Hold the button under the code at the counter. The code shows only while you hold it and changes every 10 seconds, so screenshots won&apos;t work.
      </p>
    </div>
  );
}
