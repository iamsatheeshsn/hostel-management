import { cn } from "@/lib/utils";

export type Tone = "green" | "amber" | "rose" | "slate" | "sky" | "violet" | "ink";

const tones: Record<Tone, string> = {
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  amber: "bg-amber-50 text-amber-700 ring-amber-200",
  rose: "bg-rose-50 text-rose-700 ring-rose-200",
  slate: "bg-stone-100 text-stone-600 ring-stone-200",
  sky: "bg-sky-50 text-sky-700 ring-sky-200",
  violet: "bg-violet-50 text-violet-700 ring-violet-200",
  ink: "bg-gradient-to-r from-ink-800 to-ink-900 text-white ring-ink-900",
};

export function Badge({
  tone = "slate",
  dot,
  className,
  children,
}: {
  tone?: Tone;
  dot?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset",
        tones[tone],
        className
      )}
    >
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export const STUDENT_STATUS: Record<string, { label: string; tone: Tone }> = {
  active: { label: "Active", tone: "green" },
  on_leave: { label: "On leave", tone: "amber" },
  vacated: { label: "Left hostel", tone: "slate" },
  suspended: { label: "Suspended", tone: "rose" },
};

export const ROOM_STATUS: Record<string, { label: string; tone: Tone }> = {
  active: { label: "Active", tone: "green" },
  maintenance: { label: "Maintenance", tone: "amber" },
  blocked: { label: "Blocked", tone: "rose" },
};

export const ROLE_LABEL: Record<string, { label: string; tone: Tone }> = {
  admin: { label: "Admin", tone: "ink" },
  warden: { label: "Warden", tone: "violet" },
  canteen: { label: "Canteen", tone: "amber" },
  staff: { label: "Hostel staff", tone: "sky" },
  asset: { label: "Asset manager", tone: "amber" },
  student: { label: "Student", tone: "sky" },
  parent: { label: "Parent", tone: "green" },
};
