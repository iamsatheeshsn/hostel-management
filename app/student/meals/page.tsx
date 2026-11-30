import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { addDays, getMeals, localDate, MEAL_ABBR } from "@/lib/meals";
import { mealDay, myStudent, type MealState } from "@/lib/student";
import { cn, formatDate } from "@/lib/utils";
import { AppCard, LargeTitle, MEAL_ICON, SectionLabel } from "@/components/student/ui";

export const metadata: Metadata = { title: "My meals" };

const DOT: Record<MealState, { cls: string; label: string }> = {
  served: { cls: "bg-brand-600 text-white shadow-sm shadow-brand-600/30", label: "Taken" },
  serving: { cls: "bg-saffron-400 text-ink-950", label: "Serving now" },
  booked: { cls: "bg-white text-brand-600 ring-2 ring-brand-200", label: "Booked" },
  missed: { cls: "bg-rose-50 text-rose-500 ring-2 ring-rose-200", label: "Missed" },
  skipped: { cls: "bg-stone-100 text-stone-300", label: "Not booked" },
  unmarked: { cls: "bg-stone-100 text-stone-300", label: "Not marked" },
};

export default async function MealsPage() {
  const session = await requireRole("student");
  const me = await myStudent(session.uid);
  if (!me) redirect("/login/student");
  const meals = await getMeals();
  const today = localDate();
  const dates = Array.from({ length: 14 }, (_, i) => addDays(today, -i));
  const days = await Promise.all(dates.map(async (d) => ({ date: d, meals: await mealDay(me.id, d, meals) })));
  const all = days.flatMap((d) => d.meals);
  const taken = all.filter((m) => m.state === "served").length;
  const missed = all.filter((m) => m.state === "missed").length;
  const skipped = all.filter((m) => m.state === "skipped").length;
  const rate = taken + missed ? Math.round((taken / (taken + missed)) * 100) : 100;
  const r = 42;
  const c = 2 * Math.PI * r;

  return (
    <div className="space-y-6">
      <LargeTitle title="My meals" sub="The last 14 days" />

      {/* Summary */}
      <AppCard className="flex items-center gap-5 p-5">
        <div className="relative size-[104px] shrink-0">
          <svg viewBox="0 0 100 100" className="size-full -rotate-90">
            <circle cx="50" cy="50" r={r} className="fill-none stroke-brand-100" strokeWidth="10" />
            <circle cx="50" cy="50" r={r} className="fill-none stroke-brand-600" strokeWidth="10" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - rate / 100)} />
          </svg>
          <div className="absolute inset-0 grid place-items-center text-center">
            <div>
              <p className="num font-display text-2xl font-semibold leading-none text-ink-900">{rate}%</p>
              <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-muted">Attended</p>
            </div>
          </div>
        </div>
        <div className="grid flex-1 grid-cols-1 gap-2">
          {[
            { label: "Taken", n: taken, cls: "bg-brand-600" },
            { label: "Booked but missed", n: missed, cls: "bg-rose-400" },
            { label: "Not booked", n: skipped, cls: "bg-stone-300" },
          ].map((s) => (
            <div key={s.label} className="flex items-center gap-2.5">
              <span className={cn("size-2.5 rounded-full", s.cls)} />
              <span className="flex-1 text-[13px] text-muted">{s.label}</span>
              <span className="num text-base font-semibold text-ink-900">{s.n}</span>
            </div>
          ))}
        </div>
      </AppCard>

      {/* Day by day */}
      <section>
        <SectionLabel>Day by day</SectionLabel>
        <AppCard className="overflow-hidden">
          <div className="grid grid-cols-[3.25rem_repeat(4,1fr)] items-center gap-1 border-b border-line/80 bg-canvas/60 px-3 py-2.5">
            <span />
            {meals.map((m) => {
              const Icon = MEAL_ICON[m.code];
              return (
                <span key={m.code} className="flex flex-col items-center gap-0.5 text-[10px] font-bold uppercase tracking-wide text-muted">
                  <Icon className="size-3.5" />
                  {MEAL_ABBR[m.code] ?? m.name}
                </span>
              );
            })}
          </div>
          <ul className="divide-y divide-line/70">
            {days.map((d) => {
              const isToday = d.date === today;
              return (
                <li key={d.date} className={cn("grid grid-cols-[3.25rem_repeat(4,1fr)] items-center gap-1 px-3 py-2.5", isToday && "bg-brand-50/60")}>
                  <span className={cn("grid w-11 place-items-center rounded-2xl py-1 leading-none", isToday ? "bg-brand-600 text-white" : "bg-canvas text-body")}>
                    <span className={cn("text-[9.5px] font-bold uppercase", isToday ? "text-white/80" : "text-muted")}>{isToday ? "Today" : formatDate(d.date, { weekday: "short" })}</span>
                    <span className="num mt-0.5 font-display text-lg font-semibold">{formatDate(d.date, { day: "numeric" })}</span>
                  </span>
                  {d.meals.map((m) => {
                    const Icon = MEAL_ICON[m.code];
                    return (
                      <span key={m.code} className="flex justify-center">
                        <span title={`${m.name}: ${DOT[m.state].label}`} className={cn("grid size-9 place-items-center rounded-[14px]", DOT[m.state].cls)}>
                          <Icon className="size-4" />
                        </span>
                      </span>
                    );
                  })}
                </li>
              );
            })}
          </ul>
        </AppCard>
      </section>

      <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs text-muted">
        {(["served", "booked", "missed", "skipped"] as const).map((s) => (
          <span key={s} className="flex items-center gap-1.5">
            <span className={cn("size-3.5 rounded-[5px]", DOT[s].cls)} /> {DOT[s].label}
          </span>
        ))}
      </div>
    </div>
  );
}
