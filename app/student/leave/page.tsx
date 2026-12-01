import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CalendarCheck, CalendarPlus, Check, Clock, DoorOpen, Hourglass, House, MapPin, MessageSquareText, Phone, Timer, X } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { fmtDT, LEAVE_SELECT, nowSql, type LeaveRow } from "@/lib/leave";
import { masterOptions } from "@/lib/masters";
import { paginateArray } from "@/lib/paging";
import { cn, formatDate } from "@/lib/utils";
import { leaveState } from "@/components/leave-ui";
import { ConfirmButton } from "@/components/ui/confirm";
import { Pagination } from "@/components/ui/pagination";
import { AppCard, LargeTitle, Pill, SectionLabel, type Tint } from "@/components/student/ui";
import { cancelLeaveAction } from "@/app/leave-actions";
import { ExtendButton, LeaveRequestForm } from "./leave-forms";

export const metadata: Metadata = { title: "Leave" };

const TINT: Record<string, Tint> = {
  amber: "amber",
  rose: "rose",
  slate: "slate",
  green: "violet",
  violet: "lime",
};

const ms = (d: string) => new Date(d.replace(" ", "T")).getTime();

/** "2 days 3 h", "5 hours" */
function span(hours: number) {
  hours = Math.max(0, Math.round(hours));
  const d = Math.floor(hours / 24);
  const h = hours % 24;
  if (!d) return `${h} hour${h === 1 ? "" : "s"}`;
  return `${d} day${d === 1 ? "" : "s"}${h ? ` ${h} h` : ""}`;
}

/** "in 3 hours", "in 2 days" — or "now" when under an hour. */
function fromNow(at: string, now: string) {
  const h = (ms(at) - ms(now)) / 3_600_000;
  if (h < 1) return h > 0 ? `in ${Math.max(1, Math.round(h * 60))} min` : "now";
  return `in ${span(h)}`;
}

/** Big date block: weekday, day, month, time. */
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

