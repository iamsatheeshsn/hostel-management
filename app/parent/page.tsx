import type { Metadata } from "next";
import Link from "next/link";
import { Bell, CalendarCheck, ChevronRight, DoorOpen, House, MessageCircle, Phone, Route, ShieldCheck, UserX, UtensilsCrossed } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { fmtDT, LEAVE_SELECT, type LeaveRow } from "@/lib/leave";
import { addDays, formatTime, getMeals, localDate } from "@/lib/meals";
import { unreadCount } from "@/lib/notify";
import { myChildren, pickChild } from "@/lib/parent";
import { mealDay, type MealState } from "@/lib/student";
import { cn, formatDate } from "@/lib/utils";
import { LeaveSteps, leaveState } from "@/components/leave-ui";
import { MEAL_STATE } from "@/components/meal-chip";
import { MEAL_COLORS } from "@/components/meal-stats";
import { AppCard, MEAL_ICON, Pill, SectionLabel, type Tint } from "@/components/student/ui";
import { ChildSwitcher } from "./child-switcher";
import { StudentPhoto, UserPhoto } from "@/components/student-photo";
import { ordinalYear } from "@/components/student/profile-ui";

export const metadata: Metadata = { title: { absolute: "Home · C.A.T Parent" } };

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

const LEAVE_TINT: Record<string, Tint> = { amber: "amber", rose: "rose", slate: "slate", green: "lime", violet: "violet" };

