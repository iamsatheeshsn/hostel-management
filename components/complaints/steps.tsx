import { Check, ClipboardCheck, Eye, Hammer, MessageSquareText, NotebookPen, RotateCcw, Send, ThumbsUp, X } from "lucide-react";
import type { ComplaintStatus } from "@/lib/complaints";
import { cn } from "@/lib/utils";

/** The five steps an open complaint goes through (same as the student app). */
export const STEPS = ["Sent", "Seen", "Assigned", "Working", "Fixed"] as const;

/** How far along each status is: index of the current step; closed = all five done; -1 = stopped. */
export const STEP_OF: Record<ComplaintStatus, number> = { submitted: 0, in_review: 1, assigned: 2, in_progress: 3, resolved: 4, closed: 5, rejected: -1, cancelled: -1 };

/** Icon and colour for each timeline event. */
export const EVENT_ICON: Record<string, { icon: React.ComponentType<{ className?: string }>; cls: string }> = {
  submitted: { icon: Send, cls: "bg-sky-100 text-sky-700" },
  in_review: { icon: Eye, cls: "bg-violet-100 text-violet-700" },
  assigned: { icon: ClipboardCheck, cls: "bg-amber-100 text-amber-700" },
  in_progress: { icon: Hammer, cls: "bg-orange-100 text-orange-700" },
  resolved: { icon: Check, cls: "bg-emerald-100 text-emerald-700" },
  closed: { icon: ThumbsUp, cls: "bg-emerald-600 text-white" },
  rejected: { icon: X, cls: "bg-rose-100 text-rose-600" },
  cancelled: { icon: X, cls: "bg-stone-200 text-stone-600" },
  reopened: { icon: RotateCcw, cls: "bg-rose-100 text-rose-600" },
  comment: { icon: MessageSquareText, cls: "bg-sky-100 text-sky-700" },
  staff_note: { icon: NotebookPen, cls: "bg-amber-100 text-amber-800" },
};

/** A thin five-part progress bar for light backgrounds (the office list). */
export function StepBar({ status, className }: { status: ComplaintStatus; className?: string }) {
  const step = STEP_OF[status];
  if (step < 0) {
    return (
      <span
        className={cn("stripes block h-1.5 rounded-full", status === "rejected" ? "bg-rose-100" : "bg-stone-100", className)}
        title={status === "rejected" ? "Rejected" : "Cancelled"}
        aria-hidden
      />
    );
  }
  const label = step >= 5 ? "Closed: all steps done" : `Step ${step + 1} of 5: ${STEPS[step]}`;
  return (
    <span className={cn("grid grid-cols-5 gap-1", className)} title={label}>
      <span className="sr-only">{label}</span>
      {STEPS.map((s, i) => (
        <span
          key={s}
          aria-hidden
          className={cn("h-1.5 rounded-full", step >= 5 ? "bg-emerald-500" : i < step ? "bg-brand-500" : i === step ? "bg-saffron-400" : "bg-canvas ring-1 ring-inset ring-line")}
        />
      ))}
    </span>
  );
}
