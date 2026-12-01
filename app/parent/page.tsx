import type { Metadata } from "next";
import Link from "next/link";
import { Bell, CalendarCheck, ChevronRight, DoorOpen, Home, MessageCircle, Phone, Route, ShieldCheck, UserX, UtensilsCrossed } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { fmtDT, LEAVE_SELECT, type LeaveRow } from "@/lib/leave";
import { addDays, formatTime, getMeals, localDate } from "@/lib/meals";
import { unreadCount } from "@/lib/notify";
import { myChildren, pickChild } from "@/lib/parent";
import { mealDay, type MealState } from "@/lib/student";
import { cn, formatDate } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/misc";
import { LeaveBadge, LeaveSteps, LeaveSummary } from "@/components/leave-ui";
import { MEAL_STATE } from "@/components/meal-chip";
import { MEAL_COLORS } from "@/components/meal-stats";
import { MEAL_ICON } from "@/components/student/ui";
import { AlertsList } from "@/components/alerts-list";
import { ChildSwitcher } from "./child-switcher";
import { StudentPhoto, UserPhoto } from "@/components/student-photo";
import { ordinalYear } from "@/components/student/profile-ui";

export const metadata: Metadata = { title: "Parent portal" };

const STATE_CHIP: Record<string, string> = {
  served: "bg-brand-600 text-white",
  serving: "bg-saffron-400 text-ink-900",
  booked: "bg-brand-50 text-brand-700 ring-1 ring-brand-200",
  missed: "bg-rose-50 text-rose-700 ring-1 ring-rose-200",
  skipped: "bg-stone-100 text-stone-500",
  unmarked: "bg-stone-100 text-stone-500",
};

/** One square in the 7-day meal chart. */
const DOT: Record<MealState, string> = {
  served: "bg-brand-600",
  serving: "bg-saffron-400",
  booked: "bg-white ring-2 ring-inset ring-brand-300",
  missed: "bg-rose-400",
  skipped: "bg-stone-200",
  unmarked: "bg-stone-200",
};

