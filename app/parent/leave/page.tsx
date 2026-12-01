import type { Metadata } from "next";
import { BellRing, CalendarCheck, CalendarClock, CheckCircle2, Clock, DoorOpen, Hourglass, MapPin, MessageSquareText, Phone } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { LEAVE_SELECT, fmtDT, type LeaveRow } from "@/lib/leave";
import { myChildren, pickChild } from "@/lib/parent";
import { cn, formatDate } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { LeaveBadge, LeaveSteps, leaveState } from "@/components/leave-ui";
import { acknowledgeLeaveAction } from "@/app/leave-actions";
import { StudentPhoto } from "@/components/student-photo";
import { ChildSwitcher } from "../child-switcher";
import { paginate } from "@/lib/paging";
import { Pagination } from "@/components/ui/pagination";

export const metadata: Metadata = { title: "Leave requests" };

/** "2 days 3 hours", "5 hours" */
function duration(from: string, to: string) {
  const hours = Math.max(0, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 3_600_000));
  const d = Math.floor(hours / 24);
  const h = hours % 24;
  if (!d) return `${h} hour${h === 1 ? "" : "s"}`;
  return `${d} day${d === 1 ? "" : "s"}${h ? ` ${h} h` : ""}`;
}

const isCurrent = (l: LeaveRow) => l.status === "pending" || (l.status === "approved" && !l.in_at);

