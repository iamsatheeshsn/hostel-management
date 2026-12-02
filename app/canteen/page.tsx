import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarDays, CheckCircle2, ChefHat, Clock, Drumstick, Leaf, Lock, QrCode, Receipt, Repeat, Scale, UserPlus, UserX } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { query } from "@/lib/db";
import { currentMeal, formatTime, getMeals, hhmm, localDate, nextMeal, roundInfo } from "@/lib/meals";
import { bookedAllergies, mealStats } from "@/lib/serving";
import { cn, formatDate, pct } from "@/lib/utils";
import { LinkButton } from "@/components/ui/button";
import { MEAL_COLORS } from "@/components/meal-stats";
import { KitchenAllergies, KitchenSummary } from "@/components/kitchen-summary";
import { menuFor } from "@/lib/waste";
import { MEAL_ICON } from "@/components/student/ui";

export const metadata: Metadata = { title: "Canteen" };

/** Minutes from now until a "HH:MM" time today. */
function minutesUntil(t: string) {
  const [h, m] = t.split(":").map(Number);
  const [nh, nm] = hhmm().split(":").map(Number);
  return h * 60 + m - (nh * 60 + nm);
}
const inWords = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`);

export default async function CanteenHome() {
  const session = await requireRole("canteen");
  const today = localDate();
  const info = await roundInfo();
  const [meals, todayStats, tomorrowStats, rounds, menu, allergies] = await Promise.all([
    getMeals(),
    mealStats(today),
    mealStats(info.mealDate),
    query<{ marked: number; total: number }>(
      `SELECT (SELECT COUNT(DISTINCT student_id) FROM meal_availability WHERE meal_date = ?) AS marked,
              (SELECT COUNT(*) FROM students WHERE status IN ('active','on_leave')) AS total`,
      [info.mealDate]
    ),
    menuFor(today),
    bookedAllergies(today),
  ]);
  const [mayScan, mayWaste, mayBuy, mayIssue, mayMenu] = await Promise.all([can("scanner"), can("waste", "add"), can("inventory", "add"), can("inventory", "edit"), can("meals")]);
  const cur = currentMeal(meals);
  const nxt = nextMeal(meals);
  const focus = cur ?? nxt;
  const fs = focus ? todayStats.find((s) => s.code === focus.code) : undefined;
  const r = rounds[0];
  const FocusIcon = focus ? MEAL_ICON[focus.code] : ChefHat;
  const toCome = fs ? Math.max(0, fs.booked - fs.plannedServed) : 0;
  const ring = 2 * Math.PI * 42;
  // Before a meal starts nothing is served yet: show how many are booked out of everyone instead
  const upcoming = !cur && !!nxt && !!fs;
  const servedPct = !fs ? 0 : upcoming ? pct(fs.booked, fs.booked + fs.notBooked) : pct(fs.plannedServed, fs.booked);
  const totals = todayStats.reduce((a, s) => ({ served: a.served + s.served, booked: a.booked + s.booked }), { served: 0, booked: 0 });
  const markedPct = pct(Number(r.marked), Number(r.total));

  return (
    <div className="space-y-6">
      {/* Serving now */}
      <section className="hero-mesh relative isolate animate-fade-up overflow-clip rounded-[28px] p-6 text-white shadow-[0_24px_50px_-24px] shadow-brand-900/50 sm:p-7">
        <div className="mesh-grid pointer-events-none absolute inset-0 -z-10" aria-hidden />
        <FocusIcon className="pointer-events-none absolute -bottom-10 -right-6 -z-10 size-56 text-white/[0.05]" aria-hidden />
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-[12px] font-semibold">
              <span className="rounded-full bg-white/10 px-3 py-1 text-white/80 ring-1 ring-white/15">Hello, {session.name.split(" ")[0]}</span>
              {cur ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron-400 px-3 py-1 text-ink-900">
                  <span className="size-1.5 animate-pulse rounded-full bg-ink-900" /> Serving · {inWords(Math.max(0, minutesUntil(cur.end_time)))} left
                </span>
              ) : nxt ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-white/80 ring-1 ring-white/15">
                  <Clock className="size-3.5" /> Starts in {inWords(Math.max(0, minutesUntil(nxt.start_time)))}
                </span>
              ) : null}
            </div>
            <h1 className="mt-3 font-display text-3xl font-medium tracking-tight sm:text-[38px]">
              {cur ? (
                <>
                  <span className="text-saffron-300">{cur.name}</span> is being served
                </>
              ) : nxt ? (
                <>
                  Next up: <span className="text-saffron-300">{nxt.name}</span>
                </>
              ) : (
                "All meals are done for today"
              )}
            </h1>
            <p className="mt-1.5 text-sm text-white/70">
              {focus ? `${formatTime(focus.start_time)} – ${formatTime(focus.end_time)}` : formatDate(today, { weekday: "long", day: "numeric", month: "long" })}
              {focus && menu[focus.code] ? ` · ${menu[focus.code]}` : ""}
            </p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              {mayScan && (
                <LinkButton href="/canteen/scan" size="lg" className="bg-saffron-400 text-ink-900 shadow-lg shadow-black/20 hover:bg-saffron-300">
                  <QrCode className="size-5" /> Open scanner
                </LinkButton>
              )}
              {mayWaste && (
                <LinkButton href="/canteen/waste/entry" size="lg" variant="secondary" className="border-white/15 bg-white/10 text-white hover:bg-white/15">
                  <Scale className="size-5" /> Record waste
                </LinkButton>
              )}
            </div>
          </div>

          {fs && (
            <div className="flex shrink-0 items-center gap-5 rounded-[24px] bg-black/15 p-4 ring-1 ring-white/10 sm:p-5 lg:w-[400px]">
              <div className="relative size-[112px] shrink-0">
                <svg viewBox="0 0 100 100" className="size-full -rotate-90">
                  <circle cx="50" cy="50" r="42" className="fill-none stroke-white/15" strokeWidth="9" />
                  <circle cx="50" cy="50" r="42" className="fill-none stroke-saffron-300" strokeWidth="9" strokeLinecap="round" strokeDasharray={ring} strokeDashoffset={ring * (1 - servedPct / 100)} />
                </svg>
                <div className="absolute inset-0 grid place-items-center text-center">
                  <div>
                    <p className="num text-3xl font-semibold leading-none">{upcoming ? fs.booked : fs.served}</p>
                    <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-white/60">{upcoming ? `booked of ${fs.booked + fs.notBooked}` : `of ${fs.booked} booked`}</p>
                  </div>
                </div>
              </div>
              <div className="grid min-w-0 flex-1 grid-cols-2 gap-2">
                {(upcoming
                  ? [
                      { label: "Veg", value: fs.veg, icon: Leaf, cls: "text-emerald-200" },
                      { label: "Non-veg", value: fs.nonVeg, icon: Drumstick, cls: "text-rose-200" },
                      { label: "Not eating", value: fs.notBooked, icon: UserX, cls: "text-white/70" },
                      { label: "Served today", value: totals.served, icon: CheckCircle2, cls: "text-saffron-300" },
                    ]
                  : [
                      { label: "To come", value: toCome, icon: Clock, cls: "text-saffron-300" },
                      { label: "Extra", value: fs.extra, icon: UserPlus, cls: "text-sky-200" },
                      { label: "Repeats", value: fs.repeats, icon: Repeat, cls: "text-violet-200" },
                      { label: "Missed", value: fs.missed, icon: UserX, cls: "text-rose-200" },
                    ]
                ).map((s) => (
                  <div key={s.label} className="rounded-2xl bg-white/[0.07] px-3 py-2 ring-1 ring-white/10">
                    <p className="flex items-center gap-1.5 text-[10.5px] font-semibold text-white/60">
                      <s.icon className={cn("size-3.5", s.cls)} />
                      <span className="truncate">{s.label}</span>
                    </p>
                    <p className="num text-xl font-semibold leading-tight">{s.value}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          {/* Today's meals */}
          <section>
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-xl font-semibold text-ink-900">Today&apos;s meals</h2>
              <p className="text-xs font-semibold text-muted">
                <span className="num text-body">{totals.served}</span> served of {totals.booked} booked today
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {todayStats.map((m) => {
                const c = MEAL_COLORS[m.code] ?? MEAL_COLORS.lunch;
                const Icon = MEAL_ICON[m.code];
                const live = m.code === cur?.code;
                const p = pct(m.plannedServed, m.booked);
                return (
                  <div
                    key={m.code}
                    className={cn(
                      "relative overflow-clip rounded-[22px] border bg-white p-4 shadow-[0_1px_2px_rgb(16_24_40/0.04),0_10px_30px_-14px_rgb(16_24_40/0.16)]",
                      live ? "border-saffron-300 ring-2 ring-saffron-200" : "border-line/80"
                    )}
                  >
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
                      <p className="flex items-baseline gap-1.5">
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

          {/* Tomorrow */}
          <section className="overflow-hidden rounded-[22px] border border-line/80 bg-white shadow-[0_1px_2px_rgb(16_24_40/0.04),0_10px_30px_-14px_rgb(16_24_40/0.16)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/80 bg-gradient-to-r from-brand-50/80 via-white to-saffron-50/50 px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-2xl bg-ink-900 text-white">
                  <CalendarDays className="size-5" />
                </span>
                <div>
                  <p className="font-semibold text-ink-900">Cook for tomorrow · {formatDate(info.mealDate, { weekday: "short", day: "numeric", month: "short" })}</p>
                  <p className="flex items-center gap-1.5 text-xs text-muted">
                    {info.locked && <Lock className="size-3.5" />}
                    {info.locked ? "Final numbers" : `Numbers grow until ${formatTime(info.cutoff)}`}
                  </p>
                </div>
              </div>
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
            </div>
            <div className="grid grid-cols-2 divide-x divide-y divide-line sm:grid-cols-4 sm:divide-y-0">
              {tomorrowStats.map((m) => {
                const c = MEAL_COLORS[m.code] ?? MEAL_COLORS.lunch;
                const Icon = MEAL_ICON[m.code];
                return (
                  <div key={m.code} className="p-4 sm:p-5">
                    <p className={cn("flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider", c.text)}>
                      {Icon && <Icon className="size-4" />}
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
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Kitchen */}
        <aside className="min-w-0 space-y-6">
          {allergies.length > 0 && (
            <section>
              <h2 className="mb-3 font-display text-xl font-semibold text-ink-900">Allergies</h2>
              <KitchenAllergies rows={allergies} focus={(cur ?? nxt)?.code} />
            </section>
          )}
          <section>
            <h2 className="mb-3 font-display text-xl font-semibold text-ink-900">Store &amp; waste</h2>
            <KitchenSummary className="grid gap-3 md:grid-cols-3 xl:grid-cols-1" />
          </section>
          <section>
            <h2 className="mb-3 font-display text-xl font-semibold text-ink-900">Quick actions</h2>
            <div className="overflow-hidden rounded-[22px] border border-line/80 bg-white shadow-[0_1px_2px_rgb(16_24_40/0.04),0_10px_30px_-14px_rgb(16_24_40/0.16)]">
              {[
                { href: "/canteen/waste/entry", label: "Record today's food waste", icon: Scale, tile: "from-amber-300 to-orange-500", ok: mayWaste },
                { href: "/canteen/inventory/purchases/new", label: "Add a purchase", icon: Receipt, tile: "from-sky-400 to-blue-600", ok: mayBuy },
                { href: "/canteen/inventory/issue", label: "Issue items from the store", icon: ChefHat, tile: "from-emerald-400 to-teal-600", ok: mayIssue },
                { href: "/canteen/menu", label: "Weekly menu", icon: CalendarDays, tile: "from-indigo-400 to-violet-600", ok: mayMenu },
              ]
                .filter((a) => a.ok)
                .map((a) => (
                <Link key={a.href} href={a.href} className="group flex items-center gap-3 border-b border-line/70 px-4 py-3 transition last:border-0 hover:bg-canvas/60">
                  <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-sm", a.tile)}>
                    <a.icon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-body">{a.label}</span>
                  <ArrowRight className="size-4 shrink-0 text-ink-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600" />
                </Link>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
