import type { Metadata } from "next";
import { Check, Info, Lightbulb, TrendingDown, TrendingUp, X } from "lucide-react";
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

/** How one meal looks in the day-by-day grid and today's tiles. */
const STATE: Record<MealState, { cell: string; chip: string; label: string }> = {
  served: { cell: "bg-brand-600 text-white shadow-sm shadow-brand-600/30", chip: "bg-brand-600 text-white", label: "Taken" },
  serving: { cell: "bg-saffron-400 text-ink-950", chip: "bg-saffron-400 text-ink-950", label: "Serving now" },
  booked: { cell: "bg-white text-brand-500 ring-2 ring-inset ring-brand-200", chip: "bg-white text-brand-700 ring-1 ring-brand-200", label: "Booked" },
  missed: { cell: "bg-rose-100 text-rose-600 ring-1 ring-inset ring-rose-200", chip: "bg-rose-100 text-rose-700", label: "Missed" },
  skipped: { cell: "bg-stone-100 text-stone-300", chip: "bg-stone-100 text-stone-500", label: "Not booked" },
  unmarked: { cell: "bg-stone-100 text-stone-300", chip: "bg-stone-100 text-stone-500", label: "Not marked" },
};

const takenOf = (list: DayMeal[]) => list.filter((m) => m.state === "served").length;
const missedOf = (list: DayMeal[]) => list.filter((m) => m.state === "missed").length;
const servedTime = (m: DayMeal) => (m.servedAt ? formatTime(m.servedAt.slice(11, 16)) : "");

