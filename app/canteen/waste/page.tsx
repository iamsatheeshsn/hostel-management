import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, ChevronRight, Clock, PencilLine, Scale, TrendingDown, TrendingUp, Users } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { query, queryOne } from "@/lib/db";
import { addDays, getMeals, localDate, mealEnded } from "@/lib/meals";
import { kg, wasteByDay } from "@/lib/waste";
import { masterLabels } from "@/lib/masters";
import { cn, formatDate } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/misc";
import { LinkButton } from "@/components/ui/button";
import { MEAL_COLORS } from "@/components/meal-stats";
import { MEAL_ICON } from "@/components/student/ui";
import { perms } from "@/lib/rbac";

export const metadata: Metadata = { title: "Food waste" };

const RANGES = [7, 14, 30] as const;
const REASON_COLORS = ["bg-saffron-400", "bg-ink-700", "bg-rose-400", "bg-sky-400", "bg-stone-300"];

/** Green when little is wasted, amber when it is creeping up, rose when it is high (share of prepared, in %). */
function tone(share: number) {
  if (share < 5) return { text: "text-emerald-700", bar: "from-emerald-400 to-teal-600", chip: "bg-emerald-50 text-emerald-700 ring-emerald-200", word: "Low" };
  if (share < 10) return { text: "text-amber-700", bar: "from-amber-300 to-orange-500", chip: "bg-amber-50 text-amber-800 ring-amber-200", word: "Watch" };
  return { text: "text-rose-600", bar: "from-rose-400 to-pink-600", chip: "bg-rose-50 text-rose-700 ring-rose-200", word: "High" };
}