/** Requested → approved → left → back, as a step line across the card. */
function Stepper({ leave }: { leave: LeaveRow }) {
  const steps = [
    { label: "Requested", at: leave.created_at, done: true, icon: Clock },
    {
      label: "Approved",
      at: leave.decided_at,
      done: leave.status !== "pending",
      icon: Check,
    },
    { label: "Left", at: leave.out_at, done: !!leave.out_at, icon: DoorOpen },
    { label: "Back", at: leave.in_at, done: !!leave.in_at, icon: House },
  ];
  const next = steps.findIndex((s) => !s.done);
  return (
    <ol className="grid grid-cols-4">
      {steps.map((s, i) => {
        const Icon = s.icon;
        const current = i === next;
        return (
          <li key={s.label} className="relative flex flex-col items-center text-center">
            {i > 0 && <span className={cn("absolute right-1/2 top-[17px] h-0.5 w-full", s.done ? "bg-brand-500" : "bg-line")} aria-hidden />}
            <span
              className={cn(
                "relative z-[1] grid size-9 place-items-center rounded-full",
                s.done
                  ? "bg-brand-600 text-white shadow-md shadow-brand-600/30"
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

function ActiveLeave({ l, now }: { l: LeaveRow; now: string }) {
  const pending = l.status === "pending";
  const out = !!l.out_at;
  const backBy = l.ext_status === "approved" && l.ext_to_at ? l.ext_to_at : l.to_at;
  const late = out && ms(now) > ms(backBy);
  const headline = pending
    ? {
        icon: Hourglass,
        text: "Waiting for the office to approve",
        cls: "bg-saffron-300 text-ink-950",
      }
    : out
      ? late
        ? {
            icon: Timer,
            text: `You were due back ${fmtDT(backBy)}`,
            cls: "bg-rose-400 text-white",
          }
        : {
            icon: Timer,
            text: `Back by ${fmtDT(backBy)} · ${fromNow(backBy, now)}`,
            cls: "bg-white text-brand-700",
          }
      : ms(now) < ms(l.from_at)
        ? {
            icon: DoorOpen,
            text: `You can leave ${fromNow(l.from_at, now)}`,
            cls: "bg-white text-brand-700",
          }
        : {
            icon: DoorOpen,
            text: "Approved · sign out at the gate",
            cls: "bg-white text-brand-700",
          };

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
          <span className="shrink-0 text-[12px] font-semibold text-white/75">{span((ms(l.to_at) - ms(l.from_at)) / 3_600_000)}</span>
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

        <div className="grid gap-2 text-[13px]">
          <p className="flex items-start gap-2.5 text-body">
            <MessageSquareText className="mt-0.5 size-4 shrink-0 text-muted" />
            <span className="min-w-0">{l.reason}</span>
          </p>
          {l.destination && (
            <p className="flex items-start gap-2.5 text-body">
              <MapPin className="mt-0.5 size-4 shrink-0 text-muted" />
              <span className="min-w-0">{l.destination}</span>
            </p>
          )}
          {l.contact_phone && (
            <p className="flex items-start gap-2.5 text-body">
              <Phone className="mt-0.5 size-4 shrink-0 text-muted" />
              <span className="num min-w-0">{l.contact_phone}</span>
            </p>
          )}
        </div>

        {l.ext_status && (
          <p
            className={cn(
              "flex items-start gap-2 rounded-2xl px-3.5 py-2.5 text-[13px] font-medium ring-1",
              l.ext_status === "pending"
                ? "bg-amber-50 text-amber-800 ring-amber-100"
                : l.ext_status === "approved"
                  ? "bg-brand-50 text-brand-800 ring-brand-100"
                  : "bg-rose-50 text-rose-700 ring-rose-100"
            )}
          >
            <Clock className="mt-0.5 size-4 shrink-0" />
            <span>
              More time until {l.ext_to_at ? fmtDT(l.ext_to_at) : "—"}:{" "}
              {l.ext_status === "pending" ? "waiting for the office" : l.ext_status === "approved" ? "approved" : "not approved"}
            </span>
          </p>
        )}
        {l.decision_note && (
          <p className="rounded-2xl bg-canvas px-3.5 py-2.5 text-[13px] text-muted ring-1 ring-line/70">
            <b className="font-semibold text-body">Office note:</b> {l.decision_note}
          </p>
        )}

        {(pending || (l.status === "approved" && l.ext_status !== "pending")) && (
          <div className="grid grid-cols-1 gap-2 [&>*]:w-full [&>*]:justify-center">
            {pending && (
              <ConfirmButton
                action={cancelLeaveAction}
                fields={{ id: l.id }}
                title="Cancel this leave request?"
                message="Your request will be withdrawn. You can send a new one any time."
                confirmLabel="Cancel request"
                cancelLabel="Keep it"
                className="inline-flex h-11 items-center gap-1.5 rounded-2xl bg-rose-50 px-4 text-sm font-semibold text-rose-600 ring-1 ring-rose-100 transition active:scale-95"
              >
                <X className="size-4" /> Cancel request
              </ConfirmButton>
            )}
            {l.status === "approved" && l.ext_status !== "pending" && <ExtendButton id={l.id} toAt={l.to_at} />}
          </div>
        )}
      </div>
    </AppCard>
  );
}

export default async function StudentLeavePage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const session = await requireRole("student");
  const me = await queryOne<{ id: number; status: string }>("SELECT id, status FROM students WHERE user_id = ?", [session.uid]);
  if (!me) redirect("/login/student");
  const types = await masterOptions("leave_type");
  const leaves = await query<LeaveRow>(`${LEAVE_SELECT} WHERE l.student_id = ? ORDER BY l.from_at DESC, l.id DESC`, [me.id]);
  const now = nowSql();
  const active = leaves.filter((l) => l.status === "pending" || (l.status === "approved" && !l.in_at));
  const pastP = paginateArray(
    leaves.filter((l) => !active.includes(l)),
    (await searchParams).page,
    8
  );

  const year = now.slice(0, 4);
  const taken = leaves.filter((l) => (l.status === "approved" || l.status === "completed") && l.from_at.startsWith(year));
  const hoursAway = taken.reduce((n, l) => n + Math.max(0, ms(l.in_at ?? l.to_at) - ms(l.out_at ?? l.from_at)) / 3_600_000, 0);
  const daysAway = Math.round(hoursAway / 24);

  return (
    <div className="space-y-6">
      <LargeTitle title="Leave" sub="Going home or out overnight? Ask here." />

      <section>
        <SectionLabel>This year</SectionLabel>
        <div className="grid grid-cols-3 gap-2.5">
          {[
            {
              label: "Requests",
              value: leaves.filter((l) => l.created_at.startsWith(year)).length,
              icon: CalendarCheck,
              cls: "from-brand-100 to-brand-50 text-brand-700",
            },
            {
              label: "Approved",
              value: taken.length,
              icon: Check,
              cls: "from-emerald-100 to-emerald-50 text-emerald-700",
            },
            {
              label: "Days away",
              value: daysAway,
              icon: DoorOpen,
              cls: "from-saffron-100 to-saffron-50 text-saffron-700",
            },
          ].map((s) => (
            <AppCard key={s.label} className="px-3 py-3">
              <span className={cn("grid size-8 place-items-center rounded-xl bg-gradient-to-br", s.cls)}>
                <s.icon className="size-4" />
              </span>
              <p className="num mt-2 font-display text-2xl font-semibold leading-none text-ink-900">{s.value}</p>
              <p className="mt-1 truncate text-[11.5px] font-semibold text-muted">{s.label}</p>
            </AppCard>
          ))}
        </div>
      </section>

      {active.length > 0 && (
        <section className="space-y-3">
          <SectionLabel>{active.length === 1 ? "Your leave" : `Your leave · ${active.length}`}</SectionLabel>
          {active.map((l) => (
            <ActiveLeave key={l.id} l={l} now={now} />
          ))}
        </section>
      )}

      <section>
        <SectionLabel>New request</SectionLabel>
        <AppCard className="overflow-hidden">
          <div className="flex items-center gap-3 border-b border-line/70 bg-gradient-to-r from-saffron-50 via-white to-brand-50 px-5 py-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-saffron-200 to-saffron-400 text-ink-950 shadow-sm">
              <CalendarPlus className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="font-semibold text-body">Ask for leave</p>
              <p className="text-xs text-muted">Your parent is told straight away.</p>
            </div>
          </div>
          <div className="p-5">
            <LeaveRequestForm types={types} />
          </div>
        </AppCard>
      </section>

      {pastP.total > 0 && (
        <section>
          <SectionLabel action={<span className="text-xs font-semibold text-muted">{pastP.total}</span>}>Earlier requests</SectionLabel>
          <AppCard className="overflow-hidden">
            <ul className="divide-y divide-line/70">
              {pastP.rows.map((l) => {
                const st = leaveState(l);
                const bad = st.tone === "rose" || st.tone === "slate";
                return (
                  <li key={l.id} className="flex items-center gap-3 px-4 py-3.5">
                    <span
                      className={cn(
                        "grid w-12 shrink-0 place-items-center rounded-2xl py-1.5 leading-none",
                        bad ? "bg-stone-100 text-stone-500" : "bg-brand-50 text-brand-700"
                      )}
                    >
                      <span className="text-[9.5px] font-bold uppercase">{formatDate(l.from_at, { month: "short" })}</span>
                      <span className="num mt-0.5 font-display text-lg font-semibold">{formatDate(l.from_at, { day: "numeric" })}</span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className={cn("truncate text-sm font-semibold", bad ? "text-muted" : "text-body")}>{l.reason}</p>
                      <p className="truncate text-xs text-muted">
                        {l.leave_type_label} · {span((ms(l.to_at) - ms(l.from_at)) / 3_600_000)}
                        {l.destination ? ` · ${l.destination}` : ""}
                      </p>
                    </div>
                    <Pill tint={TINT[st.tone] ?? "slate"}>{st.label}</Pill>
                  </li>
                );
              })}
            </ul>
            <Pagination {...pastP} path="/student/leave" noun={["earlier request", "earlier requests"]} />
          </AppCard>
        </section>
      )}
    </div>
  );
}