export default async function ParentHome({ searchParams }: { searchParams: Promise<{ child?: string }> }) {
  const session = await requireRole("parent");
  const kids = await myChildren(session.uid);
  const child = pickChild(kids, (await searchParams).child);
  if (!child) {
    return (
      <Card>
        <EmptyState icon={<UserX className="size-6" />} title="No student is linked to your account" description="Please contact the hostel office." />
      </Card>
    );
  }
  const today = localDate();
  const meals = await getMeals();
  const [leave, moves, week, leaveStats, unread] = await Promise.all([
    queryOne<LeaveRow>(`${LEAVE_SELECT} WHERE l.student_id = ? AND l.status IN ('pending','approved') ORDER BY l.from_at DESC LIMIT 1`, [child.id]),
    query<{ id: number; direction: string; moved_at: string; note: string | null }>(
      "SELECT id, direction, moved_at, note FROM movements WHERE student_id = ? ORDER BY moved_at DESC, id DESC LIMIT 6",
      [child.id]
    ),
    Promise.all(Array.from({ length: 7 }, (_, i) => mealDay(child.id, addDays(today, -i), meals))),
    queryOne<{ pending: number; to_ack: number }>(
      "SELECT SUM(status = 'pending') AS pending, SUM(status IN ('pending','approved') AND parent_ack_at IS NULL) AS to_ack FROM leave_requests WHERE student_id = ?",
      [child.id]
    ),
    unreadCount(session.uid),
  ]);
  const day = week[0];
  const first = child.full_name.split(" ")[0];
  const out = !!child.out_since;
  const left = child.status === "vacated";
  const lastMove = moves[0];
  const q = kids.length > 1 ? `?child=${child.id}` : "";

  const weekMeals = week.flat();
  const weekTaken = weekMeals.filter((m) => m.state === "served").length;
  const weekMissed = weekMeals.filter((m) => m.state === "missed").length;
  const weekBooked = weekTaken + weekMissed;
  const todayTaken = day.filter((m) => m.state === "served").length;
  const todayBooked = day.filter((m) => ["served", "serving", "booked", "missed"].includes(m.state)).length;
  const nextMeal = day.find((m) => m.state === "serving" || m.state === "booked");
  const toAck = Number(leaveStats?.to_ack ?? 0);
  const pending = Number(leaveStats?.pending ?? 0);
  const days = [...week].reverse(); // oldest first, today last

  const status = out
    ? { label: "Away from the hostel", sub: `Left ${fmtDT(child.out_since!)}`, icon: DoorOpen, cls: "bg-saffron-400 text-ink-900" }
    : left
      ? { label: "No longer a resident", sub: "Left the hostel", icon: DoorOpen, cls: "bg-white/15 text-white ring-1 ring-white/25" }
      : { label: "In the hostel", sub: lastMove?.direction === "in" ? `Back since ${fmtDT(lastMove.moved_at)}` : undefined, icon: Home, cls: "bg-emerald-400 text-ink-950" };

  const tiles = [
    {
      href: `/parent/leave${q}`,
      label: "Leave",
      value: toAck ? `${toAck} to confirm` : pending ? `${pending} waiting` : leave ? "Approved" : "None now",
      icon: CalendarCheck,
      tone: "from-sky-400 to-blue-600",
      alert: toAck > 0,
    },
    {
      href: `/parent/meals${q}`,
      label: "Meals · 7 days",
      value: weekBooked ? `${weekTaken} of ${weekBooked} eaten` : "None booked",
      icon: UtensilsCrossed,
      tone: "from-emerald-400 to-teal-600",
      alert: weekMissed > 0,
    },
    {
      href: "/parent/alerts",
      label: "Alerts",
      value: unread ? `${unread} new` : "All read",
      icon: Bell,
      tone: "from-rose-400 to-pink-600",
      alert: unread > 0,
    },
  ];

  return (
    <div className="space-y-5 sm:space-y-6">
      <ChildSwitcher children={kids} current={child.id} path="/parent" />

      {/* Child */}
      <section className="hero-mesh relative isolate animate-fade-up overflow-clip rounded-[28px] text-white shadow-[0_24px_50px_-24px] shadow-brand-900/50">
        <div className="mesh-grid pointer-events-none absolute inset-0 -z-10" aria-hidden />
        <div className="pointer-events-none absolute -right-16 -top-20 -z-10 size-72 rounded-full border border-white/[0.07]" aria-hidden />
        <div className="flex flex-col gap-5 p-5 sm:p-7 lg:flex-row lg:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-4 sm:gap-5">
            <StudentPhoto id={child.id} name={child.full_name} v={child.photo_v} size="2xl" square className="shrink-0 shadow-2xl ring-4 ring-white/80 max-sm:size-20" />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] text-white/70">Hello, {session.name.split(" ")[0]}</p>
              <h1 className="mt-0.5 truncate font-display text-[26px] font-medium leading-tight tracking-tight sm:text-[36px]">{child.full_name}</h1>
              <p className="truncate text-[13px] text-white/70">
                {child.reg_no}
                {child.course ? ` · ${child.course}` : ""}
                {child.year_of_study ? ` · ${ordinalYear(child.year_of_study)}` : ""}
              </p>
              <p className={cn("mt-2.5 inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold", status.cls)}>
                <status.icon className="size-3.5 shrink-0" />
                <span className="truncate">{status.label}</span>
              </p>
              {status.sub && <p className="mt-1 truncate text-[12px] text-white/65">{status.sub}</p>}
            </div>
          </div>
          {child.warden_mobile && (
            <div className="grid shrink-0 grid-cols-2 gap-2 lg:w-60 lg:grid-cols-1">
              <a href={`tel:${child.warden_mobile}`} className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl bg-saffron-400 px-3 text-sm font-semibold text-ink-900 shadow-md transition hover:bg-saffron-300 active:scale-95">
                {child.warden_id ? <UserPhoto id={child.warden_id} name={child.warden_name ?? "Warden"} v={child.warden_photo_v} size="xs" /> : <Phone className="size-4" />}
                Call warden
              </a>
              <a
                href={`https://wa.me/91${child.warden_mobile}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl bg-white/12 px-3 text-sm font-semibold text-white ring-1 ring-white/20 transition hover:bg-white/20 active:scale-95"
              >
                <MessageCircle className="size-4" /> WhatsApp
              </a>
            </div>
          )}
        </div>
        <div className="grid grid-cols-3 border-t border-white/10 bg-black/15 text-center">
          {[
            { label: "Room", value: child.room_number ?? "—", sub: child.bed_no ? `Bed ${child.bed_no}` : (child.block_name ?? "Not allocated") },
            { label: "Meals today", value: todayBooked ? `${todayTaken}/${todayBooked}` : "—", sub: nextMeal ? `${nextMeal.state === "serving" ? "Now" : "Next"}: ${nextMeal.name.replace("Evening ", "")}` : todayBooked ? "All done" : "None booked" },
            { label: "Missed · 7 days", value: String(weekMissed), sub: weekMissed ? "booked, not eaten" : "none missed" },
          ].map((f, i) => (
            <div key={f.label} className={cn("min-w-0 px-2 py-3 sm:py-4", i > 0 && "border-l border-white/10")}>
              <p className="truncate text-[10px] font-bold uppercase tracking-[0.12em] text-white/55">{f.label}</p>
              <p className={cn("num mt-0.5 truncate font-display text-xl font-semibold sm:text-2xl", f.label.startsWith("Missed") && weekMissed > 0 && "text-rose-200")}>{f.value}</p>
              <p className="truncate text-[11px] text-white/60">{f.sub}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Shortcuts */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
        {tiles.map((t) => (
          <Link key={t.label} href={t.href} className="group rounded-[22px] border border-line/80 bg-white p-3 shadow-[0_1px_2px_rgb(16_24_40/0.04),0_10px_30px_-14px_rgb(16_24_40/0.16)] transition hover:-translate-y-0.5 active:scale-[0.98] sm:p-4">
            <span className={cn("relative grid size-10 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-md", t.tone)}>
              <t.icon className="size-5" />
              {t.alert && <span className="absolute -right-1 -top-1 size-3 rounded-full bg-rose-500 ring-2 ring-white" />}
            </span>
            <p className="mt-2.5 truncate text-[11.5px] font-semibold text-muted">{t.label}</p>
            <p className={cn("truncate text-[13.5px] font-semibold sm:text-sm", t.alert ? "text-rose-600" : "text-body")}>{t.value}</p>
          </Link>
        ))}
      </div>

      {toAck > 0 && (
        <Link href={`/parent/leave${q}`} className="flex items-center gap-3 rounded-2xl border border-saffron-200 bg-gradient-to-r from-saffron-50 to-white p-4 shadow-sm transition hover:brightness-[0.98]">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-saffron-100 text-saffron-700">
            <CalendarCheck className="size-5" />
          </span>
          <span className="min-w-0 flex-1 text-sm">
            <span className="block font-semibold text-ink-900">{toAck === 1 ? "A leave request needs" : `${toAck} leave requests need`} your confirmation</span>
            <span className="block text-muted">Tap to let the hostel know you are aware.</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-ink-300" />
        </Link>
      )}

      <div className="grid gap-5 sm:gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-5 sm:space-y-6">
          {/* Today's meals */}
          <Card className="overflow-hidden">
            <CardHeader
              title="Today's meals"
              description={formatDate(today, { weekday: "long", day: "numeric", month: "long" })}
              action={
                <Link href={`/parent/meals${q}`} className="text-xs font-semibold text-brand-700 hover:underline">
                  History →
                </Link>
              }
            />
            <ol className="relative grid grid-cols-1 gap-2 p-4 sm:grid-cols-4 sm:gap-3">
              {day.map((m) => {
                const st = MEAL_STATE[m.state];
                const Icon = MEAL_ICON[m.code] ?? st.icon;
                const c = MEAL_COLORS[m.code] ?? MEAL_COLORS.lunch;
                return (
                  <li key={m.code} className={cn("flex items-center gap-3 rounded-2xl px-3 py-2.5 ring-1 sm:flex-col sm:items-start sm:gap-2 sm:p-3.5", c.soft, c.ring)}>
                    <span className={cn("grid size-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-md", c.tile)}>
                      <Icon className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-body">{m.name}</p>
                      <p className="truncate text-xs text-muted">{formatTime(m.start_time)}</p>
                    </div>
                    <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold", STATE_CHIP[m.state])}>
                      {m.state === "served" && m.servedAt ? `Ate ${formatTime(m.servedAt.slice(11, 16))}` : st.label}
                    </span>
                  </li>
                );
              })}
            </ol>
          </Card>

          {/* Last 7 days */}
          <Card className="overflow-hidden">
            <CardHeader
              title="Last 7 days"
              description={weekBooked ? `${first} ate ${weekTaken} of ${weekBooked} booked meals` : "No meals booked this week"}
              action={
                <Link href={`/parent/meals${q}`} className="text-xs font-semibold text-brand-700 hover:underline">
                  Details →
                </Link>
              }
            />
            <div className="p-4 sm:p-5">
              <div className="grid grid-cols-[5.5rem_repeat(7,minmax(0,1fr))] items-center gap-x-1.5 gap-y-2">
                <span />
                {days.map((d, i) => {
                  const date = addDays(today, -(6 - i));
                  return (
                    <span key={date} className={cn("text-center text-[10.5px] font-semibold leading-tight", i === 6 ? "text-brand-700" : "text-muted")}>
                      {i === 6 ? "Today" : formatDate(date, { weekday: "short" })}
                      <span className="block text-[10px] font-normal">{formatDate(date, { day: "numeric" })}</span>
                    </span>
                  );
                })}
                {meals.map((meal) => {
                  const Icon = MEAL_ICON[meal.code];
                  return (
                    <div key={meal.code} className="contents">
                      <span className="flex items-center gap-1.5 truncate text-[11.5px] font-semibold text-body">
                        {Icon && <Icon className="size-3.5 shrink-0 text-muted" />}
                        <span className="truncate">{meal.name.replace("Evening ", "")}</span>
                      </span>
                      {days.map((d, i) => {
                        const m = d.find((x) => x.code === meal.code);
                        return (
                          <span key={i} title={m ? `${meal.name}: ${MEAL_STATE[m.state].label}` : undefined} className={cn("mx-auto block h-5 w-full max-w-9 rounded-md", m ? DOT[m.state] : "bg-stone-100")} />
                        );
                      })}
                    </div>
                  );
                })}
              </div>
              <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-muted">
                {(
                  [
                    ["served", "Eaten"],
                    ["missed", "Booked, not eaten"],
                    ["booked", "Booked"],
                    ["skipped", "Not booked"],
                  ] as const
                ).map(([k, label]) => (
                  <span key={k} className="inline-flex items-center gap-1.5">
                    <span className={cn("size-3 rounded-[4px]", DOT[k])} /> {label}
                  </span>
                ))}
              </div>
            </div>
          </Card>

          {/* Leave */}
          <Card className="overflow-hidden">
            <CardHeader
              title="Leave"
              description={leave ? "The latest request" : undefined}
              action={
                <Link href={`/parent/leave${q}`} className="text-xs font-semibold text-brand-700 hover:underline">
                  All requests →
                </Link>
              }
            />
            {leave ? (
              <div className="space-y-4 p-5">
                <div className="flex items-start justify-between gap-3">
                  <LeaveSummary leave={leave} />
                  <LeaveBadge leave={leave} />
                </div>
                <LeaveSteps leave={leave} />
              </div>
            ) : (
              <div className="flex items-center gap-4 p-5">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
                  <CalendarCheck className="size-6" />
                </span>
                <div>
                  <p className="font-semibold text-body">No current leave requests</p>
                  <p className="text-sm text-muted">When {first} asks for leave, you&apos;ll see it here and get a message.</p>
                </div>
              </div>
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-5 sm:space-y-6">
          {/* In and out */}
          <Card className="overflow-hidden">
            <CardHeader title="In and out" description="When the hostel recorded leaving and returning" />
            {moves.length === 0 ? (
              <p className="flex items-center gap-2 px-5 py-6 text-sm text-muted">
                <Route className="size-4" /> No trips recorded yet.
              </p>
            ) : (
              <ol className="relative px-5 py-4">
                <span className="absolute bottom-7 left-[39px] top-7 w-px bg-line" aria-hidden />
                {moves.map((m) => {
                  const wentOut = m.direction === "out";
                  return (
                    <li key={m.id} className="relative flex items-center gap-3 py-2">
                      <span className={cn("relative grid size-10 shrink-0 place-items-center rounded-2xl ring-4 ring-white", wentOut ? "bg-violet-50 text-violet-600" : "bg-brand-50 text-brand-600")}>
                        {wentOut ? <DoorOpen className="size-[18px]" /> : <Home className="size-[18px]" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-body">{wentOut ? "Left the hostel" : "Came back"}</span>
                        {m.note && <span className="block truncate text-xs text-muted">{m.note}</span>}
                      </span>
                      <span className="shrink-0 text-xs font-semibold text-body">{fmtDT(m.moved_at)}</span>
                    </li>
                  );
                })}
              </ol>
            )}
          </Card>

          {/* Contacts */}
          <Card className="overflow-hidden">
            <CardHeader title="Hostel contacts" description={child.block_name ? `For ${child.block_name}` : undefined} />
            {child.warden_name ? (
              <div className="flex items-center gap-3 p-5">
                {child.warden_id ? <UserPhoto id={child.warden_id} name={child.warden_name} v={child.warden_photo_v} size="lg" /> : null}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-body">{child.warden_name}</p>
                  <p className="text-xs text-muted">Warden · looks after {first}&apos;s block</p>
                  {child.warden_mobile && <p className="num mt-0.5 text-xs font-semibold text-body">{child.warden_mobile}</p>}
                </div>
                {child.warden_mobile && (
                  <div className="flex shrink-0 gap-2">
                    <a href={`tel:${child.warden_mobile}`} aria-label={`Call ${child.warden_name}`} className="grid size-10 place-items-center rounded-full bg-brand-600 text-white shadow-md shadow-brand-600/30 transition active:scale-90">
                      <Phone className="size-4" />
                    </a>
                    <a
                      href={`https://wa.me/91${child.warden_mobile}`}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`WhatsApp ${child.warden_name}`}
                      className="grid size-10 place-items-center rounded-full bg-[#e7f8ee] text-[#128c4a] ring-1 ring-[#bfe9cf] transition active:scale-90"
                    >
                      <MessageCircle className="size-4" />
                    </a>
                  </div>
                )}
              </div>
            ) : (
              <p className="px-5 py-4 text-sm text-muted">Please contact the hostel office.</p>
            )}
            <p className="flex items-start gap-2 border-t border-line bg-canvas/60 px-5 py-3 text-xs text-muted">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-brand-600" /> You get a message when {first} leaves or returns, misses a booked meal or asks for leave.
            </p>
          </Card>

          {/* Alerts */}
          <Card className="overflow-hidden">
            <CardHeader
              title="Latest alerts"
              action={
                <Link href="/parent/alerts" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">
                  All <ChevronRight className="size-3" />
                </Link>
              }
            />
            <AlertsList userId={session.uid} limit={5} compact />
          </Card>
        </div>
      </div>
    </div>
  );
}
