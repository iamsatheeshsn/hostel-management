import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, BedDouble, Bell, CheckCircle2, ChevronRight, DoorOpen, Lock, Phone, QrCode, Wrench } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { addDays, currentMeal, formatTime, getMeals, localDate, nextMeal, roundInfo } from "@/lib/meals";
import { mealDay, myStudent, type MealState } from "@/lib/student";
import { fmtDT, LEAVE_SELECT, type LeaveRow } from "@/lib/leave";
import { unreadCount } from "@/lib/notify";
import { cn, formatDate } from "@/lib/utils";
import { menuFor } from "@/lib/waste";
import { leaveState } from "@/components/leave-ui";
import { MealCountdown } from "@/components/student/live";
import { AppCard, MEAL_ICON, Pill, SectionLabel, type Tint } from "@/components/student/ui";
import { PremarkForm } from "./premark-form";
import { StudentPhoto, UserPhoto } from "@/components/student-photo";

export const metadata: Metadata = { title: "Home" };

/** How each meal state looks on the timeline. */
const STATE_UI: Record<MealState, { label: string; tint: Tint; node: string }> = {
  served: { label: "Taken", tint: "violet", node: "bg-brand-600 text-white shadow-md shadow-brand-600/30" },
  serving: { label: "Serving now", tint: "lime", node: "bg-saffron-400 text-ink-950 shadow-md shadow-saffron-400/40" },
  booked: { label: "Booked", tint: "sky", node: "bg-white text-brand-600 ring-2 ring-brand-200" },
  missed: { label: "Missed", tint: "rose", node: "bg-rose-50 text-rose-500 ring-2 ring-rose-200" },
  skipped: { label: "Not booked", tint: "slate", node: "bg-stone-100 text-stone-400" },
  unmarked: { label: "Not marked", tint: "slate", node: "bg-stone-100 text-stone-400" },
};

const LEAVE_TINT: Record<string, Tint> = { amber: "amber", rose: "rose", slate: "slate", green: "violet", violet: "lime" };

