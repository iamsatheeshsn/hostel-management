import type { Metadata } from "next";
import {
  BellRing,
  CalendarCheck,
  CalendarClock,
  CalendarRange,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  DoorOpen,
  Hourglass,
  House,
  MapPin,
  MessageCircle,
  MessageSquareText,
  Phone,
  ShieldCheck,
  Smartphone,
  Timer,
  X,
} from "lucide-react";
import { requireRole } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { LEAVE_SELECT, fmtDT, nowSql, type LeaveRow } from "@/lib/leave";
import { myChildren, pickChild, type Child } from "@/lib/parent";
import { cn, formatDate } from "@/lib/utils";
import { leaveState } from "@/components/leave-ui";
import { acknowledgeLeaveAction } from "@/app/leave-actions";
import { StudentPhoto, UserPhoto } from "@/components/student-photo";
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

/** When the student had to be back: the approved extension, otherwise the planned return. */
const dueBack = (l: LeaveRow) => (l.ext_status === "approved" && l.ext_to_at ? l.ext_to_at : l.to_at);

/** "On time" or "Late by 3 hours" for a finished leave; null while it isn't finished. */
function returnTiming(l: LeaveRow) {
  if (!l.in_at) return null;
  const late = (ms(l.in_at) - ms(dueBack(l))) / 3_600_000;
  return late > 0.25 ? { late: true, text: `Late by ${span(late)}` } : { late: false, text: "On time" };
}

const time = (d: string) => formatDate(d, { hour: "numeric", minute: "2-digit" }).split(", ").pop();
const shortDay = (d: string) => formatDate(d, { weekday: "short", day: "numeric", month: "short" });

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
    queryOne<{ total: number; pending: number; approved: number; hours: number | null; to_ack: number; returned: number | null; on_time: number | null }>(
      `SELECT COUNT(*) AS total, SUM(l.status = 'pending') AS pending, SUM(l.status IN ('approved','completed')) AS approved,
              SUM(CASE WHEN l.status IN ('approved','completed') THEN TIMESTAMPDIFF(HOUR, l.from_at, l.to_at) ELSE 0 END) AS hours,
              SUM(l.status IN ('pending','approved') AND l.parent_ack_at IS NULL) AS to_ack,
              SUM(CASE WHEN li.in_at IS NOT NULL THEN 1 ELSE 0 END) AS returned,
              SUM(CASE WHEN li.in_at IS NOT NULL
                        AND TIMESTAMPDIFF(MINUTE, CASE WHEN l.ext_status = 'approved' AND l.ext_to_at IS NOT NULL THEN l.ext_to_at ELSE l.to_at END, li.in_at) <= 15
                       THEN 1 ELSE 0 END) AS on_time
         FROM leave_requests l
         LEFT JOIN (SELECT leave_id, MAX(moved_at) AS in_at FROM movements WHERE direction = 'in' GROUP BY leave_id) li ON li.leave_id = l.id
        WHERE l.student_id = ?`,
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
  const returned = Number(stats?.returned ?? 0);
  const onTime = Number(stats?.on_time ?? 0);

  // Earlier requests, grouped by the month they started in
  const months: { label: string; items: LeaveRow[] }[] = [];
  for (const l of earlier) {
    const label = formatDate(l.from_at, { month: "long", year: "numeric" });
    const g = months.at(-1);
    if (g && g.label === label) g.items.push(l);
    else months.push({ label, items: [l] });
  }

  return (
    <div className="space-y-6">
      <ChildSwitcher children={kids} current={child.id} path="/parent/leave" />

      <LargeTitle kicker="Leave requests" title={`${first}'s leave`} sub={`What ${first} asked for and what the hostel decided.`} />

      <StatusHero
        child={child}
        first={first}
        now={now}
        current={current}
        stats={[
          { label: "Requests", value: String(Number(stats?.total ?? 0)), hot: false },
          { label: "Waiting", value: String(waiting), hot: waiting > 0 },
          { label: "Days away", value: String(daysAway), hot: false },
          { label: "On time", value: returned ? `${onTime}/${returned}` : "—", hot: false },
        ]}
      />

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

          {months.map((m) => (
            <section key={m.label}>
              <SectionLabel>{m.label}</SectionLabel>
              <ol className="relative space-y-3 pl-6">
                <span className="absolute bottom-6 left-[7px] top-6 w-0.5 rounded-full bg-gradient-to-b from-brand-200 to-line/40" aria-hidden />
                {m.items.map((l) => (
                  <TimelineItem key={l.id} l={l} />
                ))}
              </ol>
            </section>
          ))}

          {paged.pages > 1 && (
            <AppCard className="overflow-hidden [&>nav]:border-t-0">
              <Pagination {...paged} path="/parent/leave" params={{ child: sp.child }} noun={["request", "requests"]} />
            </AppCard>
          )}
        </>
      )}

      <HowItWorks child={child} first={first} />
    </div>
  );
}

