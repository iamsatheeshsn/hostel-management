import type { Metadata } from "next";
import { Info, TrendingDown, TrendingUp } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { addDays, formatTime, getMeals, localDate, MEAL_ABBR } from "@/lib/meals";
import { myChildren, pickChild } from "@/lib/parent";
import { mealDay, type DayMeal, type MealState } from "@/lib/student";
import { cn, formatDate } from "@/lib/utils";
import { MEAL_COLORS } from "@/components/meal-stats";
import { AppCard, LargeTitle, MEAL_ICON, SectionLabel } from "@/components/student/ui";
import { StudentPhoto } from "@/components/student-photo";
import { ChildSwitcher } from "../child-switcher";

export const metadata: Metadata = { title: "Meals" };

/** Square for one meal in the day-by-day grid. */
const DOT: Record<MealState, { cls: string; label: string }> = {
  served: { cls: "bg-brand-600 text-white shadow-sm shadow-brand-600/30", label: "Taken" },
  serving: { cls: "bg-saffron-400 text-ink-950", label: "Serving now" },
  booked: { cls: "bg-white text-brand-600 ring-2 ring-brand-200", label: "Booked" },
  missed: { cls: "bg-rose-50 text-rose-500 ring-2 ring-rose-200", label: "Missed" },
  skipped: { cls: "bg-stone-100 text-stone-300", label: "Not booked" },
  unmarked: { cls: "bg-stone-100 text-stone-300", label: "Not marked yet" },
};

/** Status pill for today's meals. */
const STATE_CHIP: Record<MealState, string> = {
  served: "bg-brand-600 text-white",
  serving: "bg-saffron-400 text-ink-900",
  booked: "bg-brand-50 text-brand-700 ring-1 ring-brand-200",
  missed: "bg-rose-50 text-rose-700 ring-1 ring-rose-200",
  skipped: "bg-stone-100 text-stone-500",
  unmarked: "bg-stone-100 text-stone-500",
};

const takenOf = (list: DayMeal[]) => list.filter((m) => m.state === "served").length;
const missedOf = (list: DayMeal[]) => list.filter((m) => m.state === "missed").length;
const shortTime = (servedAt: string) => formatTime(servedAt.slice(11, 16)).replace(/\s?(AM|PM)$/i, "");

