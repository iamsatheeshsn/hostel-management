import Link from "next/link";
import {
  AlarmClock,
  ArrowRight,
  BellOff,
  BellRing,
  CalendarCheck,
  CalendarX,
  CheckCheck,
  DoorOpen,
  Home,
  Inbox,
  MessageSquareWarning,
  MoonStar,
  Utensils,
  Wrench,
} from "lucide-react";
import { query, queryOne } from "@/lib/db";
import { EVENT_LABEL } from "@/lib/notify";
import { addDays, formatTime, localDate } from "@/lib/meals";
import { paginate } from "@/lib/paging";
import { cn, formatDate } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { markAllReadAction } from "@/app/leave-actions";

type Icon = React.ComponentType<{ className?: string }>;

/** Kinds of alert the warden desk and the gate staff receive, for the filter chips. */
type Cat = "late" | "complaints" | "night" | "movement" | "leave" | "meals";
const CATS: { key: Cat; label: string; events: string[] }[] = [
  { key: "late", label: "Late returns", events: ["overdue"] },
  { key: "complaints", label: "Complaints", events: ["complaint_new", "complaint_update"] },
  { key: "night", label: "Night round", events: ["absent_night"] },
  { key: "movement", label: "In & out", events: ["checked_out", "checked_in"] },
  { key: "leave", label: "Leave", events: ["leave_submitted", "leave_approved", "leave_rejected", "leave_cancelled", "extension_requested", "extension_approved", "extension_rejected"] },
  { key: "meals", label: "Meals", events: ["missed_meal"] },
];

const STYLE: Record<string, { icon: Icon; tile: string; bar: string }> = {
  overdue: { icon: AlarmClock, tile: "from-rose-400 to-red-600", bar: "bg-rose-500" },
  complaint_new: { icon: MessageSquareWarning, tile: "from-sky-400 to-blue-600", bar: "bg-sky-500" },
  complaint_update: { icon: Wrench, tile: "from-teal-400 to-emerald-600", bar: "bg-teal-500" },
  absent_night: { icon: MoonStar, tile: "from-indigo-400 to-violet-600", bar: "bg-indigo-500" },
  checked_out: { icon: DoorOpen, tile: "from-violet-400 to-fuchsia-600", bar: "bg-violet-500" },
  checked_in: { icon: Home, tile: "from-brand-400 to-brand-700", bar: "bg-brand-500" },
  leave_submitted: { icon: CalendarCheck, tile: "from-sky-400 to-blue-600", bar: "bg-sky-500" },
  leave_approved: { icon: CalendarCheck, tile: "from-emerald-400 to-teal-600", bar: "bg-emerald-500" },
  leave_rejected: { icon: CalendarX, tile: "from-rose-400 to-pink-600", bar: "bg-rose-500" },
  leave_cancelled: { icon: CalendarX, tile: "from-stone-300 to-stone-500", bar: "bg-stone-400" },
  extension_requested: { icon: CalendarCheck, tile: "from-amber-300 to-orange-500", bar: "bg-amber-500" },
  extension_approved: { icon: CalendarCheck, tile: "from-emerald-400 to-teal-600", bar: "bg-emerald-500" },
  extension_rejected: { icon: CalendarX, tile: "from-rose-400 to-pink-600", bar: "bg-rose-500" },
  missed_meal: { icon: Utensils, tile: "from-amber-300 to-orange-500", bar: "bg-amber-500" },
};
const FALLBACK = { icon: BellRing, tile: "from-stone-300 to-stone-500", bar: "bg-stone-400" };

type Role = "warden" | "staff";

/** What each portal is told about, and where it goes to act on it. */
const ROLE_INFO: Record<Role, { description: string; when: { icon: Icon; tile: string; text: string }[]; links: { label: string; href: string; icon: Icon }[] }> = {
  warden: {
    description: "Late returns from leave and complaints from your block, newest first.",
    when: [
      { icon: AlarmClock, tile: "from-rose-400 to-red-600", text: "A student on leave is late coming back" },
      { icon: MessageSquareWarning, tile: "from-sky-400 to-blue-600", text: "A complaint is raised in your block" },
      { icon: Wrench, tile: "from-teal-400 to-emerald-600", text: "A complaint you can see is updated" },
    ],
    links: [
      { label: "Gate", href: "/warden/movement", icon: DoorOpen },
      { label: "Night round", href: "/warden/round", icon: MoonStar },
      { label: "Complaints", href: "/warden/complaints", icon: Wrench },
    ],
  },
  staff: {
    description: "Students who are late coming back from leave, newest first.",
    when: [{ icon: AlarmClock, tile: "from-rose-400 to-red-600", text: "A student on leave is late coming back" }],
    links: [{ label: "Gate", href: "/staff", icon: DoorOpen }],
  },
};

/**
 * Where an alert's link should open in this portal. Office alerts carry admin links
 * ("/admin/leave?tab=out"), which the warden and gate staff cannot open, so they go to the matching screen here.
 */
