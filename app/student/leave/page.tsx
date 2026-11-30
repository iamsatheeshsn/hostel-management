import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CalendarPlus, Check, Clock, DoorOpen, House, MapPin, X } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { fmtDT, LEAVE_SELECT, type LeaveRow } from "@/lib/leave";
import { masterOptions } from "@/lib/masters";
import { paginateArray } from "@/lib/paging";
import { cn } from "@/lib/utils";
import { leaveState } from "@/components/leave-ui";
import { ConfirmButton } from "@/components/ui/confirm";
import { Pagination } from "@/components/ui/pagination";
import { AppCard, LargeTitle, Pill, SectionLabel, type Tint } from "@/components/student/ui";
import { cancelLeaveAction } from "@/app/leave-actions";
import { ExtendButton, LeaveRequestForm } from "./leave-forms";

export const metadata: Metadata = { title: "Leave" };

const TINT: Record<string, Tint> = { amber: "amber", rose: "rose", slate: "slate", green: "violet", violet: "lime" };

/** Requested → approved → left → back, as a vertical tracker. */
function Tracker({ leave }: { leave: LeaveRow }) {
  const steps = [
    { label: "Requested", at: leave.created_at, done: true, icon: Clock },
    { label: "Approved by the office", at: leave.status === "approved" || leave.status === "completed" ? leave.decided_at : null, done: leave.status !== "pending", icon: Check },
    { label: "Left the hostel", at: leave.out_at, done: !!leave.out_at, icon: DoorOpen },
    { label: "Back in the hostel", at: leave.in_at, done: !!leave.in_at, icon: House },
  ];
  const next = steps.findIndex((s) => !s.done);
  return (
    <ol className="space-y-0">
      {steps.map((s, i) => {
        const Icon = s.icon;
        const current = i === next;
        return (
          <li key={s.label} className="relative flex gap-3 pb-4 last:pb-0">
            {i < steps.length - 1 && <span className={cn("absolute left-[15px] top-8 h-[calc(100%-28px)] w-0.5 rounded-full", s.done && steps[i + 1].done ? "bg-brand-400" : "bg-line")} aria-hidden />}
            <span
              className={cn(
                "relative z-[1] grid size-8 shrink-0 place-items-center rounded-full",
                s.done ? "bg-brand-600 text-white" : current ? "bg-saffron-300 text-ink-950 ring-4 ring-saffron-100" : "bg-canvas text-ink-300 ring-1 ring-line"
              )}
            >
              <Icon className="size-4" />
            </span>
            <div className="pt-1">
              <p className={cn("text-sm font-semibold", s.done || current ? "text-body" : "text-muted")}>{s.label}</p>
              <p className="text-xs text-muted">{s.done && s.at ? fmtDT(s.at) : current ? "Waiting…" : ""}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export default async function StudentLeavePage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const session = await requireRole("student");
  const me = await queryOne<{ id: number; status: string }>("SELECT id, status FROM students WHERE user_id = ?", [session.uid]);
  if (!me) redirect("/login/student");
  const types = await masterOptions("leave_type");
  const leaves = await query<LeaveRow>(`${LEAVE_SELECT} WHERE l.student_id = ? ORDER BY l.from_at DESC, l.id DESC`, [me.id]);
  const active = leaves.filter((l) => l.status === "pending" || (l.status === "approved" && !l.in_at));
  const pastP = paginateArray(leaves.filter((l) => !active.includes(l)), (await searchParams).page, 8);

  return (
    <div className="space-y-6">
      <LargeTitle title="Leave" sub="Going home or out overnight? Ask here." />

      {active.map((l) => {
        const st = leaveState(l);
        const rejected = l.status === "rejected" || l.status === "cancelled";
        return (
          <AppCard key={l.id} className="overflow-hidden">
            <div className="relative overflow-clip bg-gradient-to-br from-brand-500 to-brand-800 p-5 text-white">
              <div className="grain absolute inset-0 opacity-60" aria-hidden />
              <div className="relative flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[12px] font-semibold text-white/70">{l.leave_type_label}</p>
                  <p className="mt-0.5 font-display text-xl font-semibold leading-snug">
                    {fmtDT(l.from_at)}
                    <span className="mx-1.5 text-white/50">→</span>
                    {fmtDT(l.to_at)}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-brand-700">{st.label}</span>
              </div>
              <p className="relative mt-2 flex items-center gap-1.5 text-[13px] text-white/80">
                <MapPin className="size-3.5" />
                {l.reason}
                {l.destination ? ` · ${l.destination}` : ""}
              </p>
            </div>
            <div className="space-y-4 p-5">
              {!rejected && <Tracker leave={l} />}
              {l.ext_status && (
                <p className={cn("rounded-2xl px-3.5 py-2.5 text-[13px] font-medium", l.ext_status === "pending" ? "bg-amber-50 text-amber-800" : l.ext_status === "approved" ? "bg-brand-50 text-brand-800" : "bg-rose-50 text-rose-700")}>
                  Extension to {l.ext_to_at ? fmtDT(l.ext_to_at) : "—"}: {l.ext_status === "pending" ? "waiting for the office" : l.ext_status}
                </p>
              )}
              {l.decision_note && <p className="rounded-2xl bg-canvas px-3.5 py-2.5 text-[13px] text-muted">Office note: {l.decision_note}</p>}
              <div className="flex flex-wrap gap-2">
                {l.status === "pending" && (
                  <ConfirmButton
                    action={cancelLeaveAction}
                    fields={{ id: l.id }}
                    title="Cancel this leave request?"
                    message="Your request will be withdrawn. You can send a new one any time."
                    confirmLabel="Cancel request"
                    cancelLabel="Keep it"
                    className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-rose-50 px-4 text-sm font-semibold text-rose-600 ring-1 ring-rose-100 transition active:scale-95"
                  >
                    <X className="size-4" /> Cancel request
                  </ConfirmButton>
                )}
                {l.status === "approved" && l.ext_status !== "pending" && <ExtendButton id={l.id} toAt={l.to_at} />}
              </div>
            </div>
          </AppCard>
        );
      })}

      <section>
        <SectionLabel>New request</SectionLabel>
        <AppCard className="p-5">
          <div className="mb-4 flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-2xl bg-gradient-to-br from-saffron-200 to-saffron-400 text-ink-950">
              <CalendarPlus className="size-5" />
            </span>
            <div>
              <p className="font-semibold text-body">Ask for leave</p>
              <p className="text-xs text-muted">Your parent is told straight away.</p>
            </div>
          </div>
          <LeaveRequestForm types={types} />
        </AppCard>
      </section>

      {pastP.total > 0 && (
        <section>
          <SectionLabel>Earlier requests</SectionLabel>
          <AppCard className="overflow-hidden">
            <ul className="divide-y divide-line/70">
              {pastP.rows.map((l) => {
                const st = leaveState(l);
                return (
                  <li key={l.id} className="flex items-center gap-3 px-4 py-3.5">
                    <span className={cn("h-10 w-1 shrink-0 rounded-full", st.tone === "rose" ? "bg-rose-400" : st.tone === "slate" ? "bg-stone-300" : "bg-brand-500")} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-body">
                        {l.leave_type_label} · {l.reason}
                      </p>
                      <p className="truncate text-xs text-muted">
                        {fmtDT(l.from_at)} → {fmtDT(l.to_at)}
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
