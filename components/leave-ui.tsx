import { Check, Clock, DoorOpen, Home, X } from "lucide-react";
import type { LeaveRow } from "@/lib/leave";
import { fmtDT } from "@/lib/leave";
import { cn } from "@/lib/utils";
import { Badge, type Tone } from "@/components/ui/badge";

export function leaveState(l: Pick<LeaveRow, "status" | "out_at" | "in_at">): { label: string; tone: Tone } {
  if (l.status === "pending") return { label: "Waiting for approval", tone: "amber" };
  if (l.status === "rejected") return { label: "Not approved", tone: "rose" };
  if (l.status === "cancelled") return { label: "Cancelled", tone: "slate" };
  if (l.status === "completed" || l.in_at) return { label: "Returned", tone: "green" };
  if (l.out_at) return { label: "Out now", tone: "violet" };
  return { label: "Approved", tone: "green" };
}

export function LeaveBadge({ leave }: { leave: Pick<LeaveRow, "status" | "out_at" | "in_at"> }) {
  const s = leaveState(leave);
  return (
    <Badge tone={s.tone} dot>
      {s.label}
    </Badge>
  );
}

/** Requested → decided → left → returned, as a compact step line. */
export function LeaveSteps({ leave }: { leave: LeaveRow }) {
  const rejected = leave.status === "rejected" || leave.status === "cancelled";
  const steps = [
    { label: "Requested", at: leave.created_at, done: true, icon: Clock },
    { label: rejected ? (leave.status === "cancelled" ? "Cancelled" : "Not approved") : "Approved", at: leave.status === "pending" ? null : leave.status === "cancelled" ? null : "x", done: leave.status !== "pending", icon: rejected ? X : Check, bad: rejected },
    ...(rejected ? [] : [
      { label: "Left hostel", at: leave.out_at, done: !!leave.out_at, icon: DoorOpen },
      { label: "Returned", at: leave.in_at, done: !!leave.in_at, icon: Home },
    ]),
  ];
  return (
    <ol className="flex items-start">
      {steps.map((s, i) => {
        const Icon = s.icon;
        return (
          <li key={s.label} className="flex flex-1 flex-col items-center text-center">
            <div className="flex w-full items-center">
              <span className={cn("h-0.5 flex-1", i === 0 ? "opacity-0" : steps[i - 1].done && s.done ? "bg-brand-400" : "bg-line")} />
              <span className={cn("grid size-7 shrink-0 place-items-center rounded-full", s.done ? ("bad" in s && s.bad ? "bg-rose-500 text-white" : "bg-brand-600 text-white") : "bg-canvas text-ink-300 ring-1 ring-line")}>
                <Icon className="size-3.5" />
              </span>
              <span className={cn("h-0.5 flex-1", i === steps.length - 1 ? "opacity-0" : s.done && steps[i + 1].done ? "bg-brand-400" : "bg-line")} />
            </div>
            <p className={cn("mt-1.5 text-[11px] font-semibold", s.done ? "text-body" : "text-muted")}>{s.label}</p>
            {s.at && s.at !== "x" && <p className="text-[10px] text-muted">{fmtDT(s.at)}</p>}
          </li>
        );
      })}
    </ol>
  );
}

export function LeaveSummary({ leave }: { leave: LeaveRow }) {
  return (
    <div className="space-y-1 text-sm">
      <p className="font-semibold text-body">
        {leave.leave_type_label} · {fmtDT(leave.from_at)} → {fmtDT(leave.to_at)}
      </p>
      <p className="text-muted">
        {leave.reason}
        {leave.destination ? ` · ${leave.destination}` : ""}
      </p>
      {leave.ext_status && (
        <p className={cn("text-xs font-semibold", leave.ext_status === "pending" ? "text-saffron-700" : leave.ext_status === "approved" ? "text-brand-700" : "text-rose-600")}>
          Extension to {leave.ext_to_at ? fmtDT(leave.ext_to_at) : "—"}: {leave.ext_status === "pending" ? "waiting" : leave.ext_status}
          {leave.ext_reason ? ` (${leave.ext_reason})` : ""}
        </p>
      )}
      {leave.decision_note && <p className="text-xs text-muted">Office note: {leave.decision_note}</p>}
    </div>
  );
}