export default async function ParentHome({ searchParams }: { searchParams: Promise<{ child?: string }> }) {
  const session = await requireRole("parent");
  const kids = await myChildren(session.uid);
  const child = pickChild(kids, (await searchParams).child);
  if (!child) {
    return (
      <AppCard className="mt-6 flex flex-col items-center px-6 py-12 text-center">
        <span className="grid size-16 place-items-center rounded-full bg-canvas text-ink-400 ring-1 ring-line">
          <UserX className="size-7" />
        </span>
        <p className="mt-4 text-[17px] font-semibold text-body">No student is linked to your account</p>
        <p className="mt-1 text-sm text-muted">Please contact the hostel office.</p>
      </AppCard>
    );
  }
  const today = localDate();
  const meals = await getMeals();
  const [leave, moves, week, leaveStats, unread] = await Promise.all([
    queryOne<LeaveRow>(`${LEAVE_SELECT} WHERE l.student_id = ? AND l.status IN ('pending','approved') ORDER BY l.from_at DESC LIMIT 1`, [child.id]),
    query<{ id: number; direction: string; moved_at: string; note: string | null }>(
      "SELECT id, direction, moved_at, note FROM movements WHERE student_id = ? ORDER BY moved_at DESC, id DESC LIMIT 4",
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
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  const status = out
    ? { label: "Away from the hostel", sub: `Left ${fmtDT(child.out_since!)}`, icon: DoorOpen, cls: "bg-saffron-400 text-ink-900" }
    : left
      ? { label: "No longer a resident", sub: "Left the hostel", icon: DoorOpen, cls: "bg-white/15 text-white ring-1 ring-white/25" }
      : { label: "In the hostel", sub: lastMove?.direction === "in" ? `Back since ${fmtDT(lastMove.moved_at)}` : "Safe in the hostel", icon: House, cls: "bg-emerald-400 text-ink-950" };

  const actions = [
    { href: `/parent/leave${q}`, label: "Leave", icon: CalendarCheck, cls: "from-sky-400 to-blue-600 text-white", badge: toAck || pending },
    { href: `/parent/meals${q}`, label: "Meals", icon: UtensilsCrossed, cls: "from-emerald-400 to-teal-600 text-white", badge: 0 },
    { href: "/parent/alerts", label: "Alerts", icon: Bell, cls: "from-rose-400 to-rose-600 text-white", badge: unread },
    child.warden_mobile
      ? { href: `tel:${child.warden_mobile}`, label: "Call warden", icon: Phone, cls: "from-saffron-300 to-saffron-500 text-ink-950", badge: 0 }
      : { href: "/parent/profile", label: "Contacts", icon: Phone, cls: "from-saffron-300 to-saffron-500 text-ink-950", badge: 0 },
  ];
  const lt = leave ? leaveState(leave) : null;

  return (
    <div className="space-y-6">
      {/* Greeting */}
      <section className="pt-2">
        <p className="text-[13px] font-semibold text-brand-600">
          {greeting} · {formatDate(today, { weekday: "short", day: "numeric", month: "short" })}
        </p>
        <h1 className="truncate font-display text-[2rem] font-semibold leading-tight tracking-tight text-ink-900">Hi, {session.name.split(" ")[0]} 👋</h1>
      </section>

      <ChildSwitcher children={kids} current={child.id} path="/parent" />

      {/* Child card */}
      <section className="relative overflow-clip rounded-[30px] bg-gradient-to-br from-brand-500 via-brand-700 to-ink-900 text-white shadow-[0_24px_48px_-20px] shadow-brand-700/70">
        <div className="grain absolute inset-0 opacity-70" aria-hidden />
        <div className="absolute -right-10 -top-12 size-44 rounded-full bg-saffron-400/20 blur-2xl" aria-hidden />
        <div className="relative flex items-center gap-4 p-5">
          <StudentPhoto id={child.id} name={child.full_name} v={child.photo_v} size="xl" square className="shrink-0 shadow-xl ring-4 ring-white/70" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-[1.4rem] font-semibold leading-tight">{child.full_name}</p>
            <p className="truncate text-[12.5px] text-white/70">
              {child.course ?? "Student"}
              {child.year_of_study ? ` · ${ordinalYear(child.year_of_study)}` : ""}
            </p>
            <p className={cn("mt-2 inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-bold", status.cls)}>
              <status.icon className="size-3.5 shrink-0" />
              <span className="truncate">{status.label}</span>
            </p>
          </div>
        </div>
        <p className="relative -mt-2 px-5 pb-4 text-[12px] text-white/65">{status.sub}</p>
        <div className="relative grid grid-cols-3 border-t border-white/10 bg-black/15 text-center">
          {[
            { label: "Room", value: child.room_number ?? "—", sub: child.bed_no ? `Bed ${child.bed_no}` : "Not allocated" },
            { label: "Today", value: todayBooked ? `${todayTaken}/${todayBooked}` : "—", sub: nextMeal ? `${nextMeal.state === "serving" ? "Now" : "Next"}: ${nextMeal.name.replace("Evening ", "")}` : todayBooked ? "All done" : "No meals" },
            { label: "Missed · 7d", value: String(weekMissed), sub: weekMissed ? "booked, not eaten" : "none missed" },
          ].map((f, i) => (
            <div key={f.label} className={cn("min-w-0 px-2 py-3", i > 0 && "border-l border-white/10")}>
              <p className="truncate text-[9.5px] font-bold uppercase tracking-[0.12em] text-white/55">{f.label}</p>
              <p className={cn("num mt-0.5 truncate font-display text-xl font-semibold", f.label.startsWith("Missed") && weekMissed > 0 && "text-rose-200")}>{f.value}</p>
              <p className="truncate text-[10.5px] text-white/60">{f.sub}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Quick actions */}
      <section className="grid grid-cols-4 gap-2">
        {actions.map((a) => (
          <Link key={a.label} href={a.href} className="flex flex-col items-center gap-1.5 rounded-[22px] bg-white px-1 py-3 text-center shadow-sm ring-1 ring-line/70 transition active:scale-95">
            <span className={cn("relative grid size-11 place-items-center rounded-2xl bg-gradient-to-br shadow-md", a.cls)}>
              <a.icon className="size-5" />
              {a.badge > 0 && (
                <span className="absolute -right-1.5 -top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">
                  {a.badge > 9 ? "9+" : a.badge}
                </span>
              )}
            </span>
            <span className="w-full truncate text-[11.5px] font-semibold text-body">{a.label}</span>
          </Link>
        ))}
      </section>

      {toAck > 0 && (
        <Link href={`/parent/leave${q}`} className="flex items-center gap-3 rounded-[22px] bg-gradient-to-r from-saffron-100 to-white p-4 shadow-sm ring-1 ring-saffron-200 transition active:scale-[0.98]">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-saffron-400 text-ink-950">
            <CalendarCheck className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold text-ink-900">{toAck === 1 ? "A leave request needs" : `${toAck} leave requests need`} you</span>
            <span className="block text-[12.5px] text-muted">Tap to let the hostel know you&apos;re aware.</span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-ink-300" />
        </Link>
      )}

      {/* Today's meals */}
      <section>
        <SectionLabel
          action={
            <Link href={`/parent/meals${q}`} className="text-xs font-semibold text-brand-600">
              History
            </Link>
          }
        >
          Today&apos;s meals
        </SectionLabel>
        <AppCard className="divide-y divide-line/70 overflow-hidden">
          {day.map((m) => {
            const st = MEAL_STATE[m.state];
            const Icon = MEAL_ICON[m.code] ?? st.icon;
            const c = MEAL_COLORS[m.code] ?? MEAL_COLORS.lunch;
            return (
              <div key={m.code} className="flex items-center gap-3 px-4 py-3">
                <span className={cn("grid size-10 shrink-0 place-items-center rounded-[14px] bg-gradient-to-br text-white shadow-sm", c.tile)}>
                  <Icon className="size-[18px]" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold text-body">{m.name}</p>
                  <p className="truncate text-xs text-muted">
                    {formatTime(m.start_time)} – {formatTime(m.end_time)}
                  </p>
                </div>
                <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold", STATE_CHIP[m.state])}>
                  {m.state === "served" && m.servedAt ? `Ate ${formatTime(m.servedAt.slice(11, 16))}` : st.label}
                </span>
              </div>
            );
          })}
        </AppCard>
      </section>

      {/* Last 7 days */}
      <section>
        <SectionLabel action={<span className="text-xs font-semibold text-muted">{weekBooked ? `${weekTaken} of ${weekBooked} eaten` : "None booked"}</span>}>Last 7 days</SectionLabel>
        <AppCard className="p-4">
          <div className="grid grid-cols-[4.75rem_repeat(7,minmax(0,1fr))] items-center gap-x-1 gap-y-2">
            <span />
            {days.map((_, i) => {
              const date = addDays(today, -(6 - i));
              return (
                <span key={date} className={cn("text-center text-[10px] font-bold uppercase leading-tight", i === 6 ? "text-brand-600" : "text-muted")}>
                  {i === 6 ? "Today" : formatDate(date, { weekday: "short" })}
                  <span className="block text-[10px] font-medium normal-case">{formatDate(date, { day: "numeric" })}</span>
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
                    return <span key={i} title={m ? `${meal.name}: ${MEAL_STATE[m.state].label}` : undefined} className={cn("mx-auto block h-6 w-full rounded-lg", m ? DOT[m.state] : "bg-stone-100")} />;
                  })}
                </div>
              );
            })}
          </div>
          <div className="mt-3.5 flex flex-wrap justify-center gap-x-3.5 gap-y-1.5 text-[11px] text-muted">
            {(
              [
                ["served", "Eaten"],
                ["missed", "Not eaten"],
                ["booked", "Booked"],
                ["skipped", "Not booked"],
              ] as const
            ).map(([k, label]) => (
              <span key={k} className="inline-flex items-center gap-1.5">
                <span className={cn("size-3 rounded-[4px]", DOT[k])} /> {label}
              </span>
            ))}
          </div>
        </AppCard>
      </section>

      {/* Leave */}
      <section>
        <SectionLabel
          action={
            <Link href={`/parent/leave${q}`} className="text-xs font-semibold text-brand-600">
              All requests
            </Link>
          }
        >
          Leave
        </SectionLabel>
        {leave && lt ? (
          <Link href={`/parent/leave${q}`} className="block transition active:scale-[0.985]">
            <AppCard className="space-y-4 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[12px] font-semibold text-muted">{leave.leave_type_label}</p>
                  <p className="font-semibold text-body">
                    {fmtDT(leave.from_at)} → {fmtDT(leave.to_at)}
                  </p>
                  <p className="truncate text-[13px] text-muted">{leave.reason}</p>
                </div>
                <Pill tint={LEAVE_TINT[lt.tone] ?? "slate"}>{lt.label}</Pill>
              </div>
              <LeaveSteps leave={leave} />
            </AppCard>
          </Link>
        ) : (
          <AppCard className="flex items-center gap-3.5 p-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
              <CalendarCheck className="size-6" />
            </span>
            <div className="min-w-0">
              <p className="font-semibold text-body">No leave right now</p>
              <p className="text-[13px] text-muted">When {first} asks for leave, you&apos;ll see it here and get a message.</p>
            </div>
          </AppCard>
        )}
      </section>

      {/* In and out */}
      <section>
        <SectionLabel>In and out</SectionLabel>
        <AppCard className="overflow-hidden">
          {moves.length === 0 ? (
            <p className="flex items-center gap-2 px-4 py-5 text-sm text-muted">
              <Route className="size-4" /> No trips recorded yet.
            </p>
          ) : (
            <ul className="divide-y divide-line/70">
              {moves.map((m) => {
                const wentOut = m.direction === "out";
                return (
                  <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                    <span className={cn("grid size-10 shrink-0 place-items-center rounded-[14px]", wentOut ? "bg-violet-100 text-violet-600" : "bg-brand-100 text-brand-600")}>
                      {wentOut ? <DoorOpen className="size-[18px]" /> : <House className="size-[18px]" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-semibold text-body">{wentOut ? "Left the hostel" : "Came back"}</span>
                      {m.note && <span className="block truncate text-xs text-muted">{m.note}</span>}
                    </span>
                    <span className="shrink-0 text-right text-xs font-semibold text-body">{fmtDT(m.moved_at)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </AppCard>
      </section>

      {/* Warden */}
      {child.warden_name && (
        <section>
          <SectionLabel>Warden</SectionLabel>
          <AppCard className="flex items-center gap-3 p-4">
            {child.warden_id ? <UserPhoto id={child.warden_id} name={child.warden_name} v={child.warden_photo_v} size="lg" /> : null}
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold text-body">{child.warden_name}</p>
              <p className="truncate text-xs text-muted">Looks after {child.block_name ?? `${first}'s block`}</p>
            </div>
            {child.warden_mobile && (
              <div className="flex shrink-0 gap-2">
                <a
                  href={`https://wa.me/91${child.warden_mobile}`}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`WhatsApp ${child.warden_name}`}
                  className="grid size-11 place-items-center rounded-full bg-[#e7f8ee] text-[#128c4a] ring-1 ring-[#bfe9cf] transition active:scale-90"
                >
                  <MessageCircle className="size-5" />
                </a>
                <a href={`tel:${child.warden_mobile}`} aria-label={`Call ${child.warden_name}`} className="grid size-11 place-items-center rounded-full bg-brand-600 text-white shadow-md shadow-brand-600/30 transition active:scale-90">
                  <Phone className="size-5" />
                </a>
              </div>
            )}
          </AppCard>
          <p className="mt-2 flex items-start gap-1.5 px-1 text-[11.5px] text-muted">
            <ShieldCheck className="mt-px size-3.5 shrink-0 text-brand-600" /> You get a message when {first} leaves or returns, misses a booked meal or asks for leave.
          </p>
        </section>
      )}
    </div>
  );
}