/** A child's meals over the last 14 days, as the parent sees them in the Parent App. */
export default async function ParentMeals({ searchParams }: { searchParams: Promise<{ child?: string }> }) {
  const session = await requireRole("parent");
  const kids = await myChildren(session.uid);
  const child = pickChild(kids, (await searchParams).child);
  if (!child) return null;
  const meals = await getMeals();
  const today = localDate();
  const days = await Promise.all(Array.from({ length: 14 }, (_, i) => addDays(today, -i)).map(async (d) => ({ date: d, meals: await mealDay(child.id, d, meals) })));
  const first = child.full_name.split(" ")[0];

  const all = days.flatMap((d) => d.meals);
  const taken = takenOf(all);
  const missed = missedOf(all);
  const notBooked = all.filter((m) => m.state === "skipped").length;
  const booked = taken + missed;
  const rate = booked ? Math.round((taken / booked) * 100) : null;
  const todayMeals = days[0].meals;
  const thisWeek = takenOf(days.slice(0, 7).flatMap((d) => d.meals));
  const lastWeek = takenOf(days.slice(7).flatMap((d) => d.meals));

  // How each meal went over the 14 days
  const byMeal = meals.map((m) => {
    const list = days.map((d) => d.meals.find((x) => x.code === m.code)!).filter(Boolean);
    const t = takenOf(list);
    const mi = missedOf(list);
    return { ...m, taken: t, missed: mi, booked: t + mi };
  });
  const mostMissed = [...byMeal].sort((a, b) => b.missed - a.missed)[0];

  const short = (d: string) => formatDate(d, { day: "numeric", month: "short" });
  const weeks = [
    { title: "This week", sub: "Last 7 days", list: days.slice(0, 7) },
    { title: "Last week", sub: `${short(days[13].date)} – ${short(days[7].date)}`, list: days.slice(7) },
  ];

  const r = 42;
  const c = 2 * Math.PI * r;

  return (
    <div className="space-y-6">
      <ChildSwitcher children={kids} current={child.id} path="/parent/meals" />

      <LargeTitle title={`${first}'s meals`} sub="The last 14 days" />

      {/* Summary */}
      <section className="relative overflow-clip rounded-[30px] bg-gradient-to-br from-brand-500 via-brand-700 to-ink-900 p-5 text-white shadow-[0_24px_48px_-20px] shadow-brand-700/70">
        <div className="grain absolute inset-0 opacity-70" aria-hidden />
        <div className="relative flex items-center gap-3">
          <StudentPhoto id={child.id} name={child.full_name} v={child.photo_v} size="sm" className="shrink-0 ring-2 ring-white/70" />
          <p className="min-w-0 flex-1 text-[14.5px] font-semibold leading-snug">
            {booked ? (
              <>
                {first} ate <span className="text-saffron-300">{taken}</span> of {booked} booked meal{booked === 1 ? "" : "s"}
              </>
            ) : (
              `${first} had no booked meals in the last 14 days`
            )}
          </p>
        </div>
        <div className="relative mt-4 flex items-center gap-5">
          <div className="relative size-[108px] shrink-0">
            <svg viewBox="0 0 100 100" className="size-full -rotate-90">
              <circle cx="50" cy="50" r={r} className="fill-none stroke-white/15" strokeWidth="10" />
              <circle cx="50" cy="50" r={r} className="fill-none stroke-saffron-300" strokeWidth="10" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - (rate ?? 0) / 100)} />
            </svg>
            <div className="absolute inset-0 grid place-items-center text-center">
              <div>
                <p className="num font-display text-[26px] font-semibold leading-none">{rate === null ? "—" : `${rate}%`}</p>
                <p className="mt-0.5 text-[9.5px] font-bold uppercase tracking-wider text-white/65">of booked</p>
              </div>
            </div>
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            {[
              { label: "Taken", n: taken, cls: "bg-saffron-300" },
              { label: "Booked but missed", n: missed, cls: "bg-rose-400" },
              { label: "Not booked", n: notBooked, cls: "bg-white/40" },
            ].map((s) => (
              <div key={s.label} className="flex items-center gap-2.5">
                <span className={cn("size-2.5 rounded-full", s.cls)} />
                <span className="flex-1 truncate text-[13px] text-white/75">{s.label}</span>
                <span className={cn("num text-base font-semibold", s.label === "Booked but missed" && s.n > 0 && "text-rose-200")}>{s.n}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="relative mt-4 flex items-center gap-2.5 rounded-2xl bg-white/10 px-3 py-2.5 ring-1 ring-white/10">
          {thisWeek >= lastWeek ? <TrendingUp className="size-5 shrink-0 text-emerald-300" /> : <TrendingDown className="size-5 shrink-0 text-rose-300" />}
          <p className="min-w-0 flex-1 text-[12.5px] text-white/75">
            <b className="num text-white">{thisWeek}</b> meal{thisWeek === 1 ? "" : "s"} taken this week, against <b className="num text-white">{lastWeek}</b> the week before
          </p>
        </div>
      </section>

      {/* Today */}
      <section>
        <SectionLabel action={<span className="text-xs font-semibold text-muted">{formatDate(today, { weekday: "long", day: "numeric", month: "short" })}</span>}>Today</SectionLabel>
        <AppCard className="space-y-2 p-3">
          {todayMeals.map((m) => {
            const Icon = MEAL_ICON[m.code] ?? MEAL_ICON.lunch;
            const col = MEAL_COLORS[m.code] ?? MEAL_COLORS.lunch;
            return (
              <div key={m.code} className={cn("flex min-h-[60px] items-center gap-3 rounded-[20px] px-3 py-2.5 ring-1", col.soft, col.ring)}>
                <span className={cn("grid size-10 shrink-0 place-items-center rounded-[14px] bg-gradient-to-br text-white shadow-sm", col.tile)}>
                  <Icon className="size-[18px]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold text-body">{m.name}</span>
                  <span className="block text-xs text-muted">
                    {formatTime(m.start_time)} – {formatTime(m.end_time)}
                  </span>
                </span>
                <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold", STATE_CHIP[m.state])}>
                  {m.state === "served" && m.servedAt ? `Taken ${formatTime(m.servedAt.slice(11, 16))}` : DOT[m.state].label}
                </span>
              </div>
            );
          })}
        </AppCard>
      </section>

      {/* By meal */}
      <section>
        <SectionLabel>By meal</SectionLabel>
        <AppCard className="space-y-3.5 p-4">
          {byMeal.map((m) => {
            const Icon = MEAL_ICON[m.code] ?? MEAL_ICON.lunch;
            const col = MEAL_COLORS[m.code] ?? MEAL_COLORS.lunch;
            const p = m.booked ? Math.round((m.taken / m.booked) * 100) : 0;
            return (
              <div key={m.code} className="flex items-center gap-3">
                <span className={cn("grid size-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-sm", col.tile)}>
                  <Icon className="size-[18px]" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-semibold text-body">{m.name}</span>
                    <span className="text-xs text-muted">
                      {m.booked ? (
                        <>
                          <b className="text-body">{m.taken}</b> of {m.booked} taken
                          {m.missed ? <span className="text-rose-500"> · {m.missed} missed</span> : ""}
                        </>
                      ) : (
                        "Not booked"
                      )}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-canvas">
                    <div className={cn("h-full rounded-full bg-gradient-to-r", col.bar)} style={{ width: `${p}%` }} />
                  </div>
                </div>
              </div>
            );
          })}
          {mostMissed && mostMissed.missed > 0 && (
            <p className="rounded-2xl bg-rose-50 px-3 py-2 text-[12.5px] text-rose-700 ring-1 ring-rose-100">
              {first} misses <b>{mostMissed.name.toLowerCase()}</b> most often: {mostMissed.missed} time{mostMissed.missed === 1 ? "" : "s"} in the last 14 days.
            </p>
          )}
        </AppCard>
      </section>

      {/* Day by day, a week at a time */}
      {weeks.map((w) => (
        <section key={w.title}>
          <SectionLabel
            action={
              <span className="text-xs font-semibold text-muted">
                {w.sub} · {takenOf(w.list.flatMap((d) => d.meals))} taken
              </span>
            }
          >
            {w.title}
          </SectionLabel>
          <AppCard className="overflow-hidden">
            <div className="grid grid-cols-[3.25rem_repeat(4,1fr)_2.25rem] items-center gap-1 border-b border-line/80 bg-canvas/60 px-3 py-2.5">
              <span />
              {meals.map((m) => {
                const Icon = MEAL_ICON[m.code] ?? MEAL_ICON.lunch;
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
                      const Icon = MEAL_ICON[m.code] ?? MEAL_ICON.lunch;
                      return (
                        <span key={m.code} className="flex flex-col items-center gap-0.5">
                          <span
                            title={`${m.name}: ${DOT[m.state].label}${m.servedAt ? ` at ${formatTime(m.servedAt.slice(11, 16))}` : ""}`}
                            className={cn("grid size-9 place-items-center rounded-[14px]", DOT[m.state].cls)}
                          >
                            <Icon className="size-4" />
                          </span>
                          {m.state === "served" && m.servedAt && <span className="text-[9px] font-semibold text-muted">{shortTime(m.servedAt)}</span>}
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

      <AppCard className="flex items-start gap-3 p-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-[12px] bg-brand-100 text-brand-700">
          <Info className="size-[18px]" />
        </span>
        <p className="min-w-0 flex-1 text-[13px] leading-relaxed text-muted">
          Meals are recorded when {first} scans the meal QR at the canteen counter. You get a message when {first} misses a booked meal. &ldquo;Not booked&rdquo; means{" "}
          {first} was away or chose not to eat that meal; meals during approved leave are marked not booked automatically.
        </p>
      </AppCard>
    </div>
  );
}
