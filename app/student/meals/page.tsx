import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Flame, TrendingDown, TrendingUp } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { addDays, formatTime, getMeals, localDate, MEAL_ABBR } from "@/lib/meals";
import { mealDay, myStudent, type DayMeal, type MealState } from "@/lib/student";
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

const BAR: Record<string, string> = {
  breakfast: "from-amber-300 to-orange-500",
  lunch: "from-emerald-400 to-teal-600",
  snacks: "from-rose-400 to-pink-600",
  dinner: "from-indigo-400 to-violet-600",
};

const takenOf = (list: DayMeal[]) => list.filter((m) => m.state === "served").length;
const missedOf = (list: DayMeal[]) => list.filter((m) => m.state === "missed").length;

export default async function MealsPage() {
  const session = await requireRole("student");
  const me = await myStudent(session.uid);
  if (!me) redirect("/login/student");
  const meals = await getMeals();
  const today = localDate();
  const dates = Array.from({ length: 14 }, (_, i) => addDays(today, -i));
  const days = await Promise.all(dates.map(async (d) => ({ date: d, meals: await mealDay(me.id, d, meals) })));
  const all = days.flatMap((d) => d.meals);
  const taken = takenOf(all);
  const missed = missedOf(all);
  const skipped = all.filter((m) => m.state === "skipped").length;
  const rate = taken + missed ? Math.round((taken / (taken + missed)) * 100) : 100;

  // Booked meals taken in a row, counting back from the latest finished meal
  let streak = 0;
  for (const m of [...days].flatMap((d) => [...d.meals].reverse())) {
    if (m.state === "served") streak++;
    else if (m.state === "missed") break;
  }
  const thisWeek = takenOf(days.slice(0, 7).flatMap((d) => d.meals));
  const lastWeek = takenOf(days.slice(7).flatMap((d) => d.meals));
  const byMeal = meals.map((m) => {
    const list = days.map((d) => d.meals.find((x) => x.code === m.code)!).filter(Boolean);
    const t = takenOf(list);
    const mi = missedOf(list);
    return { ...m, taken: t, missed: mi, booked: t + mi };
  });
  const mostMissed = [...byMeal].sort((a, b) => b.missed - a.missed)[0];

  const r = 42;
  const c = 2 * Math.PI * r;
  const weeks = [
    { title: "This week", list: days.slice(0, 7) },
    { title: "Last week", list: days.slice(7) },
  ];

  return (
    <div className="space-y-6">
      <LargeTitle title="My meals" sub="The last 14 days" />

      {/* Summary */}
      <section className="relative overflow-clip rounded-[30px] bg-gradient-to-br from-brand-500 via-brand-700 to-ink-900 p-5 text-white shadow-[0_24px_48px_-20px] shadow-brand-700/70">
        <div className="grain absolute inset-0 opacity-70" aria-hidden />
        <div className="relative flex items-center gap-5">
          <div className="relative size-[108px] shrink-0">
            <svg viewBox="0 0 100 100" className="size-full -rotate-90">
              <circle cx="50" cy="50" r={r} className="fill-none stroke-white/15" strokeWidth="10" />
              <circle cx="50" cy="50" r={r} className="fill-none stroke-saffron-300" strokeWidth="10" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - rate / 100)} />
            </svg>
            <div className="absolute inset-0 grid place-items-center text-center">
              <div>
                <p className="num font-display text-[26px] font-semibold leading-none">{rate}%</p>
                <p className="mt-0.5 text-[9.5px] font-bold uppercase tracking-wider text-white/65">of booked</p>
              </div>
            </div>
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            {[
              { label: "Taken", n: taken, cls: "bg-saffron-300" },
              { label: "Booked but missed", n: missed, cls: "bg-rose-400" },
              { label: "Not booked", n: skipped, cls: "bg-white/40" },
            ].map((s) => (
              <div key={s.label} className="flex items-center gap-2.5">
                <span className={cn("size-2.5 rounded-full", s.cls)} />
                <span className="flex-1 truncate text-[13px] text-white/75">{s.label}</span>
                <span className="num text-base font-semibold">{s.n}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="relative mt-4 grid grid-cols-2 gap-2">
          <div className="flex items-center gap-2.5 rounded-2xl bg-white/10 px-3 py-2.5 ring-1 ring-white/10">
            <Flame className="size-5 shrink-0 text-saffron-300" />
            <div className="min-w-0">
              <p className="num text-lg font-semibold leading-none">{streak}</p>
              <p className="truncate text-[11px] text-white/65">meals in a row</p>
              <p className="truncate text-[10.5px] text-white/50">{streak ? "keep it going" : "start one today"}</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 rounded-2xl bg-white/10 px-3 py-2.5 ring-1 ring-white/10">
            {thisWeek >= lastWeek ? <TrendingUp className="size-5 shrink-0 text-emerald-300" /> : <TrendingDown className="size-5 shrink-0 text-rose-300" />}
            <div className="min-w-0">
              <p className="num text-lg font-semibold leading-none">{thisWeek}</p>
              <p className="truncate text-[11px] text-white/65">this week</p>
              <p className="truncate text-[10.5px] text-white/50">vs {lastWeek} last week</p>
            </div>
          </div>
        </div>
      </section>

      {/* By meal */}
      <section>
        <SectionLabel>By meal</SectionLabel>
        <AppCard className="space-y-3.5 p-4">
          {byMeal.map((m) => {
            const Icon = MEAL_ICON[m.code];
            const p = m.booked ? Math.round((m.taken / m.booked) * 100) : 0;
            return (
              <div key={m.code} className="flex items-center gap-3">
                <span className={cn("grid size-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-sm", BAR[m.code] ?? BAR.lunch)}>
                  <Icon className="size-[18px]" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-semibold text-body">{m.name}</span>
                    <span className="text-xs text-muted">
                      {m.booked ? (
                        <>
                          <b className="text-body">{m.taken}</b>/{m.booked}
                          {m.missed ? <span className="text-rose-500"> · {m.missed} missed</span> : ""}
                        </>
                      ) : (
                        "Not booked"
                      )}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-canvas">
                    <div className={cn("h-full rounded-full bg-gradient-to-r", BAR[m.code] ?? BAR.lunch)} style={{ width: `${p}%` }} />
                  </div>
                </div>
              </div>
            );
          })}
          {mostMissed && mostMissed.missed > 0 && (
            <p className="rounded-2xl bg-rose-50 px-3 py-2 text-[12.5px] text-rose-700 ring-1 ring-rose-100">
              You miss <b>{mostMissed.name.toLowerCase()}</b> most often. If you won&apos;t eat it, switch it off for tomorrow on the home screen.
            </p>
          )}
        </AppCard>
      </section>

      {/* Day by day, a week at a time */}
      {weeks.map((w) => (
        <section key={w.title}>
          <SectionLabel action={<span className="text-xs font-semibold text-muted">{takenOf(w.list.flatMap((d) => d.meals))} taken</span>}>{w.title}</SectionLabel>
          <AppCard className="overflow-hidden">
            <div className="grid grid-cols-[3.25rem_repeat(4,1fr)_2.25rem] items-center gap-1 border-b border-line/80 bg-canvas/60 px-3 py-2.5">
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
              <span />
            </div>
            <ul className="divide-y divide-line/70">
              {w.list.map((d) => {
                const isToday = d.date === today;
                const t = takenOf(d.meals);
                const b = t + missedOf(d.meals);
                return (
                  <li key={d.date} className={cn("grid grid-cols-[3.25rem_repeat(4,1fr)_2.25rem] items-center gap-1 px-3 py-2.5", isToday && "bg-brand-50/60")}>
                    <span className={cn("grid w-11 place-items-center rounded-2xl py-1 leading-none", isToday ? "bg-brand-600 text-white" : "bg-canvas text-body")}>
                      <span className={cn("text-[9.5px] font-bold uppercase", isToday ? "text-white/80" : "text-muted")}>{isToday ? "Today" : formatDate(d.date, { weekday: "short" })}</span>
                      <span className="num mt-0.5 font-display text-lg font-semibold">{formatDate(d.date, { day: "numeric" })}</span>
                    </span>
                    {d.meals.map((m) => {
                      const Icon = MEAL_ICON[m.code];
                      return (
                        <span key={m.code} className="flex flex-col items-center gap-0.5">
                          <span title={`${m.name}: ${DOT[m.state].label}`} className={cn("grid size-9 place-items-center rounded-[14px]", DOT[m.state].cls)}>
                            <Icon className="size-4" />
                          </span>
                          {m.state === "served" && m.servedAt && <span className="text-[9px] font-semibold text-muted">{formatTime(m.servedAt.slice(11, 16)).replace(/\s?(AM|PM)$/i, "")}</span>}
                        </span>
                      );
                    })}
                    <span className={cn("text-center text-[11px] font-bold", !b ? "text-stone-300" : t === b ? "text-brand-600" : "text-rose-500")}>{b ? `${t}/${b}` : "–"}</span>
                  </li>
                );
              })}
            </ul>
          </AppCard>
        </section>
      ))}

      <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs text-muted">
        {(["served", "booked", "missed", "skipped"] as const).map((s) => (
          <span key={s} className="flex items-center gap-1.5">
            <span className={cn("size-3.5 rounded-[5px]", DOT[s].cls, s === "skipped" && "ring-1 ring-stone-200")} /> {DOT[s].label}
          </span>
        ))}
      </div>
    </div>
  );
}
