import type { Metadata } from "next";
import { CircleSlash, Info, UtensilsCrossed, X } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { addDays, formatTime, getMeals, localDate, MEAL_ABBR } from "@/lib/meals";
import { myChildren, pickChild } from "@/lib/parent";
import { mealDay } from "@/lib/student";
import { cn, formatDate } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { MEAL_STATE, MealDot } from "@/components/meal-chip";
import { MEAL_COLORS } from "@/components/meal-stats";
import { MEAL_ICON } from "@/components/student/ui";
import { StudentPhoto } from "@/components/student-photo";
import { ChildSwitcher } from "../child-switcher";

export const metadata: Metadata = { title: "Meals" };

const STATE_CHIP: Record<string, string> = {
  served: "bg-brand-600 text-white",
  serving: "bg-saffron-400 text-ink-900",
  booked: "bg-brand-50 text-brand-700 ring-1 ring-brand-200",
  missed: "bg-rose-50 text-rose-700 ring-1 ring-rose-200",
  skipped: "bg-stone-100 text-stone-500",
  unmarked: "bg-stone-100 text-stone-500",
};

/** A child's meals over the last 14 days, as the parent sees them. */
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
  const taken = all.filter((m) => m.state === "served").length;
  const missed = all.filter((m) => m.state === "missed").length;
  const notBooked = all.filter((m) => m.state === "skipped").length;
  const rate = taken + missed ? Math.round((taken / (taken + missed)) * 100) : null;
  const todayMeals = days[0].meals;

  // How each meal went over the 14 days
  const byMeal = meals.map((m) => {
    const list = days.map((d) => d.meals.find((x) => x.code === m.code)!).filter(Boolean);
    const t = list.filter((x) => x.state === "served").length;
    const mi = list.filter((x) => x.state === "missed").length;
    return { ...m, taken: t, missed: mi, booked: t + mi };
  });

  const weeks = [
    { title: "This week", sub: "Last 7 days", days: days.slice(0, 7) },
    { title: "The week before", sub: `${formatDate(days[13].date, { day: "numeric", month: "short" })} – ${formatDate(days[7].date, { day: "numeric", month: "short" })}`, days: days.slice(7) },
  ];

  const r = 52;
  const c = 2 * Math.PI * r;

  return (
    <div className="space-y-6">
      <ChildSwitcher children={kids} current={child.id} path="/parent/meals" />

      {/* Header */}
      <section className="hero-mesh relative isolate animate-fade-up overflow-clip rounded-[28px] px-6 py-6 text-white shadow-[0_24px_50px_-24px] shadow-brand-900/50 sm:px-8 sm:py-7">
        <div className="mesh-grid pointer-events-none absolute inset-0 -z-10" aria-hidden />
        <div className="pointer-events-none absolute -right-16 -top-20 -z-10 size-72 rounded-full border border-white/[0.07]" aria-hidden />
        <div className="flex flex-col gap-6 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex min-w-0 flex-1 items-center gap-5">
            <StudentPhoto id={child.id} name={child.full_name} v={child.photo_v} size="xl" square className="shrink-0 shadow-xl ring-4 ring-white/70" />
            <div className="min-w-0 flex-1">
              <p className="text-sm text-white/70">Last 14 days</p>
              <h1 className="font-display text-3xl font-medium tracking-tight sm:text-[38px]">{first}&apos;s meals</h1>
              <p className="mt-1 max-w-md text-sm text-white/70">Recorded when the meal QR is scanned at the canteen counter.</p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-5 sm:flex-nowrap">
            {/* Attendance ring */}
            <div className="relative size-32 shrink-0">
              <svg viewBox="0 0 120 120" className="size-32 -rotate-90">
                <circle cx="60" cy="60" r={r} className="fill-none stroke-white/15" strokeWidth="11" />
                <circle cx="60" cy="60" r={r} className="fill-none stroke-saffron-300" strokeWidth="11" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - (rate ?? 0) / 100)} />
              </svg>
              <div className="absolute inset-0 grid place-items-center text-center">
                <div>
                  <p className="num font-display text-3xl font-semibold leading-none">{rate === null ? "—" : `${rate}%`}</p>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.12em] text-white/60">of booked</p>
                </div>
              </div>
            </div>
            <div className="grid basis-full grid-cols-3 gap-2 sm:w-80 sm:basis-auto">
              {[
                { label: "Taken", value: taken, icon: UtensilsCrossed, cls: "text-saffron-300" },
                { label: "Missed", value: missed, icon: X, cls: missed ? "text-rose-200" : "text-white" },
                { label: "Not booked", value: notBooked, icon: CircleSlash, cls: "text-white/80" },
              ].map((s) => (
                <div key={s.label} className="rounded-2xl bg-black/15 px-3 py-3 text-center ring-1 ring-white/10">
                  <s.icon className={cn("mx-auto size-4", s.cls)} />
                  <p className={cn("num mt-1 text-2xl font-semibold leading-none", s.cls)}>{s.value}</p>
                  <p className="mt-1 text-[10.5px] font-semibold text-white/60">{s.label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          {/* 14 days, by week */}
          {weeks.map((w) => (
            <Card key={w.title} className="overflow-hidden">
              <CardHeader title={w.title} description={w.sub} />
              <div>
                <div>
                  <div className="grid grid-cols-[minmax(0,1fr)_repeat(4,2.25rem)_2.25rem] sm:grid-cols-[1fr_repeat(4,3.25rem)_3.5rem] gap-1.5 border-b border-line bg-canvas/60 px-4 py-2.5 text-center text-[9.5px] font-bold uppercase text-muted sm:gap-2 sm:px-5 sm:text-[10.5px] sm:tracking-wider">
                    <span className="text-left">Day</span>
                    {meals.map((m) => (
                      <span key={m.code}>{MEAL_ABBR[m.code]}</span>
                    ))}
                    <span>Taken</span>
                  </div>
                  {w.days.map((d) => {
                    const t = d.meals.filter((m) => m.state === "served").length;
                    const b = d.meals.filter((m) => m.state === "served" || m.state === "missed").length;
                    const quiet = !d.meals.some((m) => ["served", "missed", "booked", "serving"].includes(m.state));
                    return (
                      <div key={d.date} className={cn("grid grid-cols-[minmax(0,1fr)_repeat(4,2.25rem)_2.25rem] sm:grid-cols-[1fr_repeat(4,3.25rem)_3.5rem] items-center gap-1.5 border-b border-line px-4 py-2 last:border-0 sm:gap-2 sm:px-5", d.date === today && "bg-brand-50/40")}>
                        <span className={cn("text-sm font-semibold", quiet ? "text-muted" : "text-body")}>
                          {d.date === today ? (
                            "Today"
                          ) : (
                            <>
                              <span className="sm:hidden">{formatDate(d.date, { weekday: "short", day: "numeric" })}</span>
                              <span className="hidden sm:inline">{formatDate(d.date, { weekday: "short", day: "numeric", month: "short" })}</span>
                            </>
                          )}
                        </span>
                        {d.meals.map((m) => (
                          <span key={m.code} className={cn("flex justify-center", quiet && "opacity-60")}>
                            <MealDot state={m.state} title={`${m.name}: ${MEAL_STATE[m.state].label}${m.servedAt ? ` at ${formatTime(m.servedAt.slice(11, 16))}` : ""}`} />
                          </span>
                        ))}
                        <span className={cn("text-center text-xs font-bold", !b ? "text-muted" : t === b ? "text-brand-700" : "text-rose-600")}>{b ? `${t}/${b}` : "—"}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </Card>
          ))}
          <div className="flex flex-wrap gap-x-4 gap-y-2 px-1 text-xs text-muted">
            {(["served", "missed", "booked", "skipped"] as const).map((k) => (
              <span key={k} className="inline-flex items-center gap-1.5">
                <span className={cn("size-3 rounded", MEAL_STATE[k].cls)} /> {MEAL_STATE[k].label}
              </span>
            ))}
          </div>
        </div>

        <div className="min-w-0 space-y-6">
          {/* Today */}
          <Card className="overflow-hidden">
            <CardHeader title="Today" description={formatDate(today, { weekday: "long", day: "numeric", month: "long" })} />
            <ul className="space-y-2 p-4">
              {todayMeals.map((m) => {
                const Icon = MEAL_ICON[m.code] ?? MEAL_STATE[m.state].icon;
                const col = MEAL_COLORS[m.code] ?? MEAL_COLORS.lunch;
                return (
                  <li key={m.code} className={cn("flex items-center gap-3 rounded-2xl px-3 py-2.5 ring-1", col.soft, col.ring)}>
                    <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-md", col.tile)}>
                      <Icon className="size-[18px]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-body">{m.name}</span>
                      <span className="block text-xs text-muted">
                        {formatTime(m.start_time)} – {formatTime(m.end_time)}
                      </span>
                    </span>
                    <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold", STATE_CHIP[m.state])}>
                      {m.state === "served" && m.servedAt ? `Taken ${formatTime(m.servedAt.slice(11, 16))}` : MEAL_STATE[m.state].label}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>

          {/* By meal */}
          <Card className="overflow-hidden">
            <CardHeader title="By meal" description="Booked meals taken in the last 14 days" />
            <ul className="space-y-4 p-5">
              {byMeal.map((m) => {
                const pct = m.booked ? Math.round((m.taken / m.booked) * 100) : 0;
                const col = MEAL_COLORS[m.code] ?? MEAL_COLORS.lunch;
                return (
                  <li key={m.code}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="font-semibold text-body">{m.name}</span>
                      <span className="text-xs text-muted">
                        <b className="text-body">{m.taken}</b> of {m.booked} taken{m.missed ? ` · ${m.missed} missed` : ""}
                      </span>
                    </div>
                    <div className={cn("mt-1.5 h-2.5 overflow-hidden rounded-full", col.soft)}>
                      <div className={cn("h-full rounded-full bg-gradient-to-r", col.bar ?? col.tile)} style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>

          <p className="flex items-start gap-2 rounded-2xl bg-white/70 px-4 py-3 text-xs leading-relaxed text-muted ring-1 ring-line">
            <Info className="mt-0.5 size-3.5 shrink-0 text-brand-600" />
            <span>
              You get a message when {first} misses a booked meal. &ldquo;Not booked&rdquo; means {first} was away or chose not to eat that meal; meals during
              approved leave are marked not booked automatically.
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
