import { Check, ClipboardCheck, Eye, Hammer, Send, ThumbsUp, X } from "lucide-react";
import type { ComplaintStatus } from "@/lib/complaints";
import { fmtDT } from "@/lib/leave";
import { cn } from "@/lib/utils";

export type TrackerTimes = { seen?: string | null; assigned?: string | null; started?: string | null; resolved?: string | null; closed?: string | null };

const RANK: Record<ComplaintStatus, number> = { submitted: 0, in_review: 1, assigned: 2, in_progress: 3, resolved: 4, closed: 5, rejected: -1, cancelled: -1 };

/** Submitted → seen → technician → work started → done → closed, as a vertical tracker. */
export function ComplaintTracker({ status, submitted, at, technician }: { status: ComplaintStatus; submitted: string; at: TrackerTimes; technician?: string | null }) {
  if (status === "rejected" || status === "cancelled") {
    return (
      <p className="flex items-center gap-2 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
        <X className="size-4" /> {status === "rejected" ? "Not accepted by the office" : "This complaint was cancelled"}
      </p>
    );
  }
  const reached = RANK[status];
  const steps = [
    { label: "Submitted", at: submitted, icon: Send },
    { label: "Seen by the warden", at: at.seen, icon: Eye },
    { label: technician ? `Sent to ${technician}` : "Sent to a technician", at: at.assigned, icon: ClipboardCheck },
    { label: "Work started", at: at.started, icon: Hammer },
    { label: status === "resolved" ? "Done: please confirm" : "Done", at: at.resolved, icon: Check },
    { label: "Closed", at: at.closed, icon: ThumbsUp },
  ];
  return (
    <ol>
      {steps.map((s, i) => {
        const Icon = s.icon;
        const done = i <= reached;
        const current = i === reached + 1;
        return (
          <li key={i} className="relative flex gap-3 pb-4 last:pb-0">
            {i < steps.length - 1 && <span className={cn("absolute left-[15px] top-8 h-[calc(100%-28px)] w-0.5 rounded-full", i + 1 <= reached ? "bg-brand-400" : "bg-line")} aria-hidden />}
            <span
              className={cn(
                "relative z-[1] grid size-8 shrink-0 place-items-center rounded-full",
                done ? "bg-brand-600 text-white" : current ? "bg-saffron-300 text-ink-950 ring-4 ring-saffron-100" : "bg-canvas text-ink-300 ring-1 ring-line"
              )}
            >
              <Icon className="size-4" />
            </span>
            <div className="pt-1">
              <p className={cn("text-sm font-semibold", done || current ? "text-body" : "text-muted")}>{s.label}</p>
              <p className="text-xs text-muted">{done ? (s.at ? fmtDT(s.at) : "Skipped") : current ? "Waiting…" : ""}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