export default async function StudentHome() {
  const session = await requireRole("student");
  const me = await myStudent(session.uid);
  if (!me) redirect("/login/student");
  const meals = await getMeals();
  const date = localDate();
  const info = await roundInfo();
  const [day, tomorrow, menu, unread, leave, roommates, complaints, week, outRow] = await Promise.all([
    mealDay(me.id, date, meals),
    query<{ meal_code: string; available: number; source: string }>("SELECT meal_code, available, source FROM meal_availability WHERE student_id = ? AND meal_date = ?", [me.id, info.mealDate]),
    menuFor(date),
    unreadCount(session.uid),
    queryOne<LeaveRow>(`${LEAVE_SELECT} WHERE l.student_id = ? AND (l.status = 'pending' OR (l.status = 'approved' AND NOT EXISTS (SELECT 1 FROM movements mv WHERE mv.leave_id = l.id AND mv.direction = 'in'))) ORDER BY l.from_at LIMIT 1`, [me.id]),
    me.room_id
      ? query<{ id: number; full_name: string; photo_v: number | null }>(
          `SELECT s.id, s.full_name, IF(s.photo_path IS NULL, NULL, UNIX_TIMESTAMP(s.updated_at)) AS photo_v
             FROM room_allocations ra JOIN students s ON s.id = ra.student_id WHERE ra.room_id = ? AND ra.end_date IS NULL AND s.id <> ? ORDER BY s.full_name`,
          [me.room_id, me.id]
        )
      : Promise.resolve([]),
    queryOne<{ resolved: number; open: number }>(
      "SELECT SUM(status = 'resolved') AS resolved, SUM(status IN ('submitted','in_review','assigned','in_progress')) AS open FROM complaints WHERE student_id = ?",
      [me.id]
    ),
    Promise.all(Array.from({ length: 7 }, (_, i) => mealDay(me.id, addDays(date, -i), meals))),
    queryOne<{ out_since: string | null }>("SELECT out_since FROM students WHERE id = ?", [me.id]),
  ]);
  const toConfirm = { n: Number(complaints?.resolved ?? 0) };
  const openComplaints = Number(complaints?.open ?? 0);
  const outSince = outRow?.out_since ?? null;
  const weekMeals = week.flat();
  const weekTaken = weekMeals.filter((m) => m.state === "served").length;
  const weekMissed = weekMeals.filter((m) => m.state === "missed").length;
  const cur = currentMeal(meals);
  const nxt = nextMeal(meals);
  const hero = cur ?? nxt;
  const heroState = hero ? day.find((d) => d.code === hero.code)?.state : null;
  const HeroIcon = hero ? MEAL_ICON[hero.code] : QrCode;
  const heroMenu = hero ? (menu[hero.code] ?? "").split(",").map((x) => x.trim()).filter(Boolean) : [];
  const staffMarked = tomorrow.some((t) => t.source !== "student");
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  const actions = [
    { href: "/student/qr", label: "Meal QR", icon: QrCode, cls: "from-brand-500 to-brand-700 text-white" },
    { href: "/student/leave", label: "Leave", icon: DoorOpen, cls: "from-saffron-300 to-saffron-500 text-ink-950" },
    { href: "/student/complaints", label: "Complaints", icon: Wrench, cls: "from-sky-400 to-sky-600 text-white", badge: Number(toConfirm?.n) || 0 },
    { href: "/student/alerts", label: "Alerts", icon: Bell, cls: "from-rose-400 to-rose-600 text-white", badge: unread },
  ];

  return (
    <div className="space-y-6">
      {/* Greeting */}
      <section className="flex items-center gap-4 pt-2">
        <Link href="/student/profile" className="shrink-0 transition active:scale-95">
          <StudentPhoto id={me.id} name={me.full_name} v={me.photo_v} size="xl" square className="shadow-lg ring-4 ring-white" />
        </Link>
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-brand-600">
            {greeting} · {formatDate(date, { weekday: "short", day: "numeric", month: "short" })}
          </p>
          <h1 className="truncate font-display text-[2rem] font-semibold leading-tight tracking-tight text-ink-900">Hi, {me.full_name.split(" ")[0]} 👋</h1>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {outSince ? (
              <Pill tint="amber" dot>
                Out since {fmtDT(outSince).split(", ").slice(-1)[0]}
              </Pill>
            ) : me.status === "on_leave" ? (
              <Pill tint="amber" dot>
                On leave
              </Pill>
            ) : (
              <Pill tint="violet" dot>
                In the hostel
              </Pill>
            )}
            {me.room_number && <Pill tint="sky">Room {me.room_number}</Pill>}
            <Pill tint={me.food_preference === "veg" ? "lime" : "rose"}>{me.food_preference === "veg" ? "Veg" : "Non-veg"}</Pill>
          </div>
        </div>
      </section>

      {/* Meal hero */}
      <Link
        href="/student/qr"
        className="group relative block overflow-clip rounded-[30px] bg-gradient-to-br from-brand-500 via-brand-700 to-ink-900 p-5 text-white shadow-[0_24px_48px_-20px] shadow-brand-700/70 transition active:scale-[0.985]"
      >
        <div className="grain absolute inset-0 opacity-70" aria-hidden />
        <HeroIcon className="absolute -bottom-6 -right-6 size-40 text-white/[0.07]" strokeWidth={1.25} aria-hidden />
        <div className="relative">
          <div className="flex items-start justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider backdrop-blur">
              {cur ? (
                <>
                  <span className="relative flex size-2">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-saffron-300 opacity-75" />
                    <span className="relative inline-flex size-2 rounded-full bg-saffron-400" />
                  </span>
                  Serving now
                </>
              ) : hero ? (
                "Up next"
              ) : (
                "Kitchen closed"
              )}
            </span>
            <span className="grid size-12 place-items-center rounded-2xl bg-saffron-400 text-ink-950 shadow-lg shadow-black/20 transition group-active:scale-90">
              <QrCode className="size-6" strokeWidth={2.2} />
            </span>
          </div>

          <p className="mt-3 font-display text-[1.9rem] font-semibold leading-none">{hero ? hero.name : "See you tomorrow"}</p>
          <p className="mt-1.5 text-sm text-white/70">{hero ? `${formatTime(hero.start_time)} – ${formatTime(hero.end_time)}` : "All of today's meals are over"}</p>

          {heroMenu.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {heroMenu.slice(0, 4).map((m) => (
                <span key={m} className="rounded-full bg-white/12 px-2.5 py-1 text-[11.5px] font-medium text-white/90 ring-1 ring-white/10">
                  {m}
                </span>
              ))}
            </div>
          )}

          {hero && (
            <div className="mt-4">
              <MealCountdown start={hero.start_time} end={hero.end_time} />
            </div>
          )}

          <div className="mt-4 flex items-center justify-between rounded-2xl bg-white/10 px-4 py-3 text-sm font-semibold ring-1 ring-white/10 backdrop-blur">
            <span>
              {heroState === "served" ? "You've had this meal ✓" : heroState === "skipped" ? "Not booked: show your QR to ask" : "Show my meal QR"}
            </span>
            <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
          </div>
        </div>
      </Link>

      {/* Quick actions */}
      <section className="grid grid-cols-4 gap-3">
        {actions.map(({ href, label, icon: Icon, cls, badge }) => (
          <Link key={href} href={href} className="flex flex-col items-center gap-1.5 transition active:scale-90">
            <span className={cn("relative grid size-[58px] place-items-center rounded-[20px] bg-gradient-to-br shadow-md shadow-ink-950/10", cls)}>
              <Icon className="size-6" />
              {!!badge && (
                <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-ink-950 px-1 text-[10px] font-bold text-white ring-2 ring-canvas">
                  {badge > 9 ? "9+" : badge}
                </span>
              )}
            </span>
            <span className="text-[12px] font-semibold text-body">{label}</span>
          </Link>
        ))}
      </section>

      {/* This week */}
      <AppCard className="p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[12px] font-bold uppercase tracking-[0.08em] text-muted">This week</p>
            <p className="mt-0.5 font-display text-xl font-semibold text-ink-900">
              {weekTaken} meal{weekTaken === 1 ? "" : "s"} taken
            </p>
          </div>
          <Link href="/student/meals" className="text-[13px] font-semibold text-brand-600">
            Details
          </Link>
        </div>
        <div className="mt-3 flex items-end gap-1.5">
          {[...week].reverse().map((d, i) => {
            const t = d.filter((m) => m.state === "served").length;
            const mi = d.filter((m) => m.state === "missed").length;
            const isToday = i === week.length - 1;
            return (
              <div key={i} className="flex flex-1 flex-col items-center gap-1">
                <div className="flex h-12 w-full flex-col-reverse gap-0.5 overflow-hidden rounded-lg bg-canvas p-0.5">
                  {Array.from({ length: t }).map((_, k) => (
                    <span key={`t${k}`} className="h-2.5 w-full rounded-[4px] bg-brand-500" />
                  ))}
                  {Array.from({ length: mi }).map((_, k) => (
                    <span key={`m${k}`} className="h-2.5 w-full rounded-[4px] bg-rose-300" />
                  ))}
                </div>
                <span className={cn("text-[10px] font-semibold", isToday ? "text-brand-600" : "text-muted")}>{formatDate(addDays(date, -(week.length - 1 - i)), { weekday: "narrow" })}</span>
              </div>
            );
          })}
        </div>
        <p className="mt-2.5 flex items-center gap-3 text-[11.5px] text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px] bg-brand-500" /> Taken
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px] bg-rose-300" /> Missed {weekMissed ? `(${weekMissed})` : ""}
          </span>
        </p>
      </AppCard>

      {(toConfirm.n > 0 || openComplaints > 0) && (
        <Link href="/student/complaints" className="block transition active:scale-[0.985]">
          <AppCard className={cn("flex items-center gap-3.5 p-4", toConfirm.n > 0 && "ring-2 ring-emerald-200")}>
            <span className={cn("grid size-12 shrink-0 place-items-center rounded-2xl text-white", toConfirm.n > 0 ? "bg-gradient-to-br from-emerald-400 to-teal-600" : "bg-gradient-to-br from-sky-400 to-sky-600")}>
              {toConfirm.n > 0 ? <CheckCircle2 className="size-6" /> : <Wrench className="size-6" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-body">
                {toConfirm.n > 0 ? `${toConfirm.n} complaint${toConfirm.n === 1 ? "" : "s"} fixed: please confirm` : `${openComplaints} complaint${openComplaints === 1 ? "" : "s"} in progress`}
              </p>
              <p className="truncate text-xs text-muted">{toConfirm.n > 0 ? "Tell the hostel if the problem is really solved" : "You'll get an alert when it's fixed"}</p>
            </div>
            <ChevronRight className="size-4 shrink-0 text-ink-300" />
          </AppCard>
        </Link>
      )}

      {/* Leave in progress */}
      {leave && (
        <Link href="/student/leave" className="block transition active:scale-[0.985]">
          <AppCard className="flex items-center gap-3.5 p-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-saffron-200 to-saffron-400 text-ink-950">
              <DoorOpen className="size-6" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="truncate font-semibold text-body">{leave.leave_type_label}</p>
                <Pill tint={LEAVE_TINT[leaveState(leave).tone] ?? "violet"} dot>
                  {leaveState(leave).label}
                </Pill>
              </div>
              <p className="mt-0.5 truncate text-xs text-muted">
                {fmtDT(leave.from_at)} → back by {fmtDT(leave.to_at)}
              </p>
            </div>
            <ChevronRight className="size-4 shrink-0 text-ink-300" />
          </AppCard>
        </Link>
      )}

      {/* Today timeline */}
      <section>
        <SectionLabel action={<Link href="/student/meals" className="text-[13px] font-semibold text-brand-600">History</Link>}>Today&apos;s meals</SectionLabel>
        <AppCard className="p-2">
          <ol>
            {day.map((m, i) => {
              const ui = STATE_UI[m.state];
              const Icon = MEAL_ICON[m.code];
              const now = cur?.code === m.code;
              return (
                <li key={m.code} className={cn("relative flex gap-3.5 rounded-[20px] p-3", now && "bg-brand-50/70 ring-1 ring-brand-100")}>
                  {i < day.length - 1 && <span className="absolute left-[33px] top-[54px] h-[calc(100%-38px)] w-0.5 rounded-full bg-line" aria-hidden />}
                  <span className={cn("relative z-[1] grid size-11 shrink-0 place-items-center rounded-2xl", ui.node)}>
                    <Icon className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1 pt-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-body">{m.name}</p>
                      <Pill tint={ui.tint}>{m.state === "served" && m.servedAt ? `Taken ${formatTime(m.servedAt.slice(11, 16))}` : ui.label}</Pill>
                    </div>
                    <p className="text-xs text-muted">
                      {formatTime(m.start_time)} – {formatTime(m.end_time)}
                    </p>
                    {menu[m.code] && <p className="mt-1 line-clamp-1 text-[12.5px] text-ink-600">{menu[m.code]}</p>}
                  </div>
                </li>
              );
            })}
          </ol>
        </AppCard>
      </section>

      {/* Tomorrow */}
      <section>
        <SectionLabel action={<span className="text-xs font-medium text-muted">{formatDate(info.mealDate, { weekday: "short", day: "numeric", month: "short" })}</span>}>
          Tomorrow
        </SectionLabel>
        <AppCard className="p-4">
          {!info.studentPremark || info.locked || staffMarked || me.status !== "active" ? (
            <>
              <p className="mb-3 flex items-center gap-1.5 text-[13px] text-muted">
                {info.locked ? (
                  <>
                    <Lock className="size-3.5" /> Headcount closed at {formatTime(info.cutoff)}
                  </>
                ) : staffMarked ? (
                  "Marked by the warden on the night round"
                ) : (
                  "The warden will mark your meals tonight"
                )}
              </p>
              <div className="grid grid-cols-4 gap-2">
                {meals.map((m) => {
                  const t = tomorrow.find((x) => x.meal_code === m.code);
                  const Icon = MEAL_ICON[m.code];
                  return (
                    <div
                      key={m.code}
                      className={cn(
                        "flex flex-col items-center gap-1 rounded-2xl px-1 py-3 text-center text-[11px] font-semibold",
                        !t ? "bg-canvas text-muted" : t.available ? "bg-brand-50 text-brand-700 ring-1 ring-brand-100" : "bg-stone-100 text-stone-400"
                      )}
                    >
                      <Icon className="size-5" />
                      {m.name.replace("Evening ", "")}
                      <span className="text-[10px] font-medium opacity-80">{!t ? "—" : t.available ? "Booked" : "Off"}</span>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <p className="mb-3 text-[13px] text-muted">Tap a meal to switch it on or off. You can change this until {formatTime(info.cutoff)}.</p>
              <PremarkForm
                meals={meals.map((m) => ({ code: m.code, name: m.name }))}
                initial={Object.fromEntries(meals.map((m) => [m.code, tomorrow.find((t) => t.meal_code === m.code)?.available !== 0]))}
              />
            </>
          )}
        </AppCard>
      </section>

      {/* Room */}
      <section>
        <SectionLabel>My room</SectionLabel>
        <AppCard className="overflow-hidden">
          <Link href="/student/profile" className="flex items-center gap-4 p-4 transition active:bg-canvas">
            <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-100 to-brand-200 text-brand-700">
              <BedDouble className="size-7" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-xl font-semibold text-ink-900">{me.room_number ? `Room ${me.room_number}` : "No room yet"}</p>
              <p className="truncate text-xs text-muted">{me.room_number ? `Bed ${me.bed_no} · ${me.block_name} · ${me.floor_name}` : "The hostel office will allocate one"}</p>
            </div>
            <ChevronRight className="size-4 shrink-0 text-ink-300" />
          </Link>
          {roommates.length > 0 && (
            <div className="flex items-center gap-3 border-t border-line/80 px-4 py-3">
              <div className="flex shrink-0 -space-x-2">
                {roommates.slice(0, 3).map((r) => (
                  <span key={r.id} title={r.full_name} className="rounded-full ring-2 ring-white">
                    {/* Students can open only their own photo, so roommates show initials */}
                    <StudentPhoto id={r.id} name={r.full_name} v={null} size="sm" />
                  </span>
                ))}
              </div>
              <p className="min-w-0 truncate text-sm text-muted">
                <span className="font-semibold text-body">Roommates:</span> {roommates.map((r) => r.full_name.split(" ")[0]).join(", ")}
              </p>
            </div>
          )}
          {me.warden_mobile && (
            <a href={`tel:${me.warden_mobile}`} className="flex items-center justify-between border-t border-line/80 px-4 py-3 text-sm transition active:bg-canvas">
              <span className="flex items-center gap-2.5 text-muted">
                {me.warden_id && <UserPhoto id={me.warden_id} name={me.warden_name ?? "Warden"} v={me.warden_photo_v} size="sm" />}
                <span>
                  Warden · <span className="font-semibold text-body">{me.warden_name}</span>
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-600 px-3 py-1.5 text-xs font-bold text-white">
                <Phone className="size-3.5" /> Call
              </span>
            </a>
          )}
        </AppCard>
      </section>
    </div>
  );
}
