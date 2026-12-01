import type { Metadata } from "next";
import Link from "next/link";
import { BedDouble, CalendarCheck, ChevronRight, DoorOpen, Home, MessageCircle, Phone, Route, ShieldCheck, UserX, UtensilsCrossed } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { fmtDT, LEAVE_SELECT, type LeaveRow } from "@/lib/leave";
import { addDays, formatTime, getMeals, localDate } from "@/lib/meals";
import { myChildren, pickChild } from "@/lib/parent";
import { mealDay } from "@/lib/student";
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
import { ProfileFacts, QuickLink, ordinalYear, type ProfileFact } from "@/components/student/profile-ui";

export const metadata: Metadata = { title: "Parent portal" };

const STATE_CHIP: Record<string, string> = {
  served: "bg-brand-600 text-white",
  serving: "bg-saffron-400 text-ink-900",
  booked: "bg-brand-50 text-brand-700 ring-1 ring-brand-200",
  missed: "bg-rose-50 text-rose-700 ring-1 ring-rose-200",
  skipped: "bg-stone-100 text-stone-500",
  unmarked: "bg-stone-100 text-stone-500",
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
  const [leave, moves, week] = await Promise.all([
    queryOne<LeaveRow>(`${LEAVE_SELECT} WHERE l.student_id = ? AND l.status IN ('pending','approved') ORDER BY l.from_at DESC LIMIT 1`, [child.id]),
    query<{ id: number; direction: string; moved_at: string; note: string | null }>(
      "SELECT id, direction, moved_at, note FROM movements WHERE student_id = ? ORDER BY moved_at DESC, id DESC LIMIT 6",
      [child.id]
    ),
    Promise.all(Array.from({ length: 7 }, (_, i) => mealDay(child.id, addDays(today, -i), meals))),
  ]);
  const day = week[0];
  const first = child.full_name.split(" ")[0];
  const out = !!child.out_since;
  const left = child.status === "vacated";
  const lastMove = moves[0];

  const weekMeals = week.flat();
  const weekTaken = weekMeals.filter((m) => m.state === "served").length;
  const weekMissed = weekMeals.filter((m) => m.state === "missed").length;
  const todayTaken = day.filter((m) => m.state === "served").length;
  const todayBooked = day.filter((m) => ["served", "serving", "booked", "missed"].includes(m.state)).length;
  const nextMeal = day.find((m) => m.state === "serving" || m.state === "booked");

  const facts: ProfileFact[] = [
    { label: "Room", value: child.room_number ? `${child.room_number}${child.bed_no ? ` · Bed ${child.bed_no}` : ""}` : "Not allocated", sub: child.block_name ?? undefined, icon: BedDouble },
    out
      ? { label: "Right now", value: "Away from the hostel", sub: `Since ${fmtDT(child.out_since!)}`, icon: DoorOpen, alert: true }
      : { label: "Right now", value: left ? "Left the hostel" : "In the hostel", sub: lastMove?.direction === "in" ? `Back since ${fmtDT(lastMove.moved_at)}` : undefined, icon: Home },
    {
      label: "Meals today",
      value: todayBooked ? `${todayTaken} of ${todayBooked} taken` : "None booked",
      sub: nextMeal ? `${nextMeal.state === "serving" ? "Serving now" : "Next"}: ${nextMeal.name}` : undefined,
      icon: UtensilsCrossed,
    },
    {
      label: "This week",
      value: `${weekTaken} meal${weekTaken === 1 ? "" : "s"} taken`,
      sub: weekMissed ? `${weekMissed} booked but missed` : "None missed",
      icon: CalendarCheck,
      alert: weekMissed > 0,
    },
  ];

  return (
    <div className="space-y-6">
      <ChildSwitcher children={kids} current={child.id} path="/parent" />

      {/* Header */}
      <section className="hero-mesh relative isolate animate-fade-up overflow-clip rounded-[28px] text-white shadow-[0_24px_50px_-24px] shadow-brand-900/50">
        <div className="mesh-grid pointer-events-none absolute inset-0 -z-10" aria-hidden />
        <div className="pointer-events-none absolute -right-16 -top-20 -z-10 size-72 rounded-full border border-white/[0.07]" aria-hidden />
        <div className="flex flex-col gap-6 px-6 pb-6 pt-6 sm:px-8 sm:pt-7 xl:flex-row xl:items-end xl:justify-between">
          <div className="flex min-w-0 flex-1 flex-col gap-5 sm:flex-row sm:items-end">
            <StudentPhoto id={child.id} name={child.full_name} v={child.photo_v} size="hero" square className="shrink-0 shadow-2xl ring-4 ring-white/80" />
            <div className="min-w-0 flex-1 pb-1">
              <p className="text-sm text-white/70">Hello, {session.name.split(" ")[0]}</p>
              <h1 className="mt-1 font-display text-3xl font-medium leading-tight tracking-tight sm:text-[40px]">
                {first} is{" "}
                <span className={out ? "text-saffron-300" : "underline decoration-saffron-400 decoration-4 underline-offset-[10px]"}>
                  {out ? "away" : left ? "no longer a resident" : "in the hostel"}
                </span>
              </h1>
              <p className="mt-2 text-sm text-white/75">
                {child.full_name} · {child.reg_no}
                {child.course ? ` · ${child.course}` : ""}
                {child.year_of_study ? ` · ${ordinalYear(child.year_of_study)}` : ""}
              </p>
              {out && (
                <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-saffron-400 px-3 py-1 text-xs font-bold text-ink-900">
                  <DoorOpen className="size-3.5" /> Left the hostel {fmtDT(child.out_since!)}
                </p>
              )}
            </div>
          </div>
          {child.warden_mobile && (
            <div className="flex shrink-0 flex-wrap gap-2 xl:justify-end">
              <a href={`tel:${child.warden_mobile}`} className="inline-flex h-9 items-center gap-2 rounded-xl bg-saffron-400 py-1 pl-1 pr-3.5 text-sm font-semibold text-ink-900 shadow-md transition hover:bg-saffron-300">
                {child.warden_id ? <UserPhoto id={child.warden_id} name={child.warden_name ?? "Warden"} v={child.warden_photo_v} size="xs" /> : <Phone className="ml-1.5 size-4" />}
                Call warden
              </a>
              <QuickLink href={`https://wa.me/91${child.warden_mobile}`} icon={<MessageCircle className="size-4" />} external>
                WhatsApp
              </QuickLink>
            </div>
          )}
        </div>
        <ProfileFacts facts={facts} />
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          {/* Today's meals */}
          <Card className="overflow-hidden">
            <CardHeader
              title="Today's meals"
              description={formatDate(today, { weekday: "long", day: "numeric", month: "long" })}
              action={
                <Link href={`/parent/meals?child=${child.id}`} className="text-xs font-semibold text-brand-700 hover:underline">
                  History →
                </Link>
              }
            />
            <ul className="grid gap-3 p-4 sm:grid-cols-2">
              {day.map((m) => {
                const st = MEAL_STATE[m.state];
                const Icon = MEAL_ICON[m.code] ?? st.icon;
                const c = MEAL_COLORS[m.code] ?? MEAL_COLORS.lunch;
                return (
                  <li key={m.code} className={cn("flex items-center gap-3 rounded-2xl px-3.5 py-3 ring-1", c.soft, c.ring)}>
                    <span className={cn("grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-md", c.tile)}>
                      <Icon className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-body">{m.name}</p>
                      <p className="truncate text-xs text-muted">
                        {formatTime(m.start_time)} – {formatTime(m.end_time)}
                      </p>
                    </div>
                    <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold", STATE_CHIP[m.state])}>
                      {m.state === "served" && m.servedAt ? `Taken ${formatTime(m.servedAt.slice(11, 16))}` : st.label}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>

          {/* Leave */}
          <Card className="overflow-hidden">
            <CardHeader
              title="Leave"
              description={leave ? "The latest request" : undefined}
              action={
                <Link href={`/parent/leave?child=${child.id}`} className="text-xs font-semibold text-brand-700 hover:underline">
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
        </div>

        <div className="min-w-0 space-y-6">
          {/* Contacts */}
          <Card className="overflow-hidden">
            <CardHeader title="Hostel contacts" description={child.block_name ? `For ${child.block_name}` : undefined} />
            {child.warden_name ? (
              <div className="p-5">
                <div className="flex items-center gap-3">
                  {child.warden_id ? <UserPhoto id={child.warden_id} name={child.warden_name} v={child.warden_photo_v} size="lg" /> : null}
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-body">{child.warden_name}</p>
                    <p className="text-xs text-muted">Warden · looks after {first}&apos;s block</p>
                  </div>
                </div>
                {child.warden_mobile && (
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <a href={`tel:${child.warden_mobile}`} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-canvas text-xs font-semibold text-body ring-1 ring-line hover:text-brand-700">
                      <Phone className="size-3.5" /> {child.warden_mobile}
                    </a>
                    <a href={`https://wa.me/91${child.warden_mobile}`} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#e7f8ee] text-xs font-semibold text-[#128c4a] ring-1 ring-[#bfe9cf] hover:brightness-95">
                      <MessageCircle className="size-3.5" /> WhatsApp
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
            <AlertsList userId={session.uid} limit={6} compact />
          </Card>
        </div>
      </div>
    </div>
  );
}
