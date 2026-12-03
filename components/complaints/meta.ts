import { Armchair, CircleHelp, Droplets, Sparkles, Wifi, Wrench, Zap } from "lucide-react";

/** Icon and colour for the built-in complaint categories; other categories get a wrench. */
export const CATEGORY_STYLE: Record<string, { icon: React.ComponentType<{ className?: string }>; cls: string }> = {
  electrical: { icon: Zap, cls: "bg-amber-100 text-amber-700" },
  plumbing: { icon: Droplets, cls: "bg-sky-100 text-sky-700" },
  furniture: { icon: Armchair, cls: "bg-orange-100 text-orange-700" },
  cleaning: { icon: Sparkles, cls: "bg-emerald-100 text-emerald-700" },
  internet: { icon: Wifi, cls: "bg-violet-100 text-violet-700" },
  other: { icon: CircleHelp, cls: "bg-stone-100 text-stone-600" },
};
export const categoryStyle = (code: string) => CATEGORY_STYLE[code] ?? { icon: Wrench, cls: "bg-stone-100 text-stone-600" };

/** "3 h", "2 d": how long ago, short. */
export function ago(d: string | Date) {
  const ms = Date.now() - new Date(typeof d === "string" ? d.replace(" ", "T") : d).getTime();
  const m = Math.max(0, Math.round(ms / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h`;
  return `${Math.round(h / 24)} d`;
}

/** What each timeline event is called. */
export const EVENT_TEXT: Record<string, string> = {
  submitted: "Complaint raised",
  in_review: "Seen by the warden",
  assigned: "Sent to technician",
  in_progress: "Work started",
  resolved: "Marked as done",
  closed: "Closed",
  rejected: "Not accepted",
  cancelled: "Cancelled by the student",
  reopened: "Student said it's not fixed",
  comment: "Message to the student",
  staff_note: "Staff note",
};