export default async function WastePage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  await requirePage("waste");
  const may = await perms("waste");
  const sp = await searchParams;
  const range = RANGES.find((r) => String(r) === sp.range) ?? 14;
  const today = localDate();
  const from = addDays(today, -(range - 1));
  const meals = await getMeals();
  const [days, served, dishes, reasons, reasonLabels, servedByMeal] = await Promise.all([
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
    query<{ meal_code: string; n: number }>(
      "SELECT meal_code, COUNT(*) AS n FROM meal_servings WHERE meal_date BETWEEN ? AND ? AND serving_no = 1 GROUP BY meal_code",
      [from, today]
    ),
  ]);

  const total = (list: typeof days) => list.reduce((a, d) => a + Number(d.cooked) + Number(d.plate), 0);
  const inRange = (a: string, b: string) => days.filter((d) => d.date >= a && d.date <= b);
  const todayW = total(inRange(today, today));
  const last7 = inRange(addDays(today, -6), today);
  const prev7 = inRange(addDays(today, -13), addDays(today, -7));
  const w7 = total(last7);
  const wPrev = total(prev7);
  const prepared7 = last7.reduce((a, d) => a + Number(d.prepared), 0);
  const cooked7 = last7.reduce((a, d) => a + Number(d.cooked), 0);
  const plate7 = last7.reduce((a, d) => a + Number(d.plate), 0);
  const change = wPrev ? Math.round(((w7 - wPrev) / wPrev) * 100) : 0;
  const perStudent = served?.n7 ? (w7 * 1000) / Number(served.n7) : 0;
  const share7 = prepared7 ? (w7 / prepared7) * 100 : 0;
  const t7 = tone(share7);
  const eaten7 = Math.max(0, prepared7 - cooked7 - plate7);

  const chartDays = Array.from({ length: range }, (_, i) => addDays(from, i));
  const perDay = chartDays.map((d) => ({
    date: d,
    meals: meals.map((m) => {
      const row = days.find((x) => x.date === d && x.meal_code === m.code);
      return { code: m.code, w: row ? Number(row.cooked) + Number(row.plate) : 0 };
    }),
  }));
  const daySum = (d: (typeof perDay)[number]) => d.meals.reduce((a, m) => a + m.w, 0);
  const maxDay = Math.max(1, ...perDay.map(daySum));
  const rangeTotal = perDay.reduce((a, d) => a + daySum(d), 0);
  const avgDay = rangeTotal / range;
  const todayRows = new Map(inRange(today, today).map((d) => [d.meal_code, d]));
  const reasonTotal = reasons.reduce((a, r) => a + Number(r.waste), 0) || 1;

  // Each meal over the chosen range
  const rangeRows = inRange(from, today);
  const servedMap = new Map(servedByMeal.map((s) => [s.meal_code, Number(s.n)]));
  const byMeal = meals.map((m) => {
    const list = rangeRows.filter((d) => d.meal_code === m.code);
    const prepared = list.reduce((a, d) => a + Number(d.prepared), 0);
    const cooked = list.reduce((a, d) => a + Number(d.cooked), 0);
    const plate = list.reduce((a, d) => a + Number(d.plate), 0);
    const n = servedMap.get(m.code) ?? 0;
    return { ...m, prepared, cooked, plate, wasted: cooked + plate, share: prepared ? ((cooked + plate) / prepared) * 100 : null, perHead: n ? ((cooked + plate) * 1000) / n : null };
  });
  const worst = byMeal.filter((m) => m.share !== null && m.wasted > 0).sort((a, b) => (b.share ?? 0) - (a.share ?? 0))[0];
  const maxMealWaste = Math.max(0.0001, ...byMeal.map((m) => m.wasted));

  const step = range === 30 ? 5 : range === 14 ? 2 : 1;
  const rangeChip = (on: boolean) =>
    cn("inline-flex h-8 items-center rounded-full px-3 text-xs font-semibold ring-1 transition", on ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-muted ring-line hover:text-body");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 animate-fade-up">
          <span className="mb-2.5 block h-1.5 w-14 rounded-full bg-gradient-to-r from-brand-500 via-sky-400 to-saffron-400" aria-hidden />
          <h1 className="font-display text-[28px] font-semibold tracking-tight text-ink-900 sm:text-[32px]">Food waste</h1>
          <p className="mt-1 text-sm text-muted">How much cooked food goes unused, in kilograms. Enter it after every meal.</p>
        </div>
        {may.add && (
          <LinkButton href="/canteen/waste/entry">
            <PencilLine className="size-4" /> Enter waste
          </LinkButton>
        )}
      </div>

      {/* Summary */}
      <section className="grid gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <Card className="relative overflow-clip p-5">
          <span className={cn("pointer-events-none absolute -right-10 -top-12 size-40 rounded-full opacity-25 blur-2xl bg-gradient-to-br", t7.bar)} aria-hidden />
          <div className="relative flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-muted">Last 7 days</p>
              <p className="mt-0.5 font-display text-2xl font-semibold leading-snug text-ink-900">
                {prepared7 ? (
                  <>
                    <span className={t7.text}>{share7.toFixed(1)}%</span> of the food cooked was wasted
                  </>
                ) : w7 ? (
                  <>{kg(w7)} wasted</>
                ) : (
                  "No waste recorded this week"
                )}
              </p>
            </div>
            {prepared7 > 0 && <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ring-1", t7.chip)}>{t7.word}</span>}
          </div>

          {prepared7 > 0 && (
            <>
              <div className="relative mt-4 flex h-3 overflow-hidden rounded-full bg-canvas ring-1 ring-inset ring-line">
                <span className="bg-emerald-500" style={{ width: `${(eaten7 / prepared7) * 100}%` }} title={`Eaten: ${kg(eaten7)}`} />
                <span className="bg-amber-400" style={{ width: `${(cooked7 / prepared7) * 100}%` }} title={`Not served: ${kg(cooked7)}`} />
                <span className="bg-rose-500" style={{ width: `${(Math.min(plate7, prepared7) / prepared7) * 100}%` }} title={`Left on plates: ${kg(plate7)}`} />
              </div>
              <div className="relative mt-3 flex flex-wrap gap-2 text-xs font-semibold">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700 ring-1 ring-emerald-200">
                  <span className="size-2 rounded-full bg-emerald-500" /> {kg(eaten7, 0)} eaten
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-amber-800 ring-1 ring-amber-200">
                  <span className="size-2 rounded-full bg-amber-400" /> {kg(cooked7)} not served
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-1 text-rose-700 ring-1 ring-rose-200">
                  <span className="size-2 rounded-full bg-rose-500" /> {kg(plate7)} left on plates
                </span>
                <span className="ml-auto self-center text-muted">of {kg(prepared7, 0)} cooked</span>
              </div>
            </>
          )}

          <div className="relative mt-5 grid grid-cols-1 gap-3 border-t border-line/80 pt-4 sm:grid-cols-3">
            <div className="flex items-center gap-3">
              <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl ring-1", change > 0 ? "bg-rose-50 text-rose-600 ring-rose-100" : "bg-emerald-50 text-emerald-700 ring-emerald-100")}>
                {change > 0 ? <TrendingUp className="size-[18px]" /> : <TrendingDown className="size-[18px]" />}
              </span>
              <div className="min-w-0">
                <p className="num truncate text-lg font-semibold text-ink-900">{kg(w7, 0)}</p>
                <p className={cn("text-xs font-semibold leading-snug", !wPrev ? "text-muted" : change > 0 ? "text-rose-600" : "text-emerald-700")}>
                  {wPrev ? `${Math.abs(change)}% ${change > 0 ? "more" : "less"} than last week` : "No earlier data"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700 ring-1 ring-sky-100">
                <Users className="size-[18px]" />
              </span>
              <div className="min-w-0">
                <p className="num truncate text-lg font-semibold text-ink-900">{perStudent.toFixed(0)} g</p>
                <p className="text-xs leading-snug text-muted">per student served</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-saffron-50 text-saffron-700 ring-1 ring-saffron-100">
                <Scale className="size-[18px]" />
              </span>
              <div className="min-w-0">
                <p className="num truncate text-lg font-semibold text-ink-900">{kg(todayW)}</p>
                <p className="text-xs leading-snug text-muted">
                  today · {todayRows.size} of {meals.length} meals entered
                </p>
              </div>
            </div>
          </div>
          {wPrev > 0 && (
            <div className="relative mt-4 space-y-1.5">
              {[
                { label: "This week", v: w7, cls: change > 0 ? "from-rose-400 to-pink-600" : "from-emerald-400 to-teal-600" },
                { label: "Week before", v: wPrev, cls: "from-stone-300 to-stone-400" },
              ].map((b) => (
                <div key={b.label} className="flex items-center gap-3 text-xs">
                  <span className="w-20 shrink-0 font-semibold text-muted">{b.label}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-canvas">
                    <div className={cn("h-full rounded-full bg-gradient-to-r", b.cls)} style={{ width: `${(b.v / Math.max(w7, wPrev)) * 100}%` }} />
                  </div>
                  <span className="num w-14 shrink-0 text-right font-semibold text-body">{kg(b.v, 0)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="flex flex-col">
          <CardHeader title="Today's entries" description={formatDate(today, { weekday: "long", day: "numeric", month: "long" })} />
          <ul className="flex-1 divide-y divide-line/70">
            {meals.map((m) => {
              const row = todayRows.get(m.code);
              const ended = mealEnded(m, today);
              const c = MEAL_COLORS[m.code] ?? MEAL_COLORS.lunch;
              const Icon = MEAL_ICON[m.code];
              const w = row ? Number(row.cooked) + Number(row.plate) : 0;
              const sh = row && Number(row.prepared) ? (w / Number(row.prepared)) * 100 : null;
              return (
                <li key={m.code}>
                  <Link
                    href={may.add ? `/canteen/waste/entry?date=${today}&meal=${m.code}` : "/canteen/waste"}
                    className={cn("group flex items-center gap-3 px-5 py-3 transition", may.add ? "hover:bg-canvas/60" : "pointer-events-none")}
                  >
                    <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-sm", c.tile)}>{Icon && <Icon className="size-4" />}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-body">{m.name}</span>
                      {row ? (
                        <span className={cn("block text-xs font-medium", sh === null ? "text-muted" : tone(sh).text)}>{sh === null ? "Plate waste only" : `${sh.toFixed(0)}% of ${kg(row.prepared, 0)} cooked`}</span>
                      ) : (
                        <span className="block text-xs text-muted">{ended ? "Not entered yet" : "Not served yet"}</span>
                      )}
                    </span>
                    {row ? (
                      <span className="flex shrink-0 items-center gap-1.5 text-sm font-semibold text-emerald-700">
                        <CheckCircle2 className="size-4" /> {kg(w)}
                      </span>
                    ) : ended ? (
                      <span className="shrink-0 rounded-full bg-saffron-50 px-2.5 py-1 text-[11px] font-bold text-saffron-800 ring-1 ring-saffron-200">Enter now</span>
                    ) : (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-canvas px-2.5 py-1 text-[11px] font-bold text-muted ring-1 ring-line">
                        <Clock className="size-3" /> Later
                      </span>
                    )}
                    {may.add && <ChevronRight className="size-4 shrink-0 text-ink-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600" />}
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="border-t border-line/70 px-5 py-3">
            <div className="flex items-center justify-between text-xs font-semibold text-muted">
              <span>Meals entered</span>
              <span className="num text-body">
                {todayRows.size} / {meals.length}
              </span>
            </div>
            <div className="mt-1.5 flex gap-1">
              {meals.map((m) => (
                <span key={m.code} className={cn("h-1.5 flex-1 rounded-full", todayRows.has(m.code) ? cn("bg-gradient-to-r", (MEAL_COLORS[m.code] ?? MEAL_COLORS.lunch).bar) : "bg-canvas ring-1 ring-inset ring-line")} />
              ))}
            </div>
          </div>
        </Card>
      </section>

      {/* Daily chart */}
      <Card>
        <CardHeader
          title={`Daily waste · last ${range} days`}
          description="Cooked leftovers plus plate waste, by meal"
          action={
            <div className="flex gap-1">
              {RANGES.map((r) => (
                <Link key={r} href={r === 14 ? "/canteen/waste" : `/canteen/waste?range=${r}`} className={rangeChip(r === range)} scroll={false}>
                  {r}d
                </Link>
              ))}
            </div>
          }
        />
        <div className="px-4 pb-5 pt-5 sm:px-5">
          <div className="mb-3 flex flex-wrap items-baseline gap-x-5 gap-y-1 text-xs text-muted">
            <span>
              <b className="num text-base text-ink-900">{kg(rangeTotal, 0)}</b> in {range} days
            </span>
            <span>
              <b className="num text-base text-ink-900">{kg(avgDay)}</b> a day on average
            </span>
          </div>
          <div className="flex gap-2">
            <div className="relative h-56 w-8 shrink-0 text-[10px] font-medium tabular-nums text-muted">
              <span className="absolute right-0 top-0 -translate-y-1/2">{maxDay.toFixed(0)}</span>
              <span className="absolute right-0 top-1/2 -translate-y-1/2">{(maxDay / 2).toFixed(maxDay < 4 ? 1 : 0)}</span>
              <span className="absolute bottom-0 right-0 translate-y-1/2">0</span>
            </div>
            <div className="relative h-56 min-w-0 flex-1">
              <div className="pointer-events-none absolute inset-0" aria-hidden>
                <span className="absolute inset-x-0 top-0 border-t border-dashed border-line" />
                <span className="absolute inset-x-0 top-1/2 border-t border-dashed border-line" />
                <span className="absolute inset-x-0 bottom-0 border-t border-line-strong" />
                {avgDay > 0 && (
                  <span className="absolute inset-x-0 z-10 border-t-2 border-dotted border-ink-400/70" style={{ bottom: `${(avgDay / maxDay) * 100}%` }}>
                    <span className="absolute -top-4 right-0 rounded bg-white/90 px-1 text-[10px] font-semibold text-ink-600">avg</span>
                  </span>
                )}
              </div>
              <div className={cn("relative flex h-full items-end", range === 30 ? "gap-[3px]" : range === 14 ? "gap-1.5 sm:gap-2.5" : "gap-3 sm:gap-5")}>
                {perDay.map((d) => {
                  const sum = daySum(d);
                  const isToday = d.date === today;
                  return (
                    <div key={d.date} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end">
                      {range !== 30 && <span className="mb-1 text-center text-[10px] font-semibold tabular-nums text-muted opacity-0 transition group-hover:opacity-100">{sum.toFixed(1)}</span>}
                      {sum > 0 ? (
                        <div
                          className={cn("flex flex-col-reverse overflow-hidden rounded-t-md transition group-hover:brightness-110", range === 7 && "rounded-t-lg", isToday && "ring-2 ring-ink-900/70 ring-offset-1")}
                          style={{ height: `${(sum / maxDay) * 100}%` }}
                          title={`${formatDate(d.date, { weekday: "short", day: "numeric", month: "short" })}: ${sum.toFixed(1)} kg`}
                        >
                          {d.meals.map((m) => (
                            <div key={m.code} className={cn("bg-gradient-to-t", (MEAL_COLORS[m.code] ?? MEAL_COLORS.lunch).bar)} style={{ height: `${(m.w / sum) * 100}%` }} />
                          ))}
                        </div>
                      ) : (
                        <div className="h-1 rounded-full bg-line" title={`${formatDate(d.date, { weekday: "short", day: "numeric", month: "short" })}: nothing entered`} />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          <div className="mt-2 flex gap-2">
            <span className="w-8 shrink-0" />
            <div className={cn("flex min-w-0 flex-1", range === 30 ? "gap-[3px]" : range === 14 ? "gap-1.5 sm:gap-2.5" : "gap-3 sm:gap-5")}>
              {perDay.map((d, i) => (
                <span key={d.date} className={cn("min-w-0 flex-1 text-center text-[10px] font-medium leading-tight text-muted", d.date === today && "font-bold text-ink-900")}>
                  {range === 7 ? (
                    <>
                      <span className="block">{d.date === today ? "Today" : formatDate(d.date, { weekday: "short" })}</span>
                      <span className="block">{formatDate(d.date, { day: "numeric" })}</span>
                    </>
                  ) : (i % step === (range - 1) % step) || d.date === today ? (
                    formatDate(d.date, { day: "numeric" })
                  ) : (
                    ""
                  )}
                </span>
              ))}
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted">
            {meals.map((m) => (
              <span key={m.code} className="flex items-center gap-1.5">
                <span className={cn("size-3 rounded bg-gradient-to-br", (MEAL_COLORS[m.code] ?? MEAL_COLORS.lunch).bar)} /> {m.name}
              </span>
            ))}
            <span className="flex items-center gap-1.5">
              <span className="w-4 border-t-2 border-dotted border-ink-400/70" /> Daily average
            </span>
          </div>
        </div>
      </Card>

      {/* By meal */}
      <section>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-xl font-semibold text-ink-900">By meal</h2>
          <p className="text-xs font-semibold text-muted">Last {range} days · share of what was cooked</p>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {byMeal.map((m) => {
            const c = MEAL_COLORS[m.code] ?? MEAL_COLORS.lunch;
            const Icon = MEAL_ICON[m.code];
            const t = m.share === null ? null : tone(m.share);
            const isWorst = worst?.code === m.code && byMeal.filter((x) => x.share !== null).length > 1;
            return (
              <div key={m.code} className={cn("relative overflow-clip rounded-[22px] border bg-white p-4 shadow-[0_1px_2px_rgb(16_24_40/0.04),0_10px_30px_-14px_rgb(16_24_40/0.16)]", isWorst ? "border-rose-200 ring-2 ring-rose-100" : "border-line/80")}>
                <span className={cn("absolute inset-x-0 top-0 h-1 bg-gradient-to-r", c.bar)} aria-hidden />
                <div className="flex items-center justify-between gap-2">
                  <p className={cn("flex min-w-0 items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider", c.text)}>
                    {Icon && <Icon className="size-4 shrink-0" />}
                    <span className="truncate">{m.name}</span>
                  </p>
                  {isWorst && <span className="shrink-0 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold uppercase text-rose-700 ring-1 ring-rose-200">Most</span>}
                </div>
                <p className="num mt-2 text-3xl font-semibold leading-none text-ink-900">{kg(m.wasted)}</p>
                <p className={cn("mt-1 text-xs font-semibold", t ? t.text : "text-muted")}>{m.share === null ? (m.wasted ? "Plate waste only" : "Nothing entered") : `${m.share.toFixed(1)}% of ${kg(m.prepared, 0)}`}</p>
                <div className={cn("mt-2.5 h-1.5 overflow-hidden rounded-full", c.soft)}>
                  <div className={cn("h-full rounded-full bg-gradient-to-r", t ? t.bar : c.bar)} style={{ width: `${(m.wasted / maxMealWaste) * 100}%` }} />
                </div>
                <dl className="mt-3 space-y-1 text-[11.5px]">
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Not served</dt>
                    <dd className="num font-semibold text-body">{kg(m.cooked)}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">On plates</dt>
                    <dd className="num font-semibold text-body">{kg(m.plate)}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Per student</dt>
                    <dd className="num font-semibold text-body">{m.perHead === null ? "—" : `${m.perHead.toFixed(0)} g`}</dd>
                  </div>
                </dl>
              </div>
            );
          })}
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Most wasted dishes" description="Last 30 days" />
          {dishes.length === 0 ? (
            <EmptyState title="No waste recorded yet" />
          ) : (
            <ol className="space-y-4 p-5">
              {dishes.map((d, i) => {
                const share = d.prepared ? (Number(d.waste) / Number(d.prepared)) * 100 : 0;
                const t = tone(share);
                return (
                  <li key={d.dish} className="flex gap-3">
                    <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg text-xs font-bold", i === 0 ? "bg-rose-50 text-rose-700 ring-1 ring-rose-200" : "bg-canvas text-muted ring-1 ring-line")}>{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                        <span className="min-w-0 truncate font-semibold text-body">{d.dish}</span>
                        <span className="tabular-nums text-muted">
                          <b className="text-body">{kg(d.waste)}</b> · <span className={cn("font-semibold", t.text)}>{share.toFixed(0)}%</span> of {kg(d.prepared, 0)}
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-canvas">
                        <div className={cn("h-full rounded-full bg-gradient-to-r", t.bar)} style={{ width: `${(Number(d.waste) / Number(dishes[0].waste)) * 100}%` }} />
                      </div>
                      <p className="mt-1 text-[11px] text-muted">
                        Cooked {d.times} time{Number(d.times) === 1 ? "" : "s"}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>
        <Card>
          <CardHeader title="Why food was wasted" description="Last 30 days, cooked leftovers" />
          {reasons.length === 0 ? (
            <EmptyState title="No reasons recorded yet" />
          ) : (
            <div className="p-5">
              <div className="flex h-4 overflow-hidden rounded-full ring-1 ring-inset ring-line">
                {reasons.map((r, i) => (
                  <div key={r.waste_reason} className={REASON_COLORS[i % 5]} style={{ width: `${(Number(r.waste) / reasonTotal) * 100}%` }} />
                ))}
              </div>
              <ul className="mt-5 space-y-3">
                {reasons.map((r, i) => (
                  <li key={r.waste_reason} className="flex items-center gap-3 text-sm">
                    <span className={cn("size-3 shrink-0 rounded", REASON_COLORS[i % 5])} />
                    <span className="min-w-0 flex-1 truncate text-body">{reasonLabels[r.waste_reason] ?? r.waste_reason}</span>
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
