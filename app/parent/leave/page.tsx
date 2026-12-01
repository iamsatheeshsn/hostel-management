import type { Metadata } from "next";
import {
  BellRing,
  CalendarCheck,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  DoorOpen,
  Hourglass,
  House,
  MapPin,
  MessageSquareText,
  Phone,
  Timer,
  X,
} from "lucide-react";
import { requireRole } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { LEAVE_SELECT, fmtDT, nowSql, type LeaveRow } from "@/lib/leave";
import { myChildren, pickChild } from "@/lib/parent";
import { cn, formatDate } from "@/lib/utils";
import { leaveState } from "@/components/leave-ui";
import { acknowledgeLeaveAction } from "@/app/leave-actions";
import { StudentPhoto } from "@/components/student-photo";
import { AppCard, LargeTitle, Pill, SectionLabel, type Tint } from "@/components/student/ui";
import { ChildSwitcher } from "../child-switcher";
import { paginate } from "@/lib/paging";
import { Pagination } from "@/components/ui/pagination";

export const metadata: Metadata = { title: "Leave" };

/** Leave status tone → student-app pill tint. */
const TINT: Record<string, Tint> = {
  amber: "amber",
  rose: "rose",
  slate: "slate",
  green: "violet",
  violet: "lime",
};

const ms = (d: string) => new Date(String(d).replace(" ", "T")).getTime();

/** "2 days 3 h", "5 hours" */
function span(hours: number) {
  hours = Math.max(0, Math.round(hours));
  const d = Math.floor(hours / 24);
  const h = hours % 24;
  if (!d) return `${h} hour${h === 1 ? "" : "s"}`;
  return `${d} day${d === 1 ? "" : "s"}${h ? ` ${h} h` : ""}`;
}

const duration = (from: string, to: string) => span((ms(to) - ms(from)) / 3_600_000);

/** "in 3 hours", "in 2 days" — or "now" when under an hour. */
function fromNow(at: string, now: string) {
  const h = (ms(at) - ms(now)) / 3_600_000;
  if (h < 1) return h > 0 ? `in ${Math.max(1, Math.round(h * 60))} min` : "now";
  return `in ${span(h)}`;
}

const isCurrent = (l: LeaveRow) => l.status === "pending" || (l.status === "approved" && !l.in_at);
const isOpen = (l: LeaveRow) => l.status === "pending" || l.status === "approved";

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
  const now = nowSql();
  const leaves = paged.rows;
  const current = leaves.filter(isCurrent);
  const earlier = leaves.filter((l) => !isCurrent(l));
  const daysAway = Math.round(Number(stats?.hours ?? 0) / 24);
  const toAck = Number(stats?.to_ack ?? 0);
  const waiting = Number(stats?.pending ?? 0);

  return (
    <div className="space-y-6">
      <ChildSwitcher children={kids} current={child.id} path="/parent/leave" />

      <LargeTitle kicker="Leave requests" title={`${first}'s leave`} sub={`What ${first} asked for and what the hostel decided.`} />

      {/* Summary */}
      <section className="relative isolate overflow-clip rounded-[26px] bg-gradient-to-br from-brand-500 via-brand-700 to-ink-900 p-4 text-white shadow-[0_18px_40px_-20px] shadow-brand-900/60">
        <div className="grain absolute inset-0 -z-10 opacity-60" aria-hidden />
        <div className="pointer-events-none absolute -right-12 -top-14 -z-10 size-44 rounded-full border border-white/10" aria-hidden />
        <div className="flex items-center gap-3">
          <StudentPhoto id={child.id} name={child.full_name} v={child.photo_v} size="md" square className="ring-2 ring-white/60" />
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold">{child.full_name}</p>
            <p className="truncate text-[12.5px] text-white/70">
              {[child.room_number ? `Room ${child.room_number}` : null, child.block_name].filter(Boolean).join(" · ") || child.reg_no}
            </p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {[
            { label: "Requests", value: Number(stats?.total ?? 0), icon: CalendarCheck, cls: "text-white" },
            { label: "Waiting", value: waiting, icon: Hourglass, cls: waiting ? "text-saffron-300" : "text-white" },
            { label: "Days away", value: daysAway, icon: DoorOpen, cls: "text-white" },
          ].map((s) => (
            <div key={s.label} className="rounded-2xl bg-black/15 px-2 py-3 text-center ring-1 ring-white/10">
              <s.icon className={cn("mx-auto size-4", s.cls)} />
              <p className={cn("num mt-1.5 font-display text-[26px] font-semibold leading-none", s.cls)}>{s.value}</p>
              <p className="mt-1 text-[11.5px] font-semibold text-white/65">{s.label}</p>
            </div>
          ))}
        </div>
      </section>

      {toAck > 0 && (
        <AppCard className="flex items-start gap-3 bg-gradient-to-r from-saffron-50 to-white p-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-saffron-100 text-saffron-700">
            <BellRing className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-ink-900">
              {toAck === 1 ? "A leave request is" : `${toAck} leave requests are`} waiting for you to confirm
            </p>
            <p className="mt-0.5 text-[13.5px] text-muted">Tap &ldquo;I&apos;m aware of this leave&rdquo; below so the hostel knows you have seen it.</p>
          </div>
        </AppCard>
      )}

      {leaves.length === 0 ? (
        <AppCard className="flex flex-col items-center px-6 py-10 text-center">
          <span className="grid size-16 place-items-center rounded-full bg-brand-50 text-brand-600 ring-1 ring-brand-100">
            <CalendarCheck className="size-7" />
          </span>
          <p className="mt-4 text-lg font-semibold text-body">No leave requests yet</p>
          <p className="mt-1 text-[14px] text-muted">When {first} asks to go home or out, the request appears here and you get a message.</p>
        </AppCard>
      ) : (
        <>
          {current.length > 0 && (
            <section className="space-y-3">
              <SectionLabel>{current.length === 1 ? "Now & upcoming" : `Now & upcoming · ${current.length}`}</SectionLabel>
              {current.map((l) => (
                <ActiveLeave key={l.id} l={l} now={now} first={first} />
              ))}
            </section>
          )}

          {earlier.length > 0 && (
            <section>
              <SectionLabel>Earlier requests</SectionLabel>
              <AppCard className="overflow-hidden">
                <ul className="divide-y divide-line/70">
                  {earlier.map((l) => (
                    <EarlierRow key={l.id} l={l} />
                  ))}
                </ul>
              </AppCard>
            </section>
          )}

          {paged.pages > 1 && (
            <AppCard className="overflow-hidden [&>nav]:border-t-0">
              <Pagination {...paged} path="/parent/leave" params={{ child: sp.child }} noun={["request", "requests"]} />
            </AppCard>
          )}
        </>
      )}
    </div>
  );
}

