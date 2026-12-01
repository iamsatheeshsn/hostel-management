import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, ChevronLeft, ChevronRight, Clock, PencilLine } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { query, queryOne } from "@/lib/db";
import { addDays, formatTime, getMeals, localDate, mealEnded } from "@/lib/meals";
import { kg, menuFor } from "@/lib/waste";
import { cn, formatDate } from "@/lib/utils";
import { PageHeader } from "@/components/ui/misc";
import { MEAL_COLORS } from "@/components/meal-stats";
import { MEAL_ICON } from "@/components/student/ui";
import { ProductionForm } from "./production-form";
import { masterOptions } from "@/lib/masters";

export const metadata: Metadata = { title: "Food prepared & waste" };

export default async function WasteEntryPage({ searchParams }: { searchParams: Promise<{ date?: string; meal?: string }> }) {
  await requirePage("waste", "add");
  const sp = await searchParams;
  const today = localDate();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") && sp.date! <= today ? sp.date! : today;
  const meals = await getMeals();
  const meal = meals.find((m) => m.code === sp.meal) ?? [...meals].reverse().find((m) => mealEnded(m, date)) ?? meals[0];

  const [existing, plate, served, menu, done] = await Promise.all([
    query<{ dish: string; prepared_kg: number; waste_kg: number; waste_reason: string | null }>("SELECT dish, prepared_kg, waste_kg, waste_reason FROM food_production WHERE prod_date = ? AND meal_code = ? ORDER BY id", [date, meal.code]),
    queryOne<{ kg: number }>("SELECT kg FROM plate_waste WHERE waste_date = ? AND meal_code = ?", [date, meal.code]),
    queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM meal_servings WHERE meal_date = ? AND meal_code = ? AND serving_no = 1", [date, meal.code]),
    menuFor(date),
    query<{ meal_code: string; waste: number; prepared: number }>("SELECT meal_code, SUM(waste_kg) AS waste, SUM(prepared_kg) AS prepared FROM food_production WHERE prod_date = ? GROUP BY meal_code", [date]),
  ]);
  const initial = existing.length
    ? existing.map((r) => ({ dish: r.dish, prepared: Number(r.prepared_kg), wasted: Number(r.waste_kg), reason: r.waste_reason }))
    : (menu[meal.code] ?? "").split(",").map((d) => d.trim()).filter(Boolean).map((dish) => ({ dish, prepared: null, wasted: null, reason: null }));
  const doneMap = new Map(done.map((d) => [d.meal_code, d]));
  const reasons = await masterOptions("waste_reason");
  // Keep reasons already used in these rows even if since switched off
  for (const r of existing) if (r.waste_reason && !reasons.some((o) => o.value === r.waste_reason)) reasons.push({ value: r.waste_reason, label: r.waste_reason });
  const link = (o: { date?: string; meal?: string }) => `/canteen/waste/entry?${new URLSearchParams({ date: o.date ?? date, meal: o.meal ?? meal.code })}`;
  const dateLabel = date === today ? "Today" : date === addDays(today, -1) ? "Yesterday" : formatDate(date, { weekday: "short", day: "numeric", month: "short" });

  return (
    <>
      <PageHeader
        title="Food prepared & waste"
        description="For each dish, enter how much was cooked and how much was wasted."
        crumbs={[{ label: "Food waste", href: "/canteen/waste" }, { label: "Enter" }]}
      />

      {/* Day */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-2xl border border-line-strong bg-white shadow-sm">
          <Link href={link({ date: addDays(date, -1) })} className="grid size-11 place-items-center rounded-l-2xl text-muted transition hover:bg-canvas hover:text-body" aria-label="Previous day">
            <ChevronLeft className="size-5" />
          </Link>
          <div className="min-w-36 px-2 text-center leading-tight">
            <p className="text-sm font-semibold text-ink-900">{dateLabel}</p>
            <p className="text-[11px] text-muted">{formatDate(date, { weekday: "long", day: "numeric", month: "short" })}</p>
          </div>
          <Link
            href={link({ date: addDays(date, 1) })}
            className={cn("grid size-11 place-items-center rounded-r-2xl text-muted transition hover:bg-canvas hover:text-body", date >= today && "pointer-events-none opacity-30")}
            aria-label="Next day"
          >
            <ChevronRight className="size-5" />
          </Link>
        </div>
        {date !== today && (
          <Link href={link({ date: today })} className="inline-flex h-9 items-center rounded-full bg-white px-3 text-xs font-semibold text-brand-700 shadow-sm ring-1 ring-line transition hover:ring-brand-200">
            Back to today
          </Link>
        )}
        <p className="ml-auto text-xs font-semibold text-muted">
          <span className="num text-body">{doneMap.size}</span> of {meals.length} meals entered
        </p>
      </div>

      {/* Meals */}
      <nav aria-label="Meal" className="mb-5 grid grid-cols-2 gap-2.5 md:grid-cols-4">
        {meals.map((m) => {
          const c = MEAL_COLORS[m.code] ?? MEAL_COLORS.lunch;
          const Icon = MEAL_ICON[m.code];
          const on = m.code === meal.code;
          const d = doneMap.get(m.code);
          const ended = mealEnded(m, date);
          return (
            <Link
              key={m.code}
              href={link({ meal: m.code })}
              aria-current={on ? "page" : undefined}
              className={cn(
                "relative flex items-center gap-3 overflow-clip rounded-2xl border bg-white p-3 transition",
                on ? cn("ring-2", c.ring, c.soft, "border-transparent shadow-md") : "border-line/80 shadow-sm hover:-translate-y-0.5 hover:shadow-md"
              )}
            >
              {on && <span className={cn("absolute inset-x-0 top-0 h-1 bg-gradient-to-r", c.bar)} aria-hidden />}
              <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-sm", c.tile)}>{Icon && <Icon className="size-5" />}</span>
              <span className="min-w-0 flex-1">
                <span className={cn("block truncate text-sm font-semibold", on ? "text-ink-900" : "text-body")}>{m.name}</span>
                {d ? (
                  <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                    <CheckCircle2 className="size-3.5 shrink-0" /> <span className="truncate">Done · {kg(d.waste)}</span>
                  </span>
                ) : ended ? (
                  <span className="flex items-center gap-1 text-[11px] font-semibold text-saffron-700">
                    <PencilLine className="size-3.5 shrink-0" /> To enter
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-[11px] font-medium text-muted">
                    <Clock className="size-3.5 shrink-0" /> <span className="truncate">{formatTime(m.end_time)}</span>
                  </span>
                )}
              </span>
            </Link>
          );
        })}
      </nav>

      <ProductionForm
        key={`${date}-${meal.code}`}
        date={date}
        meal={meal.code}
        initial={initial}
        plate={plate?.kg ?? null}
        served={served?.n ?? 0}
        reasons={reasons}
        mealName={meal.name}
        dateLabel={dateLabel}
        color={MEAL_COLORS[meal.code] ?? MEAL_COLORS.lunch}
        saved={existing.length > 0}
      />
    </>
  );
}
