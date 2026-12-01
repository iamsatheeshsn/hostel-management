import Link from "next/link";
import { ChevronRight, Coffee, Cookie, Soup, UtensilsCrossed } from "lucide-react";
import { cn } from "@/lib/utils";

/** Icon for each meal of the day, used across the student app. */
export const MEAL_ICON: Record<string, React.ComponentType<{ className?: string; strokeWidth?: number }>> = {
  breakfast: Coffee,
  lunch: Soup,
  snacks: Cookie,
  dinner: UtensilsCrossed,
};

/** Large page title like a phone app ("Leave", "My meals"), with an optional line and action. */
export function LargeTitle({ title, kicker, sub, action }: { title: string; kicker?: React.ReactNode; sub?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <header className="flex items-end justify-between gap-3 pb-1 pt-2">
      <div className="min-w-0">
        {kicker && <p className="text-[13px] font-semibold text-brand-600">{kicker}</p>}
        <h1 className="font-display text-[1.75rem] font-semibold leading-tight tracking-tight text-ink-900">{title}</h1>
        {sub && <p className="mt-0.5 text-sm text-muted">{sub}</p>}
      </div>
      {action}
    </header>
  );
}

/** Small uppercase heading above a group of cards. */
export function SectionLabel({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-2 mt-1 flex items-center justify-between px-1">
      <h2 className="text-[12px] font-bold uppercase tracking-[0.08em] text-muted">{children}</h2>
      {action}
    </div>
  );
}

/** White rounded card used for every block in the student app. */
export function AppCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return <section className={cn("rounded-[22px] bg-white shadow-[0_1px_2px_rgb(30_10_60/0.04),0_8px_24px_-12px_rgb(60_20_120/0.18)] ring-1 ring-line/70", className)}>{children}</section>;
}

/** Settings-style list group: rows separated by hairlines, like a phone's Settings app. */
export function ListGroup({ children, className }: { children: React.ReactNode; className?: string }) {
  return <AppCard className={cn("divide-y divide-line/80 overflow-hidden", className)}>{children}</AppCard>;
}

const TINTS = {
  violet: "bg-brand-100 text-brand-700",
  lime: "bg-saffron-100 text-saffron-700",
  sky: "bg-sky-100 text-sky-700",
  rose: "bg-rose-100 text-rose-600",
  amber: "bg-amber-100 text-amber-700",
  slate: "bg-stone-100 text-stone-600",
} as const;
export type Tint = keyof typeof TINTS;

/** Rounded square with an icon in a soft colour. */
export function IconTile({ icon: Icon, tint = "violet", className }: { icon: React.ComponentType<{ className?: string }>; tint?: Tint; className?: string }) {
  return (
    <span className={cn("grid size-9 shrink-0 place-items-center rounded-[12px]", TINTS[tint], className)}>
      <Icon className="size-[18px]" />
    </span>
  );
}

/** One row in a ListGroup: icon, label, value; becomes a link or phone link when given href. */
export function ListRow({
  icon,
  tint,
  label,
  value,
  href,
  danger,
  chevron,
}: {
  icon: React.ComponentType<{ className?: string }>;
  tint?: Tint;
  label: React.ReactNode;
  value?: React.ReactNode;
  href?: string;
  danger?: boolean;
  chevron?: boolean;
}) {
  const inner = (
    <>
      <IconTile icon={icon} tint={danger ? "rose" : tint} />
      <span className={cn("min-w-0 flex-1 text-[15px] font-medium", danger ? "text-rose-600" : "text-body")}>{label}</span>
      {value !== undefined && <span className="max-w-[55%] truncate text-right text-sm text-muted">{value}</span>}
      {(chevron ?? !!href) && <ChevronRight className="size-4 shrink-0 text-ink-300" />}
    </>
  );
  const cls = "flex min-h-[54px] items-center gap-3 px-4 py-2.5";
  if (!href) return <div className={cls}>{inner}</div>;
  if (href.startsWith("tel:") || href.startsWith("mailto:"))
    return (
      <a href={href} className={cn(cls, "transition active:bg-canvas")}>
        {inner}
      </a>
    );
  return (
    <Link href={href} className={cn(cls, "transition active:bg-canvas")}>
      {inner}
    </Link>
  );
}

/** Soft coloured status pill. */
export function Pill({ children, tint = "violet", dot, className }: { children: React.ReactNode; tint?: Tint; dot?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold", TINTS[tint], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}
