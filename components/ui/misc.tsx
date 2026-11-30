import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn, initials } from "@/lib/utils";

const avatarTones = [
  "bg-gradient-to-br from-brand-400 to-brand-600 text-white",
  "bg-gradient-to-br from-amber-300 to-orange-500 text-white",
  "bg-gradient-to-br from-sky-400 to-blue-600 text-white",
  "bg-gradient-to-br from-violet-400 to-fuchsia-600 text-white",
  "bg-gradient-to-br from-rose-400 to-pink-600 text-white",
  "bg-gradient-to-br from-teal-400 to-emerald-600 text-white",
  "bg-gradient-to-br from-indigo-400 to-violet-600 text-white",
  "bg-gradient-to-br from-lime-400 to-green-600 text-white",
];

export function Avatar({ name, size = "md", className }: { name: string; size?: "sm" | "md" | "lg" | "xl"; className?: string }) {
  const tone = avatarTones[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % avatarTones.length];
  const sizes = { sm: "size-7 text-[10px]", md: "size-9 text-xs", lg: "size-12 text-sm", xl: "size-20 text-2xl" };
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-bold shadow-sm ring-2 ring-white", tone, sizes[size], className)}>
      {initials(name)}
    </span>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  crumbs,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  crumbs?: { label: string; href?: string }[];
}) {
  return (
    <div className="mb-6 animate-fade-up">
      {crumbs && (
        <nav className="mb-3 flex flex-wrap items-center gap-1 text-xs font-semibold text-muted">
          {crumbs.map((c, i) => (
            <span key={i} className="flex items-center gap-1">
              {i > 0 && <ChevronRight className="size-3" />}
              {c.href ? (
                <Link href={c.href} className="rounded-full bg-white px-2.5 py-1 text-brand-700 shadow-sm ring-1 ring-line transition hover:ring-brand-200">
                  {c.label}
                </Link>
              ) : (
                <span className="px-1 text-body">{c.label}</span>
              )}
            </span>
          ))}
        </nav>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <span className="mb-2.5 block h-1.5 w-14 rounded-full bg-gradient-to-r from-brand-500 via-sky-400 to-saffron-400" aria-hidden />
          <h1 className="font-display text-[28px] font-semibold leading-tight tracking-tight text-ink-900 sm:text-[32px]">{title}</h1>
          {description && <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

type Accent = "brand" | "saffron" | "sky" | "rose" | "violet" | "emerald" | "amber" | "teal";

const ACCENTS: Record<Accent, { icon: string; glow: string; bar: string; sub: string }> = {
  brand: { icon: "from-brand-400 to-brand-600 shadow-brand-500/30", glow: "bg-brand-400/25", bar: "from-brand-400 to-brand-600", sub: "text-brand-700" },
  saffron: { icon: "from-saffron-300 to-saffron-500 shadow-saffron-500/30", glow: "bg-saffron-300/30", bar: "from-saffron-300 to-saffron-500", sub: "text-saffron-700" },
  sky: { icon: "from-sky-400 to-blue-600 shadow-sky-500/30", glow: "bg-sky-300/30", bar: "from-sky-400 to-blue-600", sub: "text-sky-700" },
  rose: { icon: "from-rose-400 to-pink-600 shadow-rose-500/30", glow: "bg-rose-300/30", bar: "from-rose-400 to-pink-600", sub: "text-rose-700" },
  violet: { icon: "from-violet-400 to-fuchsia-600 shadow-violet-500/30", glow: "bg-violet-300/30", bar: "from-violet-400 to-fuchsia-600", sub: "text-violet-700" },
  emerald: { icon: "from-emerald-400 to-teal-600 shadow-emerald-500/30", glow: "bg-emerald-300/30", bar: "from-emerald-400 to-teal-600", sub: "text-emerald-700" },
  amber: { icon: "from-amber-300 to-orange-500 shadow-amber-500/30", glow: "bg-amber-300/30", bar: "from-amber-300 to-orange-500", sub: "text-amber-700" },
  teal: { icon: "from-teal-400 to-cyan-600 shadow-teal-500/30", glow: "bg-teal-300/30", bar: "from-teal-400 to-cyan-600", sub: "text-teal-700" },
};

export function StatCard({
  label,
  value,
  sub,
  icon,
  accent = "brand",
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  icon?: React.ReactNode;
  accent?: Accent;
}) {
  const a = ACCENTS[accent];
  return (
    <div className="group relative overflow-clip rounded-[22px] border border-line/80 bg-white p-5 shadow-[0_1px_2px_rgb(16_24_40/0.04),0_10px_30px_-14px_rgb(16_24_40/0.16)] transition hover:-translate-y-0.5 hover:shadow-pop">
      <span className={cn("pointer-events-none absolute -right-8 -top-10 size-32 rounded-full blur-2xl transition group-hover:scale-110", a.glow)} aria-hidden />
      <div className="relative flex items-start justify-between gap-3">
        <p className="text-[13px] font-semibold text-muted">{label}</p>
        {icon && <span className={cn("grid size-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-lg [&>svg]:size-[18px]", a.icon)}>{icon}</span>}
      </div>
      <p className="num relative mt-2 text-[2.5rem] font-semibold leading-none tracking-tight text-ink-900">{value}</p>
      {sub && <p className={cn("relative mt-2 text-xs font-medium", a.sub)}>{sub}</p>}
      <span className={cn("absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r opacity-80", a.bar)} aria-hidden />
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      {icon && <div className="mb-4 grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-brand-50 to-saffron-50 text-brand-500 ring-1 ring-brand-100">{icon}</div>}
      <p className="font-semibold text-body">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Progress({ value, tone = "brand", className }: { value: number; tone?: "brand" | "saffron" | "rose"; className?: string }) {
  const tones = { brand: "bg-gradient-to-r from-brand-400 to-brand-600", saffron: "bg-gradient-to-r from-saffron-300 to-saffron-500", rose: "bg-gradient-to-r from-rose-400 to-pink-600" };
  return (
    <div className={cn("h-2 overflow-hidden rounded-full bg-brand-50", className)}>
      <div className={cn("h-full rounded-full transition-all", tones[tone])} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}

export function DefinitionList({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
      {items.map(([k, v]) => (
        <div key={k}>
          <dt className="text-[11px] font-bold uppercase tracking-wider text-muted">{k}</dt>
          <dd className="mt-1 text-sm font-medium text-body">{v || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Table({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-x-auto", className)}>
      <table className="w-full min-w-[640px] text-left text-sm">{children}</table>
    </div>
  );
}

export function Th({ children, className }: { children?: React.ReactNode; className?: string }) {
  return (
    <th className={cn("border-b border-brand-100 bg-gradient-to-b from-brand-50/90 to-brand-50/40 px-5 py-3 text-[11px] font-bold uppercase tracking-wider text-brand-800/70", className)}>
      {children}
    </th>
  );
}

export function Td({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <td className={cn("border-b border-line px-5 py-3.5 align-middle", className)}>{children}</td>;
}
