import type { Metadata } from "next";
import Link from "next/link";
import { BedDouble, CalendarCheck, ChevronRight, DoorOpen, Home, Phone, UserX } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { fmtDT, LEAVE_SELECT, type LeaveRow } from "@/lib/leave";
import { formatTime, getMeals, localDate } from "@/lib/meals";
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

export const metadata: Metadata = { title: "Parent portal" };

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
  const [meals, leave, lastMove] = await Promise.all([
    getMeals(),
    queryOne<LeaveRow>(`${LEAVE_SELECT} WHERE l.student_id = ? AND l.status IN ('pending','approved') ORDER BY l.from_at DESC LIMIT 1`, [child.id]),
    queryOne<{ direction: string; moved_at: string }>("SELECT direction, moved_at FROM movements WHERE student_id = ? ORDER BY moved_at DESC, id DESC LIMIT 1", [child.id]),
  ]);
  const day = await mealDay(child.id, today, meals);
  const first = child.full_name.split(" ")[0];
  const out = !!child.out_since;
  const status = child.status === "vacated" ? "Has left the hostel" : out ? `Outside the hostel since ${fmtDT(child.out_since!)}` : "In the hostel";
  const moves = await query<{ id: number; direction: string; moved_at: string; note: string | null }>(
    "SELECT id, direction, moved_at, note FROM movements WHERE student_id = ? ORDER BY moved_at DESC, id DESC LIMIT 6",
    [child.id]
  );

  return (
    <>
      <ChildSwitcher children={kids} current={child.id} path="/parent" />

      <section className="hero-mesh isolate relative mb-6 animate-fade-up overflow-clip rounded-[28px] p-6 text-white sm:p-8 shadow-[0_24px_50px_-24px] shadow-brand-900/50"><div className="mesh-grid pointer-events-none absolute inset-0 -z-10" aria-hidden /><div className="pointer-events-none absolute -right-10 -top-16 -z-10 size-56 rounded-full bg-white/10 blur-3xl" aria-hidden />
        <div className="flex items-center gap-4">
          <StudentPhoto id={child.id} name={child.full_name} v={child.photo_v} size="xl" square className="ring-4 ring-white/30 shadow-xl" />
          <p className="text-sm text-ink-300">Hello, {session.name.split(" ")[0]}</p>
        </div>
        <h1 className="mt-4 font-display text-3xl font-medium tracking-tight sm:text-4xl">
          {first} is <span className={out ? "text-saffron-300" : "underline decoration-saffron-400 decoration-4 underline-offset-[10px]"}>{out ? "away" : child.status === "vacated" ? "no longer a resident" : "in the hostel"}</span>
        </h1>
        <p className="mt-2 text-sm text-ink-300">{status}</p>
        <div className="mt-5 flex flex-wrap gap-2 text-sm">
          {child.room_number && (
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 font-semibold">
              <BedDouble className="size-4 text-saffron-300" /> Room {child.room_number} · {child.block_name}
            </span>
          )}
          {lastMove && (
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5">
              {lastMove.direction === "out" ? <DoorOpen className="size-4" /> : <Home className="size-4" />}
              {lastMove.direction === "out" ? "Left" : "Returned"} {fmtDT(lastMove.moved_at)}
            </span>
          )}
          {child.warden_mobile && (
            <a href={`tel:${child.warden_mobile}`} className="inline-flex items-center gap-2 rounded-full bg-saffron-400 py-1 pl-1 pr-3.5 font-semibold text-ink-900">
              {child.warden_id ? <UserPhoto id={child.warden_id} name={child.warden_name ?? "Warden"} v={child.warden_photo_v} size="xs" /> : null}
              <Phone className="size-4" /> Call warden ({child.warden_name})
            </a>
          )}
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Today's meals" description={formatDate(today, { weekday: "long", day: "numeric", month: "long" })} action={<Link href={`/parent/meals?child=${child.id}`} className="text-xs font-semibold text-brand-700">History →</Link>} />
            <ul className="grid gap-2 p-4 sm:grid-cols-2">
              {day.map((m) => {
                const st = MEAL_STATE[m.state];
                const Icon = MEAL_ICON[m.code] ?? st.icon;
                const c = MEAL_COLORS[m.code] ?? MEAL_COLORS.lunch;
                return (
                  <li key={m.code} className={cn("flex items-center gap-3 rounded-2xl px-3 py-2.5 ring-1", c.soft, c.ring)}>
                    <span className={cn("grid size-10 place-items-center rounded-xl bg-gradient-to-br text-white shadow-md", c.tile)}>
                      <Icon className="size-[18px]" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-body">{m.name}</p>
                      <p className="text-xs text-muted">{m.state === "served" && m.servedAt ? `Taken at ${formatTime(m.servedAt.slice(11, 16))}` : st.label}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card>
            <CardHeader title="Leave" action={<Link href={`/parent/leave?child=${child.id}`} className="text-xs font-semibold text-brand-700">All requests →</Link>} />
            {leave ? (
              <div className="space-y-4 p-5">
                <div className="flex items-start justify-between gap-3">
                  <LeaveSummary leave={leave} />
                  <LeaveBadge leave={leave} />
                </div>
                <LeaveSteps leave={leave} />
              </div>
            ) : (
              <EmptyState icon={<CalendarCheck className="size-6" />} title="No current leave requests" description={`When ${first} asks for leave, you'll see it here and get a message.`} />
            )}
          </Card>

          <Card>
            <CardHeader title="In and out" description="When the hostel recorded leaving and returning" />
            {moves.length === 0 ? (
              <p className="px-5 py-6 text-sm text-muted">No trips recorded yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {moves.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 px-5 py-3">
                    <span className={cn("grid size-8 place-items-center rounded-lg", m.direction === "out" ? "bg-violet-50 text-violet-600" : "bg-brand-50 text-brand-600")}>
                      {m.direction === "out" ? <DoorOpen className="size-4" /> : <Home className="size-4" />}
                    </span>
                    <span className="flex-1 text-sm font-medium text-body">{m.direction === "out" ? "Left the hostel" : "Returned"}</span>
                    <span className="text-xs text-muted">{fmtDT(m.moved_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <Card className="h-fit overflow-hidden">
          <CardHeader title="Latest alerts" action={<Link href="/parent/alerts" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700">All <ChevronRight className="size-3" /></Link>} />
          <AlertsList userId={session.uid} limit={6} compact />
        </Card>
      </div>
    </>
  );
}