export default async function ParentLeave({ searchParams }: { searchParams: Promise<{ child?: string; page?: string }> }) {
  const session = await requireRole("parent");
  const kids = await myChildren(session.uid);
  const sp = await searchParams;
  const child = pickChild(kids, sp.child);
  if (!child) return null;
  const first = child.full_name.split(" ")[0];

  const [paged, stats] = await Promise.all([
    paginate<LeaveRow>(`${LEAVE_SELECT} WHERE l.student_id = ? ORDER BY l.from_at DESC, l.id DESC`, [child.id], sp.page, 6),
    queryOne<{ total: number; pending: number; approved: number; hours: number | null; to_ack: number }>(
      `SELECT COUNT(*) AS total, SUM(status = 'pending') AS pending, SUM(status IN ('approved','completed')) AS approved,
              SUM(CASE WHEN status IN ('approved','completed') THEN TIMESTAMPDIFF(HOUR, from_at, to_at) ELSE 0 END) AS hours,
              SUM(status IN ('pending','approved') AND parent_ack_at IS NULL) AS to_ack
         FROM leave_requests WHERE student_id = ?`,
      [child.id]
    ),
  ]);
  const leaves = paged.rows;
  const current = leaves.filter(isCurrent);
  const earlier = leaves.filter((l) => !isCurrent(l));
  const daysAway = Math.round(Number(stats?.hours ?? 0) / 24);
  const toAck = Number(stats?.to_ack ?? 0);

  return (
    <div className="space-y-6">
      <ChildSwitcher children={kids} current={child.id} path="/parent/leave" />

      {/* Header */}
      <section className="hero-mesh relative isolate animate-fade-up overflow-clip rounded-[28px] px-6 py-6 text-white shadow-[0_24px_50px_-24px] shadow-brand-900/50 sm:px-8 sm:py-7">
        <div className="mesh-grid pointer-events-none absolute inset-0 -z-10" aria-hidden />
        <div className="pointer-events-none absolute -right-16 -top-20 -z-10 size-72 rounded-full border border-white/[0.07]" aria-hidden />
        <div className="flex flex-col gap-6 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex min-w-0 flex-1 items-center gap-5">
            <StudentPhoto id={child.id} name={child.full_name} v={child.photo_v} size="xl" square className="shrink-0 shadow-xl ring-4 ring-white/70" />
            <div className="min-w-0 flex-1">
              <p className="text-sm text-white/70">Leave requests</p>
              <h1 className="font-display text-3xl font-medium tracking-tight sm:text-[38px]">{first}&apos;s leave</h1>
              <p className="mt-1 max-w-lg text-sm text-white/70">Every request {first} has made, what the hostel decided, and when {first} left and came back.</p>
            </div>
          </div>
          <div className="grid shrink-0 grid-cols-3 gap-2 xl:w-96">
            {[
              { label: "Requests", value: Number(stats?.total ?? 0), icon: CalendarCheck, cls: "text-white" },
              { label: "Waiting", value: Number(stats?.pending ?? 0), icon: Hourglass, cls: Number(stats?.pending ?? 0) ? "text-saffron-300" : "text-white" },
              { label: "Days away", value: daysAway, icon: DoorOpen, cls: "text-white" },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl bg-black/15 px-3 py-3 text-center ring-1 ring-white/10">
                <s.icon className={cn("mx-auto size-4", s.cls)} />
                <p className={cn("num mt-1 text-2xl font-semibold leading-none", s.cls)}>{s.value}</p>
                <p className="mt-1 text-[10.5px] font-semibold text-white/60">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {toAck > 0 && (
        <div className="flex items-start gap-3 rounded-2xl border border-saffron-200 bg-gradient-to-r from-saffron-50 to-white p-4 shadow-sm">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-saffron-100 text-saffron-700">
            <BellRing className="size-5" />
          </span>
          <div className="text-sm">
            <p className="font-semibold text-ink-900">
              {toAck === 1 ? "A leave request is" : `${toAck} leave requests are`} waiting for you to confirm
            </p>
            <p className="text-muted">Tap &ldquo;I&apos;m aware of this leave&rdquo; below so the hostel knows you have seen it.</p>
          </div>
        </div>
      )}

      {leaves.length === 0 ? (
        <Card className="flex flex-col items-center px-6 py-12 text-center">
          <span className="grid size-16 place-items-center rounded-full bg-brand-50 text-brand-600 ring-1 ring-brand-100">
            <CalendarCheck className="size-7" />
          </span>
          <p className="mt-4 text-lg font-semibold text-body">No leave requests yet</p>
          <p className="mt-1 max-w-sm text-sm text-muted">When {first} asks to go home or out, the request appears here and you get a message.</p>
        </Card>
      ) : (
        <div className="space-y-8">
          {[
            { title: "Current & upcoming", list: current },
            { title: "Earlier", list: earlier },
          ]
            .filter((g) => g.list.length)
            .map((g) => (
              <section key={g.title} className="space-y-3">
                <h2 className="flex items-center gap-2 px-1 text-[11px] font-bold uppercase tracking-[0.16em] text-muted">
                  {g.title}
                  <span className="h-px flex-1 bg-gradient-to-r from-line to-transparent" />
                </h2>
                {g.list.map((l) => (
                  <LeaveCard key={l.id} l={l} />
                ))}
              </section>
            ))}
          {paged.pages > 1 && (
            <Card className="overflow-hidden [&>nav]:border-t-0">
              <Pagination {...paged} path="/parent/leave" params={{ child: sp.child }} noun={["request", "requests"]} />
            </Card>
          )}
        </div>
      )}
    </div>
  );
}

function LeaveCard({ l }: { l: LeaveRow }) {
  const st = leaveState(l);
  const open = l.status === "pending" || l.status === "approved";
  const accent = st.tone === "amber" ? "from-amber-300 to-orange-500" : st.tone === "rose" ? "from-rose-400 to-pink-600" : st.tone === "violet" ? "from-violet-400 to-fuchsia-600" : st.tone === "slate" ? "from-stone-300 to-stone-500" : "from-brand-400 to-brand-700";
  return (
    <Card className="overflow-hidden">
      <div className={cn("h-1 bg-gradient-to-r", accent)} />
      <div className="flex flex-col gap-5 p-5 sm:flex-row">
        {/* Dates */}
        <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex sm:w-44 sm:flex-col">
          <DateTile at={l.from_at} label="From" />
          <DateTile at={l.to_at} label="Back by" muted />
        </div>

        <div className="min-w-0 flex-1 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold text-body">
                {l.leave_type_label}
                <span className="inline-flex items-center gap-1 rounded-full bg-canvas px-2 py-0.5 text-[11px] font-semibold text-muted ring-1 ring-line">
                  <Clock className="size-3" /> {duration(l.from_at, l.to_at)}
                </span>
              </p>
              <p className="mt-1 text-sm text-muted">{l.reason}</p>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                {l.destination && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="size-3.5" /> {l.destination}
                  </span>
                )}
                {l.contact_phone && (
                  <a href={`tel:${l.contact_phone}`} className="inline-flex items-center gap-1.5 hover:text-brand-700">
                    <Phone className="size-3.5" /> {l.contact_phone}
                  </a>
                )}
              </div>
            </div>
            <LeaveBadge leave={l} />
          </div>

          <div className="rounded-2xl bg-canvas/60 px-2 py-3 ring-1 ring-line">
            <LeaveSteps leave={l} />
          </div>

          {l.ext_status && (
            <p className={cn("flex items-start gap-2 rounded-xl px-3 py-2 text-xs font-medium ring-1", l.ext_status === "pending" ? "bg-saffron-50 text-saffron-800 ring-saffron-200" : l.ext_status === "approved" ? "bg-brand-50 text-brand-800 ring-brand-200" : "bg-rose-50 text-rose-700 ring-rose-200")}>
              <CalendarClock className="mt-0.5 size-3.5 shrink-0" />
              Asked to stay longer, until {l.ext_to_at ? fmtDT(l.ext_to_at) : "—"}: {l.ext_status === "pending" ? "waiting for the hostel" : l.ext_status === "approved" ? "approved" : "not approved"}
              {l.ext_reason ? ` (${l.ext_reason})` : ""}
            </p>
          )}
          {l.decision_note && (
            <p className="flex items-start gap-2 rounded-xl bg-canvas px-3 py-2 text-xs text-body ring-1 ring-line">
              <MessageSquareText className="mt-0.5 size-3.5 shrink-0 text-muted" /> <span><b>Hostel office:</b> {l.decision_note}</span>
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3 text-xs text-muted">
            <span>
              Asked {fmtDT(l.created_at)}
              {l.decided_by_name ? ` · decided by ${l.decided_by_name}` : ""}
            </span>
            {open &&
              (l.parent_ack_at ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-brand-700">
                  <CheckCircle2 className="size-4" /> You confirmed you know about this
                </span>
              ) : (
                <form action={acknowledgeLeaveAction}>
                  <input type="hidden" name="id" value={l.id} />
                  <Button size="sm">
                    <CheckCircle2 className="size-3.5" /> I&apos;m aware of this leave
                  </Button>
                </form>
              ))}
          </div>
        </div>
      </div>
    </Card>
  );
}

function DateTile({ at, label, muted }: { at: string; label: string; muted?: boolean }) {
  return (
    <div className={cn("flex min-w-0 flex-1 items-center gap-2.5 rounded-2xl px-2.5 py-2.5 ring-1 sm:gap-3 sm:px-3", muted ? "bg-white ring-line" : "bg-brand-50/60 ring-brand-100")}>
      <div className={cn("grid size-11 shrink-0 place-items-center rounded-xl text-center leading-none", muted ? "bg-canvas text-body" : "bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-md")}>
        <div>
          <p className="text-[9px] font-bold uppercase tracking-wider opacity-80">{formatDate(at, { month: "short" })}</p>
          <p className="num text-lg font-semibold">{formatDate(at, { day: "numeric" })}</p>
        </div>
      </div>
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">{label}</p>
        <p className="truncate text-xs font-semibold text-body">
          <span className="hidden sm:inline">{formatDate(at, { weekday: "short" })}, </span>
          {fmtDT(at).split(", ").pop()}
        </p>
      </div>
    </div>
  );
}