function portalLink(link: string | null, role: Role): string | null {
  if (!link) return null;
  if (!link.startsWith("/admin")) return link;
  if (/^\/admin\/leave/.test(link)) return role === "warden" ? "/warden/movement" : "/staff";
  if (role === "warden" && /^\/admin\/complaints/.test(link)) return link.replace(/^\/admin/, "/warden");
  if (role === "warden" && /^\/admin\/meals/.test(link)) return "/warden/round";
  return null;
}

type Row = { id: number; event: string; subject: string; body: string; link: string | null; read_at: string | null; created_at: string };

/** In-app alerts for a warden or gate staff member: summary, filters by kind, grouped by day. */
export async function AlertsPage({ userId, role, path, params }: { userId: number; role: Role; path: string; params: { type?: string; page?: string } }) {
  const cat = CATS.find((c) => c.key === params.type) ?? null;
  const today = localDate();
  const info = ROLE_INFO[role];

  const filter = cat ? `AND event IN (${cat.events.map(() => "?").join(",")})` : "";
  const [paged, counts, totals] = await Promise.all([
    paginate<Row>(
      `SELECT id, event, subject, body, link, read_at, created_at FROM notifications
        WHERE recipient_user_id = ? AND channel = 'inapp' ${filter} ORDER BY id DESC`,
      [userId, ...(cat?.events ?? [])],
      params.page,
      15
    ),
    query<{ event: string; n: number; unread: number }>(
      "SELECT event, COUNT(*) AS n, SUM(read_at IS NULL) AS unread FROM notifications WHERE recipient_user_id = ? AND channel = 'inapp' GROUP BY event",
      [userId]
    ),
    queryOne<{ total: number; unread: number; week: number }>(
      `SELECT COUNT(*) AS total, SUM(read_at IS NULL) AS unread, SUM(created_at >= ?) AS week
         FROM notifications WHERE recipient_user_id = ? AND channel = 'inapp'`,
      [`${addDays(today, -6)} 00:00:00`, userId]
    ),
  ]);
  const catCount = (c: (typeof CATS)[number]) => counts.filter((x) => c.events.includes(x.event)).reduce((a, x) => a + Number(x.n), 0);
  const catUnread = (c: (typeof CATS)[number]) => counts.filter((x) => c.events.includes(x.event)).reduce((a, x) => a + Number(x.unread ?? 0), 0);
  const total = Number(totals?.total ?? 0);
  const unread = Number(totals?.unread ?? 0);
  const week = Number(totals?.week ?? 0);
  // Only the kinds this person has actually received (and the one being shown)
  const cats = CATS.filter((c) => catCount(c) > 0 || cat?.key === c.key);

  // Group the page's alerts by day
  const groups: { label: string; rows: Row[] }[] = [];
  for (const r of paged.rows) {
    const d = r.created_at.slice(0, 10);
    const label = d === today ? "Today" : d === addDays(today, -1) ? "Yesterday" : formatDate(d, { weekday: "long", day: "numeric", month: "long" });
    const g = groups.at(-1);
    if (g?.label === label) g.rows.push(r);
    else groups.push({ label, rows: [r] });
  }
  const chip = (active: boolean) =>
    cn(
      "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold transition",
      active ? "bg-ink-900 text-white shadow" : "bg-white text-muted ring-1 ring-line hover:text-body"
    );

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="hero-mesh relative isolate animate-fade-up overflow-clip rounded-[28px] px-5 py-6 text-white shadow-[0_24px_50px_-24px] shadow-brand-900/50 sm:px-8 sm:py-7">
        <div className="mesh-grid pointer-events-none absolute inset-0 -z-10" aria-hidden />
        <div className="pointer-events-none absolute -right-16 -top-20 -z-10 size-72 rounded-full border border-white/[0.07]" aria-hidden />
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-1 items-center gap-4 sm:gap-5">
            <span className="relative grid size-14 shrink-0 place-items-center rounded-3xl bg-white/12 ring-1 ring-white/20 backdrop-blur sm:size-[72px]">
              <BellRing className="size-7 text-saffron-300 sm:size-8" />
              {unread > 0 && (
                <span className="absolute -right-1.5 -top-1.5 grid min-w-6 place-items-center rounded-full bg-rose-500 px-1.5 text-xs font-bold text-white ring-2 ring-white/80">{unread}</span>
              )}
            </span>
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-3xl font-medium tracking-tight sm:text-[38px]">Alerts</h1>
              <p className="mt-1 max-w-md text-sm text-white/70">{info.description}</p>
            </div>
          </div>
          <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-center">
            <div className="grid grid-cols-3 gap-2 sm:w-72">
              {[
                { label: "New", value: unread, cls: unread ? "text-saffron-300" : "text-white" },
                { label: "This week", value: week, cls: "text-white" },
                { label: "All", value: total, cls: "text-white" },
              ].map((s) => (
                <div key={s.label} className="rounded-2xl bg-black/15 px-2 py-3 text-center ring-1 ring-white/10">
                  <p className={cn("num text-2xl font-semibold leading-none", s.cls)}>{s.value}</p>
                  <p className="mt-1 truncate text-[10.5px] font-semibold text-white/60">{s.label}</p>
                </div>
              ))}
            </div>
            {unread > 0 && (
              <form action={markAllReadAction}>
                <button className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-ink-900 shadow-md transition hover:bg-white/90 sm:w-auto">
                  <CheckCheck className="size-4" /> Mark all as read
                </button>
              </form>
            )}
          </div>
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          {/* Filters */}
          {total > 0 && (
            <nav className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              <Link href={path} className={chip(!cat)}>
                <Inbox className="size-4" /> All <span className="opacity-60">{total}</span>
              </Link>
              {cats.map((c) => {
                const n = catUnread(c);
                return (
                  <Link key={c.key} href={`${path}?type=${c.key}`} className={chip(cat?.key === c.key)}>
                    {c.label} <span className="opacity-60">{catCount(c)}</span>
                    {n > 0 && <span className="size-1.5 rounded-full bg-saffron-500" aria-label={`${n} new`} />}
                  </Link>
                );
              })}
            </nav>
          )}

          {paged.rows.length === 0 ? (
            <Card className="flex flex-col items-center px-6 py-14 text-center">
              <span className="grid size-16 place-items-center rounded-full bg-canvas text-ink-400 ring-1 ring-line">
                <BellOff className="size-7" />
              </span>
              <p className="mt-4 text-lg font-semibold text-body">{cat ? `No ${cat.label.toLowerCase()} alerts` : "No alerts yet"}</p>
              <p className="mt-1 max-w-sm text-sm text-muted">
                {cat ? (
                  <>
                    Nothing of this kind has come in.{" "}
                    <Link href={path} className="font-semibold text-brand-700 hover:underline">
                      Show all alerts
                    </Link>
                  </>
                ) : role === "warden" ? (
                  "Late returns from leave and complaints from your block will appear here."
                ) : (
                  "Students who are late coming back from leave will appear here."
                )}
              </p>
            </Card>
          ) : (
            groups.map((g) => (
              <section key={g.label} className="space-y-2">
                <h2 className="flex items-center gap-2 px-1 pt-1 text-[11px] font-bold uppercase tracking-[0.16em] text-muted">
                  {g.label}
                  <span className="text-ink-300">· {g.rows.length}</span>
                  <span className="h-px flex-1 bg-gradient-to-r from-line to-transparent" />
                </h2>
                <Card className="overflow-hidden">
                  <ul className="divide-y divide-line">
                    {g.rows.map((r) => {
                      const st = STYLE[r.event] ?? FALLBACK;
                      const Icon = st.icon;
                      const href = portalLink(r.link, role);
                      return (
                        <li key={r.id} className={cn("relative flex gap-3 px-4 py-4 sm:gap-3.5 sm:px-5", !r.read_at && "bg-saffron-50/40")}>
                          {!r.read_at && <span className={cn("absolute inset-y-3 left-0 w-1 rounded-r-full", st.bar)} aria-hidden />}
                          <span className={cn("grid size-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-md sm:size-11", st.tile)}>
                            <Icon className="size-5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-3">
                              <p className={cn("min-w-0 break-words text-[15px] leading-snug text-body", r.read_at ? "font-medium" : "font-semibold")}>{r.subject}</p>
                              <span className="shrink-0 pt-0.5 text-xs text-muted">{formatTime(r.created_at.slice(11, 16))}</span>
                            </div>
                            <p className="mt-1 whitespace-pre-line break-words text-sm text-muted">{r.body}</p>
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              <span className="rounded-full bg-canvas px-2 py-0.5 text-[11px] font-semibold text-muted ring-1 ring-line">{EVENT_LABEL[r.event] ?? r.event}</span>
                              {!r.read_at && <span className="rounded-full bg-saffron-100 px-2 py-0.5 text-[11px] font-bold text-saffron-800">New</span>}
                              {href && (
                                <Link href={href} className="ml-auto inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-xs font-semibold text-brand-700 hover:bg-brand-50">
                                  Open <ArrowRight className="size-3.5" />
                                </Link>
                              )}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </Card>
              </section>
            ))
          )}
          {paged.pages > 1 && (
            <Card className="overflow-hidden [&>nav]:border-t-0">
              <Pagination {...paged} path={path} params={{ type: cat?.key }} noun={["alert", "alerts"]} />
            </Card>
          )}
        </div>

        {/* What you're told about */}
        <div className="min-w-0">
          <Card className="overflow-hidden">
            <CardHeader title="When you get an alert" description="Shown here as soon as it happens" />
            <ul className="space-y-3 p-5 text-sm">
              {info.when.map((x) => (
                <li key={x.text} className="flex items-center gap-3">
                  <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-sm", x.tile)}>
                    <x.icon className="size-4" />
                  </span>
                  <span className="text-body">{x.text}</span>
                </li>
              ))}
            </ul>
            <div className={cn("grid border-t border-line text-center text-xs font-semibold", info.links.length === 3 ? "grid-cols-3" : "grid-cols-1")}>
              {info.links.map((x, i) => (
                <Link key={x.href} href={x.href} className={cn("flex flex-col items-center gap-1 px-2 py-3 text-muted transition hover:bg-canvas hover:text-body", i > 0 && "border-l border-line")}>
                  <x.icon className="size-4 text-brand-600" /> {x.label}
                </Link>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
