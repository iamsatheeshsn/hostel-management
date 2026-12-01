import { AlertTriangle, Clock, DoorOpen, Home, LogIn, ShieldCheck } from "lucide-react";
import { cn, formatDate } from "@/lib/utils";

/** Gate desk banner: what is waiting at the gate right now, with a stats strip. */
export function MovementSummary({
  now,
  due,
  out,
  late,
  unplanned,
  leftToday,
  backToday,
  dueBackToday,
}: {
  /** Local "YYYY-MM-DD HH:MM:SS" the numbers were taken at */
  now: string;
  /** Approved leave, not checked out yet */
  due: number;
  /** Outside the hostel now */
  out: number;
  /** Outside and past their return time */
  late: number;
  /** Outside without approved leave */
  unplanned: number;
  /** Students checked out today */
  leftToday: number;
  /** Students checked in today */
  backToday: number;
  /** Outside, not late, and due back later today */
  dueBackToday: number;
}) {
  const time = formatDate(now, { hour: "numeric", minute: "2-digit" }).split(", ").pop();
  const stats = [
    { label: "To check out", value: due, sub: due ? "approved leave" : "nobody waiting", icon: DoorOpen, cls: "text-sky-200", href: "#leaving" },
    { label: "Outside now", value: out, sub: unplanned ? `${unplanned} unplanned` : leftToday ? `${leftToday} left today` : "checked out", icon: Home, cls: "text-saffron-200", href: "#out-now" },
    { label: "Late", value: late, sub: late ? "past return time" : "nobody late", icon: AlertTriangle, cls: late ? "text-rose-200" : "text-white", href: "#out-now" },
    { label: "Back today", value: backToday, sub: dueBackToday ? `${dueBackToday} more due today` : "checked in", icon: LogIn, cls: "text-emerald-200", href: null },
  ];

  return (
    <section className="hero-mesh relative isolate mb-6 animate-fade-up overflow-clip rounded-[28px] text-white shadow-[0_24px_50px_-24px] shadow-brand-900/50">
      <div className="mesh-grid pointer-events-none absolute inset-0 -z-10" aria-hidden />
      <div className="pointer-events-none absolute -right-16 -top-20 -z-10 size-72 rounded-full border border-white/[0.07]" aria-hidden />
      <div className="px-5 pb-5 pt-5 sm:px-8 sm:pt-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/85 ring-1 ring-white/15">
            <DoorOpen className="size-3.5 text-saffron-300" /> Gate desk · {formatDate(now, { weekday: "long", day: "numeric", month: "short" })}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/85 ring-1 ring-white/15">
            <Clock className="size-3.5" /> As of {time}
          </span>
        </div>
        <h2 className="mt-3 font-display text-3xl font-medium tracking-tight sm:text-[36px]">
          <span className="num text-saffron-300">{out}</span> <span className="text-white/90">outside the hostel</span>
        </h2>
        {late > 0 ? (
          <a
            href="#out-now"
            className="mt-3 inline-flex max-w-full items-center gap-2 rounded-xl bg-rose-500 px-3.5 py-2 text-sm font-bold text-white shadow-lg shadow-rose-900/30 transition hover:bg-rose-400"
          >
            <AlertTriangle className="size-4 shrink-0" />
            <span className="truncate">
              {late} {late === 1 ? "student is" : "students are"} late back. Call the parent.
            </span>
          </a>
        ) : (
          <p className="mt-1.5 flex items-center gap-1.5 text-sm text-white/70">
            <ShieldCheck className="size-4 shrink-0 text-emerald-300" />
            {out ? "Nobody is late back." : "Everyone is in the hostel."}
            {due ? ` ${due} waiting to check out.` : ""}
          </p>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 border-t border-white/10 bg-black/15 sm:grid-cols-4">
        {stats.map((s, i) => {
          const body = (
            <>
              <span className={cn("grid size-10 shrink-0 place-items-center rounded-2xl ring-1", s.label === "Late" && late ? "bg-rose-500/30 ring-rose-300/30" : "bg-white/10 ring-white/10")}>
                <s.icon className={cn("size-[18px]", s.cls)} />
              </span>
              <span className="min-w-0">
                <span className="block text-[10.5px] font-bold uppercase tracking-[0.12em] text-white/55">{s.label}</span>
                <span className={cn("num block text-lg font-semibold leading-tight", s.cls)}>{s.value}</span>
                <span className="block truncate text-[11px] text-white/55">{s.sub}</span>
              </span>
            </>
          );
          const cls = cn("flex min-w-0 items-center gap-3 border-white/10 px-4 py-4 sm:px-5", i % 2 === 1 && "border-l", i >= 2 && "border-t sm:border-t-0", i === 2 && "sm:border-l");
          return s.href ? (
            <a key={s.label} href={s.href} className={cn(cls, "transition hover:bg-white/5")}>
              {body}
            </a>
          ) : (
            <div key={s.label} className={cls}>
              {body}
            </div>
          );
        })}
      </div>
    </section>
  );
}