/** Top card: is the child in the hostel or away right now, plus the leave numbers. */
function StatusHero({
  child,
  first,
  now,
  current,
  stats,
}: {
  child: Child;
  first: string;
  now: string;
  current: LeaveRow[];
  stats: { label: string; value: string; hot: boolean }[];
}) {
  const outNow = current.find((l) => l.out_at && !l.in_at);
  const pending = current.find((l) => l.status === "pending");
  // An approved leave that ended without the student going out is no longer "upcoming"
  const upcoming = current.find((l) => l.status === "approved" && !l.out_at && ms(now) < ms(dueBack(l)));
  const leftAt = child.out_since ?? outNow?.out_at ?? null;
  const late = outNow ? ms(now) > ms(dueBack(outNow)) : false;
  const status = leftAt
    ? {
        icon: DoorOpen,
        title: late ? `${first} is late back` : "Away from the hostel",
        sub: [`Left ${fmtDT(leftAt)}`, outNow ? (late ? `was due ${fmtDT(dueBack(outNow))}` : `back by ${fmtDT(dueBack(outNow))}`) : null].filter(Boolean).join(" · "),
        dot: late ? "bg-rose-400" : "bg-saffron-300",
      }
    : pending
      ? { icon: Hourglass, title: "A request is waiting", sub: `${pending.leave_type_label} from ${fmtDT(pending.from_at)} · the hostel hasn't decided yet`, dot: "bg-saffron-300" }
      : upcoming
        ? { icon: CalendarCheck, title: "Leave approved", sub: `${first} can leave ${fromNow(upcoming.from_at, now)} · ${fmtDT(upcoming.from_at)}`, dot: "bg-emerald-300" }
        : { icon: House, title: "In the hostel", sub: "No leave planned right now", dot: "bg-emerald-300" };

  return (
    <section className="relative isolate overflow-clip rounded-[28px] bg-gradient-to-br from-brand-500 via-brand-700 to-ink-900 p-5 text-white shadow-[0_20px_44px_-20px] shadow-brand-900/60">
      <div className="grain absolute inset-0 -z-10 opacity-60" aria-hidden />
      <div className="pointer-events-none absolute -right-14 -top-16 -z-10 size-48 rounded-full border border-white/10" aria-hidden />
      <div className="pointer-events-none absolute -bottom-20 -left-10 -z-10 size-48 rounded-full bg-saffron-400/15 blur-2xl" aria-hidden />

      <div className="flex items-center gap-3">
        <StudentPhoto id={child.id} name={child.full_name} v={child.photo_v} size="md" square className="ring-2 ring-white/60" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold">{child.full_name}</p>
          <p className="truncate text-[12.5px] text-white/70">
            {[child.room_number ? `Room ${child.room_number}` : null, child.block_name].filter(Boolean).join(" · ") || child.reg_no}
          </p>
        </div>
      </div>

      <div className="mt-4 flex items-start gap-3 rounded-[20px] bg-white/10 p-3.5 ring-1 ring-white/15 backdrop-blur-sm">
        <span className="relative grid size-11 shrink-0 place-items-center rounded-2xl bg-white text-brand-700 shadow-sm">
          <status.icon className="size-5" />
          <span className={cn("absolute -right-0.5 -top-0.5 size-3 rounded-full ring-2 ring-brand-700", status.dot)} aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="font-display text-[1.2rem] font-semibold leading-tight">{status.title}</p>
          <p className="mt-0.5 text-[12.5px] leading-snug text-white/75">{status.sub}</p>
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-4 divide-x divide-white/10 rounded-[18px] bg-black/15 py-2.5 ring-1 ring-white/10">
        {stats.map((s) => (
          <div key={s.label} className="flex min-w-0 flex-col-reverse px-1 text-center">
            <dt className="mt-1 truncate text-[10.5px] font-semibold uppercase tracking-[0.06em] text-white/60">{s.label}</dt>
            <dd className={cn("num font-display text-[22px] font-semibold leading-none", s.hot ? "text-saffron-300" : "text-white")}>{s.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** One past request on the timeline: what, when, when they actually left and came back, and the outcome. */
function TimelineItem({ l }: { l: LeaveRow }) {
  const st = leaveState(l);
  const timing = returnTiming(l);
  const stopped = l.status === "rejected" || l.status === "cancelled";
  const needsAck = isOpen(l) && !l.parent_ack_at;
  const dot = stopped ? (l.status === "rejected" ? "bg-rose-400" : "bg-stone-300") : timing?.late ? "bg-amber-400" : "bg-brand-500";
  return (
    <li className="relative">
      <span className={cn("absolute -left-6 top-6 size-4 rounded-full ring-4 ring-canvas", dot)} aria-hidden />
      <AppCard className="overflow-hidden">
        <details className="group" open={needsAck || undefined}>
          <summary className="block cursor-pointer list-none p-4 transition active:bg-canvas [&::-webkit-details-marker]:hidden">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[11.5px] font-bold uppercase tracking-[0.08em] text-muted">{l.leave_type_label}</span>
              <Pill tint={TINT[st.tone] ?? "slate"} dot>
                {st.label}
              </Pill>
            </div>
            <p className={cn("mt-1.5 line-clamp-2 text-[15.5px] font-semibold leading-snug", stopped ? "text-muted" : "text-body")}>{l.reason}</p>
            <p className="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-muted">
              <CalendarRange className="size-3.5 shrink-0" />
              <span className="truncate">
                {shortDay(l.from_at)} → {shortDay(l.to_at)} · {duration(l.from_at, l.to_at)}
              </span>
            </p>
            {l.destination && (
              <p className="mt-1 flex items-center gap-1.5 text-[12.5px] text-muted">
                <MapPin className="size-3.5 shrink-0" />
                <span className="truncate">{l.destination}</span>
              </p>
            )}

            {(l.out_at || l.in_at) && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                {[
                  { label: "Left", at: l.out_at, icon: DoorOpen },
                  { label: "Back", at: l.in_at, icon: House },
                ].map((m) => (
                  <div key={m.label} className="flex min-w-0 items-center gap-2 rounded-2xl bg-canvas px-3 py-2 ring-1 ring-line/70">
                    <m.icon className="size-4 shrink-0 text-brand-600" />
                    <div className="min-w-0 leading-tight">
                      <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted">{m.label}</p>
                      <p className="truncate text-[12.5px] font-semibold text-body">{m.at ? shortDay(m.at) : "Not yet"}</p>
                      {m.at && <p className="text-[11.5px] text-muted">{time(m.at)}</p>}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-3 flex items-center justify-between gap-2">
              {timing ? (
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-bold",
                    timing.late ? "bg-amber-100 text-amber-800" : "bg-emerald-50 text-emerald-700"
                  )}
                >
                  {timing.late ? <Timer className="size-3.5" /> : <CheckCircle2 className="size-3.5" />} {timing.text}
                </span>
              ) : stopped && l.decision_note ? (
                <span className="min-w-0 truncate text-[12px] text-muted">&ldquo;{l.decision_note}&rdquo;</span>
              ) : (
                <span />
              )}
              <span className="inline-flex shrink-0 items-center gap-1 text-[12px] font-semibold text-brand-600">
                <span className="group-open:hidden">Details</span>
                <span className="hidden group-open:inline">Hide</span>
                <ChevronDown className="size-4 transition group-open:rotate-180" />
              </span>
            </div>
          </summary>
          <div className="space-y-4 border-t border-line/70 px-4 pb-4 pt-4">
            <Stepper leave={l} />
            <Details l={l} brief />
            <Acknowledge l={l} />
          </div>
        </details>
      </AppCard>
    </li>
  );
}

/** How the leave process works for the family, and who to call about it. */
function HowItWorks({ child, first }: { child: Child; first: string }) {
  const steps = [
    { icon: Smartphone, title: `${first} asks in the student app`, text: "With the dates, the reason and where they're going." },
    { icon: BellRing, title: "You get a message", text: "On WhatsApp and email, and it shows on this screen." },
    { icon: ShieldCheck, title: "The warden decides", text: "Approves or declines; you're told either way." },
    { icon: DoorOpen, title: "Out and back are recorded", text: `The gate records when ${first} leaves and returns, and you get a message each time.` },
  ];
  return (
    <section>
      <SectionLabel>How leave works</SectionLabel>
      <AppCard className="overflow-hidden">
        <ol className="p-4">
          {steps.map((s, i) => (
            <li key={s.title} className="relative flex gap-3 pb-4 last:pb-0">
              {i < steps.length - 1 && <span className="absolute bottom-0 left-[19px] top-11 w-0.5 rounded-full bg-brand-100" aria-hidden />}
              <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-50 to-brand-100 text-brand-700 ring-1 ring-brand-100">
                <s.icon className="size-[18px]" />
              </span>
              <div className="min-w-0 pt-0.5">
                <p className="text-[14.5px] font-semibold text-body">{s.title}</p>
                <p className="mt-0.5 text-[12.5px] leading-snug text-muted">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
        {child.warden_name && (
          <div className="flex items-center gap-3 border-t border-line/70 bg-canvas/60 px-4 py-3">
            {child.warden_id ? <UserPhoto id={child.warden_id} name={child.warden_name} v={child.warden_photo_v} size="md" /> : null}
            <div className="min-w-0 flex-1">
              <p className="text-[11.5px] text-muted">Questions about a leave?</p>
              <p className="truncate text-[14.5px] font-semibold text-body">{child.warden_name} · Warden</p>
            </div>
            {child.warden_mobile && (
              <div className="flex shrink-0 gap-2">
                <a
                  href={`https://wa.me/91${child.warden_mobile}`}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`WhatsApp ${child.warden_name}`}
                  className="grid size-10 place-items-center rounded-full bg-[#e7f8ee] text-[#128c4a] ring-1 ring-[#bfe9cf] transition active:scale-90"
                >
                  <MessageCircle className="size-[18px]" />
                </a>
                <a href={`tel:${child.warden_mobile}`} aria-label={`Call ${child.warden_name}`} className="grid size-10 place-items-center rounded-full bg-brand-600 text-white shadow-md shadow-brand-600/30 transition active:scale-90">
                  <Phone className="size-[18px]" />
                </a>
              </div>
            )}
          </div>
        )}
      </AppCard>
    </section>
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
function Details({ l, brief }: { l: LeaveRow; brief?: boolean }) {
  return (
    <>
      <div className="grid gap-1 text-[14.5px]">
        {!brief && (
          <p className="flex items-start gap-2.5 py-1 text-body">
            <MessageSquareText className="mt-0.5 size-4 shrink-0 text-muted" />
            <span className="min-w-0">{l.reason}</span>
          </p>
        )}
        {!brief && l.destination && (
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