/** Big date block on the gradient card: day, month, weekday and time. */
function DateTile({ label, at, dim }: { label: string; at: string; dim?: boolean }) {
  return (
    <div className={cn("min-w-0 flex-1 rounded-[20px] px-3.5 py-3 ring-1", dim ? "bg-white/5 ring-white/10" : "bg-white/12 ring-white/15")}>
      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-white/55">{label}</p>
      <p className="mt-1 flex items-baseline gap-1.5">
        <span className="num font-display text-[30px] font-semibold leading-none">{formatDate(at, { day: "numeric" })}</span>
        <span className="text-sm font-semibold text-white/80">{formatDate(at, { month: "short" })}</span>
      </p>
      <p className="mt-1 truncate text-[12px] text-white/70">
        {formatDate(at, { weekday: "short" })} · {formatDate(at, { hour: "numeric", minute: "2-digit" }).split(", ").pop()}
      </p>
    </div>
  );
}

/** Requested → approved → left → back (or requested → not approved / cancelled), as a step line. */
function Stepper({ leave }: { leave: LeaveRow }) {
  const stopped = leave.status === "rejected" || leave.status === "cancelled";
  const steps = [
    { label: "Requested", at: leave.created_at as string | null, done: true, icon: Clock, bad: false },
    {
      label: stopped ? (leave.status === "cancelled" ? "Cancelled" : "Not approved") : "Approved",
      at: leave.status === "cancelled" ? null : leave.decided_at,
      done: leave.status !== "pending",
      icon: stopped ? X : Check,
      bad: stopped,
    },
    ...(stopped
      ? []
      : [
          { label: "Left", at: leave.out_at, done: !!leave.out_at, icon: DoorOpen, bad: false },
          { label: "Back", at: leave.in_at, done: !!leave.in_at, icon: House, bad: false },
        ]),
  ];
  const next = steps.findIndex((s) => !s.done);
  return (
    <ol className="flex">
      {steps.map((s, i) => {
        const Icon = s.icon;
        const current = i === next;
        return (
          <li key={s.label} className="relative flex flex-1 flex-col items-center text-center">
            {i > 0 && <span className={cn("absolute right-1/2 top-[17px] h-0.5 w-full", s.done ? (s.bad ? "bg-rose-300" : "bg-brand-500") : "bg-line")} aria-hidden />}
            <span
              className={cn(
                "relative z-[1] grid size-9 place-items-center rounded-full",
                s.done
                  ? s.bad
                    ? "bg-rose-500 text-white shadow-md shadow-rose-500/30"
                    : "bg-brand-600 text-white shadow-md shadow-brand-600/30"
                  : current
                    ? "bg-saffron-300 text-ink-950 ring-4 ring-saffron-100"
                    : "bg-white text-ink-300 ring-1 ring-line"
              )}
            >
              <Icon className="size-4" />
            </span>
            <p className={cn("mt-1.5 text-[12px] font-semibold", s.done || current ? "text-body" : "text-muted")}>{s.label}</p>
            <p className="text-[10.5px] leading-tight text-muted">{s.done && s.at ? formatDate(s.at, { day: "numeric", month: "short" }) : current ? "Next" : ""}</p>
          </li>
        );
      })}
    </ol>
  );
}