/** A child's meals over the last 14 days, as the parent sees them in the Parent App. */
export default async function ParentMeals({ searchParams }: { searchParams: Promise<{ child?: string }> }) {
  const session = await requireRole("parent");
  const kids = await myChildren(session.uid);
  const child = pickChild(kids, (await searchParams).child);
  if (!child) return null;
  const meals = await getMeals();
  const today = localDate();
  // Newest first: days[0] is today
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
  const weekMax = Math.max(thisWeek, lastWeek, 1);

  // How each meal went over the 14 days
  const byMeal = meals.map((m) => {
    const list = days.map((d) => d.meals.find((x) => x.code === m.code)!).filter(Boolean);
    const t = takenOf(list);
    const mi = missedOf(list);
    return { ...m, taken: t, missed: mi, booked: t + mi };
  });
  const mostMissed = [...byMeal].sort((a, b) => b.missed - a.missed)[0];
  const best = [...byMeal].filter((m) => m.booked >= 3).sort((a, b) => b.taken / b.booked - a.taken / a.booked)[0];

  const short = (d: string) => formatDate(d, { day: "numeric", month: "short" });
  // Oldest day on the left, like a calendar
  const weeks = [
    { title: "This week", list: days.slice(0, 7).reverse() },
    { title: "Last week", list: days.slice(7).reverse() },
  ];

  const insights = [
    mostMissed && mostMissed.missed > 0
      ? { tone: "rose" as const, text: `${first} misses ${mostMissed.name.toLowerCase()} most often: ${mostMissed.missed} time${mostMissed.missed === 1 ? "" : "s"} in 14 days.` }
      : booked
        ? { tone: "lime" as const, text: `${first} hasn't missed a booked meal in the last 14 days.` }
        : null,
    best && best.taken === best.booked && !(mostMissed && mostMissed.code === best.code)
      ? { tone: "lime" as const, text: `Never misses ${best.name.toLowerCase()}: ${best.taken} of ${best.booked} taken.` }
      : null,
  ].filter(Boolean) as { tone: "rose" | "lime"; text: string }[];

  const r = 42;
  const c = 2 * Math.PI * r;

  return (
    <div className="space-y-5">
      <ChildSwitcher children={kids} current={child.id} path="/parent/meals" />

      <LargeTitle kicker="Meals" title={`${first}'s meals`} sub="The last 14 days, from the canteen counter" />

      {/* Summary */}
      <section className="relative isolate overflow-clip rounded-[26px] bg-gradient-to-br from-brand-500 via-brand-700 to-ink-900 p-4 text-white shadow-[0_20px_44px_-20px] shadow-brand-800/70">
        <div className="grain absolute inset-0 -z-10 opacity-60" aria-hidden />
        <div className="pointer-events-none absolute -right-14 -top-16 -z-10 size-48 rounded-full border border-white/10" aria-hidden />

        <div className="flex items-center gap-4">
          <div className="relative size-[92px] shrink-0">
            <svg viewBox="0 0 100 100" className="size-full -rotate-90">
              <circle cx="50" cy="50" r={r} className="fill-none stroke-white/15" strokeWidth="10" />
              <circle cx="50" cy="50" r={r} className="fill-none stroke-saffron-300" strokeWidth="10" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - (rate ?? 0) / 100)} />
            </svg>
            <div className="absolute inset-0 grid place-items-center text-center">
              <div>
                <p className="num font-display text-[24px] font-semibold leading-none">{rate === null ? "—" : `${rate}%`}</p>
                <p className="mt-0.5 text-[9px] font-bold uppercase tracking-wider text-white/65">taken</p>
              </div>
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <StudentPhoto id={child.id} name={child.full_name} v={child.photo_v} size="xs" className="shrink-0 ring-2 ring-white/60" />
              <p className="truncate text-[12.5px] font-semibold text-white/75">{child.full_name}</p>
            </div>
            <p className="mt-1.5 font-display text-[1.3rem] font-semibold leading-tight">
              {booked ? (
                <>
                  Ate <span className="text-saffron-300">{taken}</span> of {booked} booked meal{booked === 1 ? "" : "s"}
                </>
              ) : (
                "No booked meals yet"
              )}
            </p>
          </div>
        </div>

        <dl className="mt-3.5 grid grid-cols-3 divide-x divide-white/10 rounded-[16px] bg-black/15 py-2 ring-1 ring-white/10">
          {[
            { label: "Taken", n: taken, dot: "bg-saffron-300", hot: false },
            { label: "Missed", n: missed, dot: "bg-rose-400", hot: missed > 0 },
            { label: "Not booked", n: notBooked, dot: "bg-white/40", hot: false },
          ].map((s) => (
            <div key={s.label} className="flex min-w-0 flex-col-reverse items-center px-1">
              <dt className="mt-1 flex items-center gap-1 truncate text-[10.5px] font-semibold uppercase tracking-[0.06em] text-white/60">
                <span className={cn("size-1.5 rounded-full", s.dot)} />
                {s.label}
              </dt>
              <dd className={cn("num font-display text-[20px] font-semibold leading-none", s.hot && "text-rose-200")}>{s.n}</dd>
            </div>
          ))}
        </dl>

        {/* This week against last week */}
        <div className="mt-3 space-y-1.5">
          {[
            { label: "This week", n: thisWeek, cls: "bg-saffron-300" },
            { label: "Last week", n: lastWeek, cls: "bg-white/45" },
          ].map((w) => (
            <div key={w.label} className="flex items-center gap-2.5 text-[11.5px]">
              <span className="w-[4.25rem] shrink-0 font-semibold text-white/70">{w.label}</span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
                <span className={cn("block h-full rounded-full", w.cls)} style={{ width: `${(w.n / weekMax) * 100}%` }} />
              </span>
              <span className="num w-6 shrink-0 text-right font-bold">{w.n}</span>
            </div>
          ))}
          <p className="flex items-center gap-1.5 pt-0.5 text-[11.5px] text-white/65">
            {thisWeek >= lastWeek ? <TrendingUp className="size-3.5 text-emerald-300" /> : <TrendingDown className="size-3.5 text-rose-300" />}
            Meals taken in the last 7 days against the 7 before
          </p>
        </div>
      </section>

      {/* Today */}
      <section>
        <SectionLabel action={<span className="text-xs font-semibold text-muted">{formatDate(today, { weekday: "long", day: "numeric", month: "short" })}</span>}>Today</SectionLabel>
        <div className="grid grid-cols-2 gap-2.5">
          {todayMeals.map((m) => {
            const Icon = MEAL_ICON[m.code] ?? MEAL_ICON.lunch;
            const col = MEAL_COLORS[m.code] ?? MEAL_COLORS.lunch;
            const st = STATE[m.state];
            return (
              <div key={m.code} className={cn("relative overflow-hidden rounded-[18px] p-3 ring-1", col.soft, col.ring, m.state === "serving" && "ring-2 ring-saffron-400")}>
                <div className="flex items-center gap-2.5">
                  <span className={cn("grid size-9 shrink-0 place-items-center rounded-[12px] bg-gradient-to-br text-white shadow-sm", col.tile)}>
                    <Icon className="size-[17px]" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold leading-tight text-body">{m.name}</p>
                    <p className="truncate text-[11px] text-muted">
                      {formatTime(m.start_time)} – {formatTime(m.end_time)}
                    </p>
                  </div>
                </div>
                <span className={cn("mt-2.5 inline-flex max-w-full items-center gap-1 truncate rounded-full px-2 py-0.5 text-[10.5px] font-bold", st.chip)}>
                  {m.state === "served" && <Check className="size-3" strokeWidth={3} />}
                  {m.state === "missed" && <X className="size-3" strokeWidth={3} />}
                  {m.state === "served" && m.servedAt ? `Taken ${servedTime(m)}` : st.label}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* By meal */}
      <section>
        <SectionLabel action={<span className="text-xs font-semibold text-muted">14 days</span>}>By meal</SectionLabel>
        <AppCard className="p-3">
          <div className="grid grid-cols-4 gap-1">
            {byMeal.map((m) => {
              const Icon = MEAL_ICON[m.code] ?? MEAL_ICON.lunch;
              const col = MEAL_COLORS[m.code] ?? MEAL_COLORS.lunch;
              const p = m.booked ? m.taken / m.booked : 0;
              const rr = 20;
              const cc = 2 * Math.PI * rr;
              return (
                <div key={m.code} className="flex min-w-0 flex-col items-center text-center">
                  <div className="relative size-14">
                    <svg viewBox="0 0 50 50" className="size-full -rotate-90">
                      <circle cx="25" cy="25" r={rr} className="fill-none stroke-canvas" strokeWidth="5" />
                      {m.booked > 0 && <circle cx="25" cy="25" r={rr} className={cn("fill-none", col.text)} stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeDasharray={cc} strokeDashoffset={cc * (1 - p)} />}
                    </svg>
                    <span className={cn("absolute inset-0 grid place-items-center", col.text)}>
                      <Icon className="size-[18px]" />
                    </span>
                  </div>
                  <p className="mt-1 w-full truncate text-[12px] font-semibold text-body">{MEAL_ABBR[m.code] ?? m.name}</p>
                  <p className="text-[11px] text-muted">{m.booked ? <><b className="num text-body">{m.taken}</b>/{m.booked}</> : "—"}</p>
                  {m.missed > 0 && <p className="text-[10.5px] font-semibold text-rose-500">{m.missed} missed</p>}
                </div>
              );
            })}
          </div>
          {insights.length > 0 && (
            <div className="mt-3 space-y-1.5 border-t border-line/70 pt-3">
              {insights.map((i) => (
                <p key={i.text} className={cn("flex items-start gap-2 rounded-xl px-2.5 py-2 text-[12px] leading-snug", i.tone === "rose" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700")}>
                  <Lightbulb className="mt-px size-3.5 shrink-0" />
                  {i.text}
                </p>
              ))}
            </div>
          )}
        </AppCard>
      </section>

      {/* Day by day: one row per meal, one column per day */}
      <section>
        <SectionLabel>Day by day</SectionLabel>
        <AppCard className="divide-y divide-line/70 overflow-hidden">
          {weeks.map((w) => (
            <div key={w.title} className="px-3 pb-3 pt-2.5">
              <div className="mb-2 flex items-baseline justify-between gap-2 px-0.5">
                <p className="text-[13px] font-semibold text-body">{w.title}</p>
                <p className="text-[11.5px] text-muted">
                  {short(w.list[0].date)} – {short(w.list[6].date)} · <b className="text-body">{takenOf(w.list.flatMap((d) => d.meals))}</b> taken
                </p>
              </div>
              <div className="grid grid-cols-[1.5rem_repeat(7,minmax(0,1fr))] gap-x-1 gap-y-1">
                <span />
                {w.list.map((d) => {
                  const isToday = d.date === today;
                  return (
                    <span key={d.date} className={cn("flex flex-col items-center rounded-lg py-0.5 leading-none", isToday && "bg-brand-600 text-white")}>
                      <span className={cn("text-[9px] font-bold uppercase", isToday ? "text-white/80" : "text-muted")}>{formatDate(d.date, { weekday: "narrow" })}</span>
                      <span className="num mt-0.5 text-[12.5px] font-semibold">{formatDate(d.date, { day: "numeric" })}</span>
                    </span>
                  );
                })}
                {meals.map((meal) => {
                  const Icon = MEAL_ICON[meal.code] ?? MEAL_ICON.lunch;
                  const col = MEAL_COLORS[meal.code] ?? MEAL_COLORS.lunch;
                  return [
                    <span key={`${meal.code}-label`} title={meal.name} className={cn("grid h-7 place-items-center", col.text)}>
                      <Icon className="size-4" />
                      <span className="sr-only">{meal.name}</span>
                    </span>,
                    ...w.list.map((d) => {
                      const m = d.meals.find((x) => x.code === meal.code);
                      if (!m) return <span key={`${meal.code}-${d.date}`} />;
                      const st = STATE[m.state];
                      return (
                        <span
                          key={`${meal.code}-${d.date}`}
                          title={`${formatDate(d.date, { weekday: "short", day: "numeric", month: "short" })} · ${m.name}: ${st.label}${m.servedAt ? ` at ${servedTime(m)}` : ""}`}
                          className={cn("grid h-7 place-items-center rounded-[8px]", st.cell)}
                        >
                          {m.state === "served" ? <Check className="size-3.5" strokeWidth={3} /> : m.state === "missed" ? <X className="size-3.5" strokeWidth={3} /> : m.state === "booked" || m.state === "serving" ? <span className="size-1.5 rounded-full bg-current" /> : null}
                        </span>
                      );
                    }),
                  ];
                })}
              </div>
            </div>
          ))}
          <div className="flex flex-wrap justify-center gap-x-3.5 gap-y-1.5 bg-canvas/60 px-3 py-2.5 text-[11px] text-muted">
            {(["served", "missed", "booked", "skipped"] as const).map((s) => (
              <span key={s} className="flex items-center gap-1.5">
                <span className={cn("grid size-3.5 place-items-center rounded-[4px]", STATE[s].cell)}>
                  {s === "served" ? <Check className="size-2.5" strokeWidth={3.5} /> : s === "missed" ? <X className="size-2.5" strokeWidth={3.5} /> : null}
                </span>
                {STATE[s].label}
              </span>
            ))}
          </div>
        </AppCard>
      </section>

      <p className="flex items-start gap-2 px-1 text-[11.5px] leading-relaxed text-muted">
        <Info className="mt-0.5 size-3.5 shrink-0 text-brand-600" />
        <span>
          A meal counts as taken when {first} scans the meal QR at the canteen counter, and you get a message when a booked meal is missed. &ldquo;Not booked&rdquo; means {first} was away or chose not to eat; meals during approved leave are not booked automatically.
        </span>
      </p>
    </div>
  );
}
