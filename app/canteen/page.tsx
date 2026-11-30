import type { Metadata } from "next";
import { Lock, QrCode } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { query } from "@/lib/db";
import { currentMeal, formatTime, getMeals, localDate, roundInfo } from "@/lib/meals";
import { mealStats } from "@/lib/serving";
import { formatDate } from "@/lib/utils";
import { LinkButton } from "@/components/ui/button";
import { HeadcountTable, MealStatCards } from "@/components/meal-stats";
import { KitchenSummary } from "@/components/kitchen-summary";
import { menuFor } from "@/lib/waste";
import { MEAL_COLORS } from "@/components/meal-stats";
import { MEAL_ICON } from "@/components/student/ui";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Canteen" };

export default async function CanteenHome() {
  const session = await requireRole("canteen");
  const today = localDate();
  const info = await roundInfo();
  const [meals, todayStats, tomorrowStats, rounds] = await Promise.all([
    getMeals(),
    mealStats(today),
    mealStats(info.mealDate),
    query<{ marked: number; total: number }>(
      `SELECT (SELECT COUNT(DISTINCT student_id) FROM meal_availability WHERE meal_date = ?) AS marked,
              (SELECT COUNT(*) FROM students WHERE status IN ('active','on_leave')) AS total`,
      [info.mealDate]
    ),
  ]);
  const cur = currentMeal(meals);
  const r = rounds[0];
  const menu = await menuFor(today);

  return (
    <div className="space-y-8">
      <section className="hero-mesh isolate relative animate-fade-up overflow-clip rounded-[28px] p-6 text-white sm:p-8 shadow-[0_24px_50px_-24px] shadow-brand-900/50"><div className="mesh-grid pointer-events-none absolute inset-0 -z-10" aria-hidden /><div className="pointer-events-none absolute -right-10 -top-16 -z-10 size-56 rounded-full bg-white/10 blur-3xl" aria-hidden />
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="text-sm text-ink-300">Hello, {session.name.split(" ")[0]}</p>
            <h1 className="mt-2 font-display text-3xl font-medium tracking-tight sm:text-4xl">
              {cur ? (
                <>
                  <span className="text-saffron-300">{cur.name}</span> is being served
                </>
              ) : (
                "No meal is being served right now"
              )}
            </h1>
            <p className="mt-2 text-sm text-ink-300">{cur ? `Until ${formatTime(cur.end_time)}` : formatDate(today, { weekday: "long", day: "numeric", month: "long" })}</p>
          </div>
          <LinkButton href="/canteen/scan" size="lg" className="bg-saffron-400 text-ink-900 hover:bg-saffron-300">
            <QrCode className="size-5" /> Open scanner
          </LinkButton>
        </div>
      </section>

      <section>
        <h2 className="mb-3 font-display text-xl font-semibold text-ink-900">Today</h2>
        <MealStatCards stats={todayStats} currentCode={cur?.code} />
      </section>

      <section>
        <h2 className="mb-3 font-display text-xl font-semibold text-ink-900">Store &amp; waste</h2>
        <KitchenSummary />
      </section>

      <section>
        <h2 className="mb-3 font-display text-xl font-semibold text-ink-900">Today&apos;s menu</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {meals.map((m) => {
            const c = MEAL_COLORS[m.code] ?? MEAL_COLORS.lunch;
            const Icon = MEAL_ICON[m.code];
            return (
              <div key={m.code} className={cn("relative overflow-clip rounded-[22px] p-4 ring-1", c.soft, c.ring)}>
                <div className="flex items-center gap-2.5">
                  <span className={cn("grid size-9 place-items-center rounded-xl bg-gradient-to-br text-white shadow-md", c.tile)}>{Icon && <Icon className="size-[18px]" />}</span>
                  <p className={cn("text-[12px] font-bold uppercase tracking-wider", c.text)}>{m.name}</p>
                </div>
                <p className="mt-3 text-sm font-medium text-ink-900">{menu[m.code] || <span className="text-muted">Not set</span>}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-xl font-semibold text-ink-900">Tomorrow&apos;s headcount · {formatDate(info.mealDate, { weekday: "short", day: "numeric", month: "short" })}</h2>
          <p className="flex items-center gap-1.5 text-xs font-semibold text-muted">
            {info.locked && <Lock className="size-3.5" />}
            {r.marked} of {r.total} residents marked · {info.locked ? "final" : `final after ${formatTime(info.cutoff)}`}
          </p>
        </div>
        <HeadcountTable stats={tomorrowStats} />
      </section>
    </div>
  );
}