/** Reason, destination, phone, extension, office note and who decided — shared by both card styles. */
function Details({ l }: { l: LeaveRow }) {
  return (
    <>
      <div className="grid gap-1 text-[14.5px]">
        <p className="flex items-start gap-2.5 py-1 text-body">
          <MessageSquareText className="mt-0.5 size-4 shrink-0 text-muted" />
          <span className="min-w-0">{l.reason}</span>
        </p>
        {l.destination && (
          <p className="flex items-start gap-2.5 py-1 text-body">
            <MapPin className="mt-0.5 size-4 shrink-0 text-muted" />
            <span className="min-w-0">{l.destination}</span>
          </p>
        )}
        {l.contact_phone && (
          <a href={`tel:${l.contact_phone}`} className="-mx-2 flex min-h-11 items-center gap-2.5 rounded-xl px-2 font-semibold text-brand-700 transition active:bg-canvas">
            <Phone className="size-4 shrink-0" />
            <span className="num min-w-0">{l.contact_phone}</span>
          </a>
        )}
      </div>

      {l.ext_status && (
        <p
          className={cn(
            "flex items-start gap-2 rounded-2xl px-3.5 py-2.5 text-[13.5px] font-medium ring-1",
            l.ext_status === "pending"
              ? "bg-amber-50 text-amber-800 ring-amber-100"
              : l.ext_status === "approved"
                ? "bg-brand-50 text-brand-800 ring-brand-100"
                : "bg-rose-50 text-rose-700 ring-rose-100"
          )}
        >
          <CalendarClock className="mt-0.5 size-4 shrink-0" />
          <span>
            Asked to stay longer, until {l.ext_to_at ? fmtDT(l.ext_to_at) : "—"}:{" "}
            {l.ext_status === "pending" ? "waiting for the hostel" : l.ext_status === "approved" ? "approved" : "not approved"}
            {l.ext_reason ? ` (${l.ext_reason})` : ""}
          </span>
        </p>
      )}
      {l.decision_note && (
        <p className="rounded-2xl bg-canvas px-3.5 py-2.5 text-[13.5px] text-muted ring-1 ring-line/70">
          <b className="font-semibold text-body">Hostel office:</b> {l.decision_note}
        </p>
      )}

      <p className="text-[12.5px] text-muted">
        Asked {fmtDT(l.created_at)}
        {l.decided_by_name ? ` · decided by ${l.decided_by_name}` : ""}
      </p>
    </>
  );
}

/** "I'm aware of this leave" — or a note that the parent already confirmed. Only for open requests. */
function Acknowledge({ l }: { l: LeaveRow }) {
  if (!isOpen(l)) return null;
  if (l.parent_ack_at)
    return (
      <p className="flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-brand-50 px-4 text-[14px] font-semibold text-brand-700 ring-1 ring-brand-100">
        <CheckCircle2 className="size-4 shrink-0" /> You confirmed you know about this
      </p>
    );
  return (
    <form action={acknowledgeLeaveAction} className="space-y-1.5">
      <input type="hidden" name="id" value={l.id} />
      <button className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-ink-900 px-4 text-[15px] font-semibold text-white shadow-md shadow-ink-900/25 transition active:scale-[0.98]">
        <CheckCircle2 className="size-4" /> I&apos;m aware of this leave
      </button>
      <p className="text-center text-[12px] text-muted">Tap to let the hostel know you&apos;re aware.</p>
    </form>
  );
}

