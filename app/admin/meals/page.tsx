import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, CheckCircle2, ChefHat, ChevronLeft, ChevronRight, Clock, Drumstick, History, Leaf, Lock, MoonStar, Repeat, UserPlus, UserX } from "lucide-react";
import { query } from "@/lib/db";
import { addDays, currentMeal, formatTime, getMeals, hhmm, localDate, mealEnded, nextMeal, roundInfo } from "@/lib/meals";
import { bookedAllergies, mealStats } from "@/lib/serving";
import { menuFor } from "@/lib/waste";
import { cn, formatDate, pct } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { Avatar, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { MEAL_COLORS } from "@/components/meal-stats";
import { MEAL_ICON } from "@/components/student/ui";
import { KitchenAllergies } from "@/components/kitchen-summary";
import { buttonClass, LinkButton } from "@/components/ui/button";
import { paginateArray } from "@/lib/paging";
import { Pagination } from "@/components/ui/pagination";
import { requirePage } from "@/lib/rbac";

export const metadata: Metadata = { title: "Meals" };

/** Minutes from now until a "HH:MM" time today. */
function minutesUntil(t: string) {
  const [h, m] = t.split(":").map(Number);
  const [nh, nm] = hhmm().split(":").map(Number);
  return h * 60 + m - (nh * 60 + nm);
}
const inWords = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`);
const CARD = "rounded-[22px] border border-line/80 bg-white shadow-[0_1px_2px_rgb(16_24_40/0.04),0_10px_30px_-14px_rgb(16_24_40/0.16)]";

export default async function MealsReport({ searchParams }: { searchParams: Promise<{ date?: string; meal?: string; missed?: string; extras?: string; absent?: string }> }) {
  await requirePage("meals");
  const sp = await searchParams;
  const today = localDate();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : today;
  const meals = await getMeals();
  const meal = meals.find((m) => m.code === sp.meal) ?? meals.find((m) => mealEnded(m, date)) ?? meals[0];
  const info = await roundInfo();
  const ended = mealEnded(meal, date);

  const [stats, tomorrowStats, rounds, menu, missed, extras, absent, allergies] = await Promise.all([
    mealStats(date),
    date === today ? mealStats(info.mealDate) : Promise.resolve(null),
    date === today
      ? query<{ marked: number; total: number }>(
          `SELECT (SELECT COUNT(DISTINCT student_id) FROM meal_availability WHERE meal_date = ?) AS marked,
                  (SELECT COUNT(*) FROM students WHERE status IN ('active','on_leave')) AS total`,
          [info.mealDate]
        )
      : Promise.resolve([]),
    menuFor(date),
    ended
      ? query<{ id: number; full_name: string; reg_no: string; room_number: string | null; parent_whatsapp: string | null }>(
          `SELECT s.id, s.full_name, s.reg_no, r.room_number, p.whatsapp AS parent_whatsapp
             FROM meal_availability ma JOIN students s ON s.id = ma.student_id
             LEFT JOIN meal_servings ms ON ms.student_id = ma.student_id AND ms.meal_date = ma.meal_date AND ms.meal_code = ma.meal_code
             LEFT JOIN room_allocations ra ON ra.student_id = s.id AND ra.end_date IS NULL LEFT JOIN rooms r ON r.id = ra.room_id
             LEFT JOIN student_parents sp ON sp.student_id = s.id AND sp.is_primary = 1 LEFT JOIN parents p ON p.id = sp.parent_id
            WHERE ma.meal_date = ? AND ma.meal_code = ? AND ma.available = 1 AND ms.id IS NULL ORDER BY s.full_name`,
          [date, meal.code]
        )
      : Promise.resolve([]),
    query<{ id: number; full_name: string; reg_no: string; method: string; planned: number; serving_no: number; served_at: string; staff: string | null }>(
      `SELECT s.id, s.full_name, s.reg_no, ms.method, ms.planned, ms.serving_no, ms.served_at, u.name AS staff
         FROM meal_servings ms JOIN students s ON s.id = ms.student_id LEFT JOIN users u ON u.id = ms.served_by
        WHERE ms.meal_date = ? AND ms.meal_code = ? AND (ms.method = 'manual' OR (ms.planned = 0 AND ms.serving_no = 1) OR ms.serving_no > 1) ORDER BY ms.served_at`,
      [date, meal.code]
    ),
    query<{ id: number; full_name: string; room_number: string | null; marked_at: string; warden: string | null }>(
      `SELECT s.id, s.full_name, r.room_number, rp.marked_at, u.name AS warden
         FROM room_presence rp JOIN students s ON s.id = rp.student_id LEFT JOIN rooms r ON r.id = rp.room_id LEFT JOIN users u ON u.id = rp.marked_by
        WHERE rp.round_date = ? AND rp.status = 'absent' ORDER BY r.room_number`,
      [date]
    ),
    bookedAllergies(date),
  ]);
  const isToday = date === today;
  const cur = isToday ? currentMeal(meals) : null;
  const nxt = isToday && !cur ? nextMeal(meals) : null;
  // Today: focus on the meal being served (or the next one). Past days / after the last meal: the day's totals.
  const focus = cur ?? nxt;
  const fs = focus ? stats.find((s) => s.code === focus.code) : undefined;
  const totals = stats.reduce(
    (a, s) => ({ served: a.served + s.served, booked: a.booked + s.booked, plannedServed: a.plannedServed + s.plannedServed, extra: a.extra + s.extra, repeats: a.repeats + s.repeats, missed: a.missed + s.missed }),
    { served: 0, booked: 0, plannedServed: 0, extra: 0, repeats: 0, missed: 0 }
  );
  const ringSrc = fs ?? totals;
  const ring = 2 * Math.PI * 42;
  // Before a meal starts nothing is served yet: show how many are booked out of everyone instead
  const upcoming = !!nxt && !!fs;
  const ringPct = upcoming && fs ? pct(fs.booked, fs.booked + fs.notBooked) : pct(ringSrc.plannedServed, ringSrc.booked);
  const FocusIcon = focus ? MEAL_ICON[focus.code] ?? ChefHat : CalendarDays;
  const dayLabel = formatDate(date, { weekday: "long", day: "numeric", month: "long" });
  const heroTiles = upcoming && fs
    ? [
        { label: "Veg", value: fs.veg, icon: Leaf, cls: "text-emerald-200" },
        { label: "Non-veg", value: fs.nonVeg, icon: Drumstick, cls: "text-rose-200" },
        { label: "Not eating", value: fs.notBooked, icon: UserX, cls: "text-white/70" },
        { label: "Served today", value: totals.served, icon: CheckCircle2, cls: "text-saffron-300" },
      ]
    : fs
    ? [
        { label: "To come", value: Math.max(0, fs.booked - fs.plannedServed), icon: Clock, cls: "text-saffron-300" },
        { label: "Extra", value: fs.extra, icon: UserPlus, cls: "text-sky-200" },
        { label: "Repeats", value: fs.repeats, icon: Repeat, cls: "text-violet-200" },
        { label: "Missed", value: fs.missed, icon: UserX, cls: "text-rose-200" },
      ]
    : [
        { label: "Ate as booked", value: totals.plannedServed, icon: CheckCircle2, cls: "text-emerald-200" },
        { label: "Extra", value: totals.extra, icon: UserPlus, cls: "text-sky-200" },
        { label: "Repeats", value: totals.repeats, icon: Repeat, cls: "text-violet-200" },
        { label: "Missed", value: totals.missed, icon: UserX, cls: "text-rose-200" },
      ];
  const r = rounds[0];
  const markedPct = r ? pct(Number(r.marked), Number(r.total)) : 0;
  const missedP = paginateArray(missed, sp.missed, 10);
  const extrasP = paginateArray(extras, sp.extras, 10);
  const absentP = paginateArray(absent, sp.absent, 20);
  const keep = { date: sp.date, meal: sp.meal, missed: sp.missed, extras: sp.extras, absent: sp.absent };
  const link = (o: { date?: string; meal?: string }) => `/admin/meals?${new URLSearchParams({ date: o.date ?? date, meal: o.meal ?? meal.code })}`;

  return (
    <>
      <PageHeader
        title="Meals"
        description="Booked vs served for every meal, who missed, and extras served without booking."
        actions={
          <>
            <div className="flex items-center rounded-xl border border-line-strong bg-white">
              <Link href={link({ date: addDays(date, -1) })} className="grid size-10 place-items-center text-muted hover:text-body" aria-label="Previous day">
                <ChevronLeft className="size-4" />
              </Link>
              <span className="min-w-36 px-2 text-center text-sm font-semibold text-body">{date === today ? "Today" : formatDate(date, { weekday: "short", day: "numeric", month: "short" })}</span>
              <Link href={link({ date: addDays(date, 1) })} className={cn("grid size-10 place-items-center text-muted hover:text-body", date >= today && "pointer-events-none opacity-30")} aria-label="Next day">
                <ChevronRight className="size-4" />
              </Link>
            </div>
            <LinkButton href="/admin/headcount" variant="secondary">
              <MoonStar className="size-4" /> Night headcount
            </LinkButton>
          </>
        }
      />

      {/* Serving now (today) or the day's totals (other days) */}
      <section className="hero-mesh relative isolate animate-fade-up overflow-clip rounded-[28px] p-5 text-white shadow-[0_24px_50px_-24px] shadow-brand-900/50 sm:p-7">
        <div className="mesh-grid pointer-events-none absolute inset-0 -z-10" aria-hidden />
        <FocusIcon className="pointer-events-none absolute -bottom-10 -right-6 -z-10 size-56 text-white/[0.05]" aria-hidden />
        <div className="flex flex-col gap-6 xl:flex-row xl:items-center">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-[12px] font-semibold">
              {cur ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron-400 px-3 py-1 text-ink-900">
                  <span className="size-1.5 animate-pulse rounded-full bg-ink-900" /> Serving · {inWords(Math.max(0, minutesUntil(cur.end_time)))} left
                </span>
              ) : nxt ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-white/80 ring-1 ring-white/15">
                  <Clock className="size-3.5" /> Starts in {inWords(Math.max(0, minutesUntil(nxt.start_time)))}
                </span>
              ) : isToday ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-white/80 ring-1 ring-white/15">
                  <CheckCircle2 className="size-3.5" /> All meals done
                </span>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-white/80 ring-1 ring-white/15">
                    <History className="size-3.5" /> {date < today ? "Past day" : "Upcoming day"}
                  </span>
                  <Link href={link({ date: today })} className="inline-flex items-center gap-1 rounded-full bg-saffron-400 px-3 py-1 text-ink-900 transition hover:bg-saffron-300">
                    Back to today <ChevronRight className="size-3.5" />
                  </Link>
                </>
              )}
            </div>
            <h2 className="mt-3 font-display text-3xl font-medium tracking-tight sm:text-[38px]">
              {cur ? (
                <>
                  <span className="text-saffron-300">{cur.name}</span> is being served
                </>
              ) : nxt ? (
                <>
                  Next up: <span className="text-saffron-300">{nxt.name}</span>
                </>
              ) : isToday ? (
                "All meals are done for today"
              ) : (
                dayLabel
              )}
            </h2>
            <p className="mt-1.5 text-sm text-white/70">
              {focus
                ? `${formatTime(focus.start_time)} – ${formatTime(focus.end_time)}${menu[focus.code] ? ` · ${menu[focus.code]}` : ""}`
                : `${isToday ? dayLabel : "Day summary"} · ${totals.served} served of ${totals.booked} booked across ${stats.length} meals`}
            </p>
          </div>

          <div className="flex shrink-0 flex-col gap-4 rounded-[24px] bg-black/15 p-4 ring-1 ring-white/10 min-[420px]:flex-row min-[420px]:items-center sm:gap-5 sm:p-5 xl:w-[400px]">
            <div className="relative mx-auto size-[112px] shrink-0 min-[420px]:mx-0">
              <svg viewBox="0 0 100 100" className="size-full -rotate-90">
                <circle cx="50" cy="50" r="42" className="fill-none stroke-white/15" strokeWidth="9" />
                <circle cx="50" cy="50" r="42" className="fill-none stroke-saffron-300" strokeWidth="9" strokeLinecap="round" strokeDasharray={ring} strokeDashoffset={ring * (1 - ringPct / 100)} />
              </svg>
              <div className="absolute inset-0 grid place-items-center text-center">
                <div>
                  <p className="num text-3xl font-semibold leading-none">{upcoming ? ringSrc.booked : ringSrc.served}</p>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-white/60">
                    {upcoming && fs ? `booked of ${fs.booked + fs.notBooked}` : `of ${ringSrc.booked} booked`}
                  </p>
                </div>
              </div>
            </div>
            <div className="grid min-w-0 flex-1 grid-cols-2 gap-2">
              {heroTiles.map((s) => (
                <div key={s.label} className="min-w-0 rounded-2xl bg-white/[0.07] px-3 py-2 ring-1 ring-white/10">
                  <p className="flex items-center gap-1.5 text-[10.5px] font-semibold text-white/60">
                    <s.icon className={cn("size-3.5 shrink-0", s.cls)} />
                    <span className="truncate">{s.label}</span>
                  </p>
                  <p className="num text-xl font-semibold leading-tight">{s.value}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* The day's meals */}
      <section className="mt-6">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-xl font-semibold text-ink-900">{isToday ? "Today's meals" : `Meals · ${formatDate(date, { weekday: "short", day: "numeric", month: "short" })}`}</h2>
          <p className="text-xs font-semibold text-muted">
            <span className="num text-body">{totals.served}</span> served of {totals.booked} booked
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
          {stats.map((m) => {
            const c = MEAL_COLORS[m.code] ?? MEAL_COLORS.lunch;
            const Icon = MEAL_ICON[m.code];
            const live = m.code === cur?.code;
            const p = pct(m.plannedServed, m.booked);
            return (
              <div key={m.code} className={cn(CARD, "relative min-w-0 overflow-clip p-4", live && "border-saffron-300 ring-2 ring-saffron-200")}>
                <span className={cn("absolute inset-x-0 top-0 h-1 bg-gradient-to-r", c.bar)} aria-hidden />
                <div className="flex items-start gap-3">
                  <span className={cn("grid size-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-md", c.tile)}>{Icon && <Icon className="size-5" />}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate font-semibold text-ink-900">{m.name}</p>
                      {live ? (
                        <span className="flex shrink-0 items-center gap-1 rounded-full bg-saffron-400 px-2 py-0.5 text-[10px] font-bold uppercase text-ink-900">
                          <span className="size-1.5 animate-pulse rounded-full bg-ink-900" /> Live
                        </span>
                      ) : m.ended ? (
                        <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ring-1", c.soft, c.text, c.ring)}>Done</span>
                      ) : (
                        <span className="shrink-0 rounded-full bg-canvas px-2 py-0.5 text-[10px] font-bold uppercase text-muted ring-1 ring-line">Later</span>
                      )}
                    </div>
                    <p className="text-xs text-muted">
                      {formatTime(m.start_time)} – {formatTime(m.end_time)}
                    </p>
                  </div>
                </div>
                <p className="mt-3 line-clamp-1 rounded-xl bg-canvas px-3 py-2 text-[13px] text-body ring-1 ring-line/70" title={menu[m.code] || undefined}>
                  <span className={cn("mr-1.5 text-[10.5px] font-bold uppercase tracking-wide", c.text)}>Menu</span>
                  {menu[m.code] || <span className="text-muted">Not set</span>}
                </p>
                <div className="mt-3 flex items-end justify-between gap-3">
                  <p className="flex shrink-0 items-baseline gap-1.5">
                    <span className="num text-3xl font-semibold leading-none text-ink-900">{m.served}</span>
                    <span className="text-sm text-muted">/ {m.booked} served</span>
                  </p>
                  <p className="flex flex-wrap justify-end gap-1 text-[11px] font-semibold">
                    {m.extra > 0 && <span className="rounded-full bg-sky-50 px-2 py-0.5 text-sky-700">{m.extra} extra</span>}
                    {m.repeats > 0 && <span className="rounded-full bg-violet-50 px-2 py-0.5 text-violet-700">{m.repeats} repeat</span>}
                    {m.missed > 0 && <span className="rounded-full bg-rose-50 px-2 py-0.5 text-rose-700">{m.missed} missed</span>}
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">{m.veg} veg</span>
                  </p>
                </div>
                <div className={cn("mt-2.5 h-1.5 overflow-hidden rounded-full", c.soft)}>
                  <div className={cn("h-full rounded-full bg-gradient-to-r", c.bar)} style={{ width: `${p}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Students booked on the day who have allergies (hidden when none) */}
      <KitchenAllergies
        rows={allergies}
        focus={focus?.code}
        title={isToday ? "booked today" : `booked on ${formatDate(date, { day: "numeric", month: "short" })}`}
        className="mt-6"
      />

      {/* Tomorrow's headcount */}
      {tomorrowStats && (
        <section className={cn(CARD, "mt-6 overflow-hidden")}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/80 bg-gradient-to-r from-brand-50/80 via-white to-saffron-50/50 px-5 py-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-ink-900 text-white">
                <CalendarDays className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="font-semibold text-ink-900">Cook for tomorrow · {formatDate(info.mealDate, { weekday: "short", day: "numeric", month: "short" })}</p>
                <p className="flex items-center gap-1.5 text-xs text-muted">
                  {info.locked && <Lock className="size-3.5" />}
                  {info.locked ? "Final numbers" : `Numbers grow until ${formatTime(info.cutoff)}`}
                </p>
              </div>
            </div>
            {r && (
              <div className="w-full sm:w-56">
                <div className="flex justify-between text-[11px] font-semibold text-muted">
                  <span>Residents marked</span>
                  <span className="num text-body">
                    {r.marked} / {r.total}
                  </span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-canvas ring-1 ring-inset ring-line">
                  <div className="h-full rounded-full bg-gradient-to-r from-brand-400 to-brand-600" style={{ width: `${markedPct}%` }} />
                </div>
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 divide-x divide-y divide-line sm:grid-cols-4 sm:divide-y-0">
            {tomorrowStats.map((m) => {
              const c = MEAL_COLORS[m.code] ?? MEAL_COLORS.lunch;
              const Icon = MEAL_ICON[m.code];
              return (
                <div key={m.code} className="min-w-0 p-4 sm:p-5">
                  <p className={cn("flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider", c.text)}>
                    {Icon && <Icon className="size-4 shrink-0" />}
                    <span className="truncate">{m.name}</span>
                  </p>
                  <p className="num mt-2 text-4xl font-semibold text-ink-900">{m.booked}</p>
                  <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-canvas">
                    <span className="bg-emerald-500" style={{ width: `${pct(m.veg, m.booked)}%` }} />
                    <span className="bg-rose-400" style={{ width: `${pct(m.nonVeg, m.booked)}%` }} />
                  </div>
                  <p className="mt-1.5 text-xs text-muted">
                    <span className="font-semibold text-emerald-700">{m.veg} veg</span> · <span className="font-semibold text-rose-700">{m.nonVeg} non-veg</span>
                  </p>
                  <p className="mt-1 text-[11px] text-muted">{m.notBooked} not eating / not marked</p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <div className="mt-8 mb-3 flex flex-wrap items-center gap-2">
        <h2 className="mr-2 font-display text-xl font-semibold text-ink-900">Details for</h2>
        {meals.map((m) => (
          <Link key={m.code} href={link({ meal: m.code })} className={buttonClass(m.code === meal.code ? "dark" : "secondary", "sm")}>
            {m.name}
          </Link>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader
            title="Booked but missed"
            description={ended ? "These parents will be alerted once notifications are switched on (Phase 4)." : "Shown after the meal's serving time ends."}
            action={ended ? <Badge tone={missed.length ? "rose" : "green"} dot>{missed.length}</Badge> : undefined}
          />
          {!ended ? (
            <EmptyState title="Meal not finished yet" />
          ) : missed.length === 0 ? (
            <EmptyState title="Nobody missed this meal" />
          ) : (
            <ul className="divide-y divide-line">
              {missedP.rows.map((s) => (
                <li key={s.id} className="flex items-center gap-3 px-5 py-3">
                  <Avatar name={s.full_name} size="sm" />
                  <Link href={`/admin/students/${s.id}`} className="min-w-0 flex-1 truncate text-sm font-semibold text-body hover:underline">
                    {s.full_name}
                  </Link>
                  <span className="text-xs text-muted">{s.room_number ? `Room ${s.room_number}` : s.reg_no}</span>
                </li>
              ))}
            </ul>
          )}
          {ended && <Pagination {...missedP} path="/admin/meals" params={keep} pageKey="missed" noun={["student", "students"]} />}
        </Card>

        <Card>
          <CardHeader title="Extras, repeats & manual entries" description="Served without a booking, came back for more, or entered by name instead of QR" />
          {extras.length === 0 ? (
            <EmptyState title="None for this meal" />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Student</Th>
                  <Th>Type</Th>
                  <Th>Time</Th>
                  <Th>By</Th>
                </tr>
              </thead>
              <tbody>
                {extrasP.rows.map((e) => (
                  <tr key={e.id}>
                    <Td className="font-semibold">{e.full_name}</Td>
                    <Td>
                      <div className="flex gap-1">
                        {e.serving_no > 1 ? <Badge tone="sky">Serving {e.serving_no}</Badge> : !e.planned && <Badge tone="amber">Extra</Badge>}
                        {e.method === "manual" && <Badge tone="violet">Manual</Badge>}
                      </div>
                    </Td>
                    <Td className="text-muted">{e.served_at.slice(11, 16)}</Td>
                    <Td className="text-muted">{e.staff ?? "—"}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
          <Pagination {...extrasP} path="/admin/meals" params={keep} pageKey="extras" noun={["entry", "entries"]} />
        </Card>

        {date === today && (
          <Card className="xl:col-span-2">
            <CardHeader title="Absent from room at tonight's round" description="Marked absent by the warden without approved leave" action={<Badge tone={absent.length ? "rose" : "green"} dot>{absent.length}</Badge>} />
            {absent.length === 0 ? (
              <EmptyState icon={<UserX className="size-6" />} title="No absences recorded tonight" />
            ) : (
              <ul className="grid divide-y divide-line sm:grid-cols-2 sm:divide-y-0">
                {absentP.rows.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 px-5 py-3">
                    <Avatar name={a.full_name} size="sm" />
                    <Link href={`/admin/students/${a.id}`} className="min-w-0 flex-1 truncate text-sm font-semibold text-body hover:underline">
                      {a.full_name}
                    </Link>
                    <span className="text-xs text-muted">
                      Room {a.room_number} · {a.marked_at.slice(11, 16)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <Pagination {...absentP} path="/admin/meals" params={keep} pageKey="absent" noun={["student", "students"]} />
          </Card>
        )}
      </div>
    </>
  );
}
