import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, ChevronRight, PencilLine, Scale, TrendingDown, TrendingUp, Users } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { query, queryOne } from "@/lib/db";
import { addDays, getMeals, localDate, mealEnded } from "@/lib/meals";
import { kg, wasteByDay } from "@/lib/waste";
import { masterLabels } from "@/lib/masters";
import { cn, formatDate } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, StatCard } from "@/components/ui/misc";
import { LinkButton } from "@/components/ui/button";
import { perms } from "@/lib/rbac";

export const metadata: Metadata = { title: "Food waste" };

const MEAL_COLOR: Record<string, string> = { breakfast: "bg-saffron-300", lunch: "bg-brand-500", snacks: "bg-sky-400", dinner: "bg-ink-700" };

export default async function WastePage() {
  await requirePage("waste");
  const may = await perms("waste");
  const today = localDate();
  const from = addDays(today, -13);
  const meals = await getMeals();
  const [days, served, dishes, reasons, reasonLabels] = await Promise.all([
    wasteByDay(addDays(today, -29), today),
    queryOne<{ n7: number; nToday: number }>(
      "SELECT SUM(meal_date > ? ) AS n7, SUM(meal_date = ?) AS nToday FROM meal_servings WHERE meal_date > ? AND serving_no = 1",
      [addDays(today, -7), today, addDays(today, -7)]
    ),
    query<{ dish: string; waste: number; prepared: number; times: number }>(
      `SELECT dish, SUM(waste_kg) AS waste, SUM(prepared_kg) AS prepared, COUNT(*) AS times FROM food_production
        WHERE prod_date > ? GROUP BY dish HAVING waste > 0 ORDER BY waste DESC LIMIT 6`,
      [addDays(today, -30)]
    ),
    query<{ waste_reason: string; waste: number }>(
      "SELECT waste_reason, SUM(waste_kg) AS waste FROM food_production WHERE prod_date > ? AND waste_kg > 0 GROUP BY waste_reason ORDER BY waste DESC",
      [addDays(today, -30)]
    ),
    masterLabels("waste_reason"),
  ]);

  const total = (list: typeof days) => list.reduce((a, d) => a + Number(d.cooked) + Number(d.plate), 0);
  const inRange = (a: string, b: string) => days.filter((d) => d.date >= a && d.date <= b);
  const todayW = total(inRange(today, today));
  const last7 = inRange(addDays(today, -6), today);
  const prev7 = inRange(addDays(today, -13), addDays(today, -7));
  const w7 = total(last7);
  const wPrev = total(prev7);
  const prepared7 = last7.reduce((a, d) => a + Number(d.prepared), 0);
  const change = wPrev ? Math.round(((w7 - wPrev) / wPrev) * 100) : 0;
  const perStudent = served?.n7 ? (w7 * 1000) / Number(served.n7) : 0;

  const chartDays = Array.from({ length: 14 }, (_, i) => addDays(from, i));
  const perDay = chartDays.map((d) => ({ date: d, meals: meals.map((m) => {
    const row = days.find((x) => x.date === d && x.meal_code === m.code);
    return { code: m.code, w: row ? Number(row.cooked) + Number(row.plate) : 0 };
  }) }));
  const maxDay = Math.max(1, ...perDay.map((d) => d.meals.reduce((a, m) => a + m.w, 0)));
  const todayRows = new Map(inRange(today, today).map((d) => [d.meal_code, d]));
  const reasonTotal = reasons.reduce((a, r) => a + Number(r.waste), 0) || 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="animate-fade-up">
          <h1 className="font-display text-[28px] font-semibold tracking-tight text-ink-900 sm:text-[32px]">Food waste</h1>
          <p className="mt-1 text-sm text-muted">How much cooked food goes unused, in kilograms. Enter it after every meal.</p>
        </div>
        {may.add && (
          <LinkButton href="/canteen/waste/entry">
            <PencilLine className="size-4" /> Enter waste
          </LinkButton>
        )}
      </div>

      <section className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Wasted today" value={kg(todayW)} sub={`${todayRows.size} of ${meals.length} meals entered`} icon={<Scale className="size-[18px]" />} accent="saffron" />
        <StatCard
          label="Last 7 days"
          value={kg(w7, 0)}
          sub={
            <span className={cn("inline-flex items-center gap-1 font-semibold", change > 0 ? "text-rose-600" : "text-brand-700")}>
              {change > 0 ? <TrendingUp className="size-3.5" /> : <TrendingDown className="size-3.5" />}
              {wPrev ? `${Math.abs(change)}% ${change > 0 ? "more" : "less"} than the week before` : "No earlier data"}
            </span>
          }
          icon={<TrendingDown className="size-[18px]" />}
          accent={change > 0 ? "rose" : "brand"}
        />
        <StatCard label="Per student served" value={`${perStudent.toFixed(0)} g`} sub="Average waste per plate, last 7 days" icon={<Users className="size-[18px]" />} accent="sky" />
        <StatCard label="Share of food wasted" value={`${prepared7 ? ((w7 / prepared7) * 100).toFixed(1) : 0}%`} sub={`of ${kg(prepared7, 0)} prepared in 7 days`} icon={<Scale className="size-[18px]" />} />
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader title="Daily waste · last 14 days" description="Cooked leftovers plus plate waste, by meal" />
          <div className="px-5 pb-5 pt-6">
            <div className="flex h-56 items-end gap-1.5 sm:gap-2.5">
              {perDay.map((d) => {
                const sum = d.meals.reduce((a, m) => a + m.w, 0);
                return (
                  <div key={d.date} className="group relative flex h-full flex-1 flex-col justify-end">
                    <span className="mb-1 text-center text-[10px] font-semibold tabular-nums text-muted opacity-0 transition group-hover:opacity-100">{sum.toFixed(1)}</span>
                    <div className="flex flex-col-reverse overflow-hidden rounded-t-lg" style={{ height: `${(sum / maxDay) * 100}%` }} title={`${formatDate(d.date, { day: "numeric", month: "short" })}: ${sum.toFixed(1)} kg`}>
                      {d.meals.map((m) => (
                        <div key={m.code} className={MEAL_COLOR[m.code]} style={{ height: sum ? `${(m.w / sum) * 100}%` : 0 }} />
                      ))}
                    </div>
                    {sum === 0 && <div className="h-1 rounded-full bg-line" />}
                  </div>
                );
              })}
            </div>
            <div className="mt-2 flex gap-1.5 sm:gap-2.5">
              {perDay.map((d, i) => (
                <span key={d.date} className={cn("flex-1 text-center text-[10px] font-medium text-muted", d.date === today && "font-bold text-ink-900")}>
                  {i % 2 === 0 || d.date === today ? formatDate(d.date, { day: "numeric" }) : ""}
                </span>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-4 text-xs text-muted">
              {meals.map((m) => (
                <span key={m.code} className="flex items-center gap-1.5">
                  <span className={cn("size-3 rounded", MEAL_COLOR[m.code])} /> {m.name}
                </span>
              ))}
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="Today's entries" description={formatDate(today, { weekday: "long", day: "numeric", month: "long" })} />
          <ul className="divide-y divide-line">
            {meals.map((m) => {
              const row = todayRows.get(m.code);
              const ended = mealEnded(m, today);
              return (
                <li key={m.code}>
                  <Link href={may.add ? `/canteen/waste/entry?date=${today}&meal=${m.code}` : "/canteen/waste"} className={cn("flex items-center gap-3 px-5 py-3.5 transition", may.add ? "hover:bg-canvas/60" : "pointer-events-none")}>
                    <span className={cn("size-2.5 rounded-full", MEAL_COLOR[m.code])} />
                    <span className="flex-1 text-sm font-semibold text-body">{m.name}</span>
                    {row ? (
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-brand-700">
                        <CheckCircle2 className="size-4" /> {kg(Number(row.cooked) + Number(row.plate))}
                      </span>
                    ) : (
                      <span className={cn("text-xs font-semibold", ended ? "text-saffron-700" : "text-muted")}>{ended ? "Enter now" : "Later"}</span>
                    )}
                    <ChevronRight className="size-4 text-ink-300" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Most wasted dishes" description="Last 30 days" />
          {dishes.length === 0 ? (
            <EmptyState title="No waste recorded yet" />
          ) : (
            <ul className="space-y-4 p-5">
              {dishes.map((d) => {
                const share = d.prepared ? (Number(d.waste) / Number(d.prepared)) * 100 : 0;
                return (
                  <li key={d.dish}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="font-semibold text-body">{d.dish}</span>
                      <span className="tabular-nums text-muted">
                        <b className="text-body">{kg(d.waste)}</b> · {share.toFixed(0)}% of {kg(d.prepared, 0)} cooked
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-canvas">
                      <div className="h-full rounded-full bg-saffron-400" style={{ width: `${(Number(d.waste) / Number(dishes[0].waste)) * 100}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="Why food was wasted" description="Last 30 days, cooked leftovers" />
          {reasons.length === 0 ? (
            <EmptyState title="No reasons recorded yet" />
          ) : (
            <div className="p-5">
              <div className="flex h-4 overflow-hidden rounded-full">
                {reasons.map((r, i) => (
                  <div key={r.waste_reason} className={["bg-saffron-400", "bg-ink-700", "bg-rose-400", "bg-sky-400", "bg-stone-300"][i % 5]} style={{ width: `${(Number(r.waste) / reasonTotal) * 100}%` }} />
                ))}
              </div>
              <ul className="mt-5 space-y-3">
                {reasons.map((r, i) => (
                  <li key={r.waste_reason} className="flex items-center gap-3 text-sm">
                    <span className={cn("size-3 rounded", ["bg-saffron-400", "bg-ink-700", "bg-rose-400", "bg-sky-400", "bg-stone-300"][i % 5])} />
                    <span className="flex-1 text-body">{reasonLabels[r.waste_reason] ?? r.waste_reason}</span>
                    <span className="tabular-nums text-muted">{kg(r.waste)}</span>
                    <span className="w-10 text-right font-semibold tabular-nums text-body">{Math.round((Number(r.waste) / reasonTotal) * 100)}%</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      </section>
    </div>
  );
}