function ActiveLeave({ l, now, first }: { l: LeaveRow; now: string; first: string }) {
  const pending = l.status === "pending";
  const out = !!l.out_at;
  const backBy = l.ext_status === "approved" && l.ext_to_at ? l.ext_to_at : l.to_at;
  const late = out && ms(now) > ms(backBy);
  const headline = pending
    ? { icon: Hourglass, text: "Waiting for the hostel to approve", cls: "bg-saffron-300 text-ink-950" }
    : out
      ? late
        ? { icon: Timer, text: `${first} was due back ${fmtDT(backBy)}`, cls: "bg-rose-400 text-white" }
        : { icon: Timer, text: `Back by ${fmtDT(backBy)} · ${fromNow(backBy, now)}`, cls: "bg-white text-brand-700" }
      : ms(now) < ms(l.from_at)
        ? { icon: DoorOpen, text: `Approved · ${first} can leave ${fromNow(l.from_at, now)}`, cls: "bg-white text-brand-700" }
        : { icon: DoorOpen, text: `Approved · ${first} hasn't left yet`, cls: "bg-white text-brand-700" };
  const st = leaveState(l);

  return (
    <AppCard className="overflow-hidden">
      <div
        className={cn(
          "relative overflow-clip p-5 text-white",
          pending ? "bg-gradient-to-br from-amber-500 via-orange-500 to-rose-600" : "bg-gradient-to-br from-brand-500 via-brand-700 to-ink-900"
        )}
      >
        <div className="grain absolute inset-0 opacity-60" aria-hidden />
        <div className="relative flex items-center justify-between gap-3">
          <span className="truncate rounded-full bg-black/15 px-3 py-1 text-[12px] font-semibold ring-1 ring-white/15">{l.leave_type_label}</span>
          <span className="shrink-0 text-[12px] font-semibold text-white/80">
            {st.label} · {duration(l.from_at, l.to_at)}
          </span>
        </div>
        <div className="relative mt-4 flex items-stretch gap-2">
          <DateTile label="Leaving" at={l.from_at} dim={out} />
          <span className="grid w-5 shrink-0 place-items-center text-white/40" aria-hidden>
            →
          </span>
          <DateTile label="Back by" at={l.to_at} />
        </div>
        <p className={cn("relative mt-4 inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-bold shadow-sm", headline.cls)}>
          <headline.icon className="size-3.5 shrink-0" />
          <span className="truncate">{headline.text}</span>
        </p>
      </div>

      <div className="space-y-4 p-5">
        <Stepper leave={l} />
        <Details l={l} />
        <Acknowledge l={l} />
      </div>
    </AppCard>
  );
}

/** One earlier request: date tile, reason and status; tap to open the full story. */
function EarlierRow({ l }: { l: LeaveRow }) {
  const st = leaveState(l);
  const bad = st.tone === "rose" || st.tone === "slate";
  const needsAck = isOpen(l) && !l.parent_ack_at;
  return (
    <li>
      <details className="group" open={needsAck || undefined}>
        <summary className="flex min-h-[64px] cursor-pointer list-none items-center gap-3 px-4 py-3.5 transition active:bg-canvas [&::-webkit-details-marker]:hidden">
          <span
            className={cn("grid w-12 shrink-0 place-items-center rounded-2xl py-1.5 leading-none", bad ? "bg-stone-100 text-stone-500" : "bg-brand-50 text-brand-700")}
          >
            <span className="text-[9.5px] font-bold uppercase">{formatDate(l.from_at, { month: "short" })}</span>
            <span className="num mt-0.5 font-display text-lg font-semibold">{formatDate(l.from_at, { day: "numeric" })}</span>
          </span>
          <div className="min-w-0 flex-1">
            <p className={cn("truncate text-[15px] font-semibold", bad ? "text-muted" : "text-body")}>{l.reason}</p>
            <p className="truncate text-[12.5px] text-muted">
              {l.leave_type_label} · {duration(l.from_at, l.to_at)}
              {l.destination ? ` · ${l.destination}` : ""}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            <Pill tint={TINT[st.tone] ?? "slate"}>{st.label}</Pill>
            <ChevronDown className="size-4 text-ink-300 transition group-open:rotate-180" />
          </div>
        </summary>
        <div className="space-y-4 px-4 pb-4 pt-1">
          <div className="grid grid-cols-2 gap-2 text-[13px]">
            <div className="rounded-2xl bg-canvas px-3 py-2.5 ring-1 ring-line/70">
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">From</p>
              <p className="mt-0.5 font-semibold text-body">{fmtDT(l.from_at)}</p>
            </div>
            <div className="rounded-2xl bg-canvas px-3 py-2.5 ring-1 ring-line/70">
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">Back by</p>
              <p className="mt-0.5 font-semibold text-body">{fmtDT(l.to_at)}</p>
            </div>
          </div>
          <Stepper leave={l} />
          <Details l={l} />
          <Acknowledge l={l} />
        </div>
      </details>
    </li>
  );
}
