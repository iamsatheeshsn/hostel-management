import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, BellOff, BellRing, CalendarCheck, CalendarX, CheckCheck, ChevronRight, DoorOpen, Home, Mail, MessageCircle, MessagesSquare, MoonStar, Smartphone, Utensils, X } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { EVENT_LABEL } from "@/lib/notify";
import { addDays, formatTime, localDate } from "@/lib/meals";
import { myChildren } from "@/lib/parent";
import { paginate } from "@/lib/paging";
import { cn, formatDate } from "@/lib/utils";
import { Pagination } from "@/components/ui/pagination";
import { AppCard, LargeTitle, SectionLabel } from "@/components/student/ui";
import { markAllReadAction } from "@/app/leave-actions";

export const metadata: Metadata = { title: "Alerts" };

type Cat = "leave" | "movement" | "meals" | "night";
const CATS: { key: Cat; label: string; icon: React.ComponentType<{ className?: string }>; tile: string; soft: string; events: string[] }[] = [
  {
    key: "leave",
    label: "Leave",
    icon: CalendarCheck,
    tile: "from-sky-400 to-blue-600",
    soft: "bg-sky-50 ring-sky-200",
    events: ["leave_submitted", "leave_approved", "leave_rejected", "leave_cancelled", "extension_requested", "extension_approved", "extension_rejected"],
  },
  { key: "movement", label: "In & out", icon: DoorOpen, tile: "from-violet-400 to-fuchsia-600", soft: "bg-violet-50 ring-violet-200", events: ["checked_out", "checked_in"] },
  { key: "meals", label: "Meals", icon: Utensils, tile: "from-amber-300 to-orange-500", soft: "bg-amber-50 ring-amber-200", events: ["missed_meal"] },
  { key: "night", label: "Night & late", icon: MoonStar, tile: "from-rose-400 to-red-600", soft: "bg-rose-50 ring-rose-200", events: ["overdue", "absent_night"] },
];
const catOf = (event: string): Cat | null => CATS.find((c) => c.events.includes(event))?.key ?? null;

const STYLE: Record<string, { icon: React.ComponentType<{ className?: string }>; tile: string }> = {
  leave_submitted: { icon: CalendarCheck, tile: "from-sky-400 to-blue-600" },
  leave_approved: { icon: CalendarCheck, tile: "from-emerald-400 to-teal-600" },
  leave_rejected: { icon: CalendarX, tile: "from-rose-400 to-pink-600" },
  leave_cancelled: { icon: CalendarX, tile: "from-stone-300 to-stone-500" },
  extension_requested: { icon: CalendarCheck, tile: "from-amber-300 to-orange-500" },
  extension_approved: { icon: CalendarCheck, tile: "from-emerald-400 to-teal-600" },
  extension_rejected: { icon: CalendarX, tile: "from-rose-400 to-pink-600" },
  checked_out: { icon: DoorOpen, tile: "from-violet-400 to-fuchsia-600" },
  checked_in: { icon: Home, tile: "from-brand-400 to-brand-700" },
  overdue: { icon: AlertTriangle, tile: "from-rose-400 to-red-600" },
  absent_night: { icon: MoonStar, tile: "from-indigo-400 to-violet-600" },
  missed_meal: { icon: Utensils, tile: "from-amber-300 to-orange-500" },
  parent_query_reply: { icon: MessagesSquare, tile: "from-violet-400 to-fuchsia-600" },
};
const FALLBACK = { icon: BellRing, tile: "from-stone-300 to-stone-500" };

type Row = { id: number; event: string; subject: string; body: string; link: string | null; read_at: string | null; created_at: string };

/** Every message the hostel has sent the parent, newest first: new ones on top, then a day-by-day timeline. */
export default async function ParentAlerts({ searchParams }: { searchParams: Promise<{ type?: string; page?: string }> }) {
  const session = await requireRole("parent");
  const sp = await searchParams;
  const cat = CATS.find((c) => c.key === sp.type) ?? null;
  const today = localDate();
  const kids = await myChildren(session.uid);
  const names = kids.map((k) => k.full_name.split(" ")[0]);

  const filter = cat ? `AND event IN (${cat.events.map(() => "?").join(",")})` : "";
  const [paged, counts, totals] = await Promise.all([
    paginate<Row>(
      `SELECT id, event, subject, body, link, read_at, created_at FROM notifications
        WHERE recipient_user_id = ? AND channel = 'inapp' ${filter} ORDER BY id DESC`,
      [session.uid, ...(cat?.events ?? [])],
      sp.page,
      15
    ),
    query<{ event: string; n: number; unread: number | null }>(
      "SELECT event, COUNT(*) AS n, SUM(read_at IS NULL) AS unread FROM notifications WHERE recipient_user_id = ? AND channel = 'inapp' GROUP BY event",
      [session.uid]
    ),
    queryOne<{ total: number; unread: number | null; week: number | null }>(
      `SELECT COUNT(*) AS total, SUM(read_at IS NULL) AS unread, SUM(created_at >= ?) AS week
         FROM notifications WHERE recipient_user_id = ? AND channel = 'inapp'`,
      [`${addDays(today, -6)} 00:00:00`, session.uid]
    ),
  ]);
  const catCount = (c: (typeof CATS)[number]) => counts.filter((x) => c.events.includes(x.event)).reduce((a, x) => a + Number(x.n), 0);
  const catUnread = (c: (typeof CATS)[number]) => counts.filter((x) => c.events.includes(x.event)).reduce((a, x) => a + Number(x.unread ?? 0), 0);
  const total = Number(totals?.total ?? 0);
  const unread = Number(totals?.unread ?? 0);
  const week = Number(totals?.week ?? 0);

  // New (unread) alerts first, then the rest of the page grouped by day
  const fresh = paged.rows.filter((r) => !r.read_at);
  const groups: { label: string; rows: Row[] }[] = [];
  for (const r of paged.rows.filter((r) => r.read_at)) {
    const d = r.created_at.slice(0, 10);
    const label = d === today ? "Today" : d === addDays(today, -1) ? "Yesterday" : formatDate(d, { weekday: "long", day: "numeric", month: "short" });
    const g = groups.at(-1);
    if (g?.label === label) g.rows.push(r);
    else groups.push({ label, rows: [r] });
  }
  const when = (r: Row) => {
    const d = r.created_at.slice(0, 10);
    const t = formatTime(r.created_at.slice(11, 16));
    return d === today ? t : d === addDays(today, -1) ? `Yesterday, ${t}` : `${formatDate(d, { day: "numeric", month: "short" })}, ${t}`;
  };

  return (
    <div className="space-y-5">
      <LargeTitle
        kicker={names.length ? `About ${names.join(" & ")}` : "Messages"}
        title="Alerts"
        sub={unread ? `${unread} new · ${week} this week · ${total} in all` : `You're all caught up · ${total} in all`}
        action={
          unread > 0 ? (
            <form action={markAllReadAction}>
              <button className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3.5 text-[12.5px] font-semibold text-brand-700 shadow-sm ring-1 ring-line transition active:scale-95">
                <CheckCheck className="size-4" /> Mark all read
              </button>
            </form>
          ) : undefined
        }
      />

      {/* Kinds of alert: tap one to filter */}
      <nav className="grid grid-cols-4 gap-2" aria-label="Filter alerts">
        {CATS.map((c) => {
          const active = cat?.key === c.key;
          const n = catCount(c);
          const u = catUnread(c);
          return (
            <Link
              key={c.key}
              href={active ? "/parent/alerts" : `/parent/alerts?type=${c.key}`}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex min-w-0 flex-col items-center rounded-[18px] px-1 pb-2 pt-2.5 text-center ring-1 transition active:scale-95",
                active ? "bg-ink-900 text-white shadow-md shadow-ink-900/25 ring-ink-900" : "bg-white text-body shadow-sm ring-line/70"
              )}
            >
              {u > 0 && <span className="absolute right-1.5 top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">{u}</span>}
              <span className={cn("grid size-9 place-items-center rounded-[12px] bg-gradient-to-br text-white shadow-sm", c.tile)}>
                <c.icon className="size-[17px]" />
              </span>
              <span className="num mt-1.5 font-display text-[18px] font-semibold leading-none">{n}</span>
              <span className={cn("mt-0.5 w-full truncate text-[10.5px] font-semibold", active ? "text-white/70" : "text-muted")}>{c.label}</span>
            </Link>
          );
        })}
      </nav>
      {cat && (
        <div className="-mt-2 flex items-center justify-between gap-2 px-1 text-[12.5px]">
          <span className="text-muted">
            Showing <b className="text-body">{cat.label.toLowerCase()}</b> alerts only
          </span>
          <Link href="/parent/alerts" className="inline-flex items-center gap-1 font-semibold text-brand-700">
            <X className="size-3.5" /> Show all
          </Link>
        </div>
      )}

      {paged.rows.length === 0 ? (
        <AppCard className="flex flex-col items-center px-6 py-10 text-center">
          <span className="grid size-14 place-items-center rounded-full bg-canvas text-ink-400 ring-1 ring-line">
            <BellOff className="size-6" />
          </span>
          <p className="mt-3 text-[16px] font-semibold text-body">{cat ? `No ${cat.label.toLowerCase()} alerts` : "No alerts yet"}</p>
          <p className="mt-1 max-w-xs text-[13px] text-muted">Messages about leave, leaving and returning, missed meals and late returns will appear here.</p>
        </AppCard>
      ) : (
        <>
          {fresh.length > 0 && (
            <section>
              <SectionLabel action={<span className="text-xs font-semibold text-rose-600">{fresh.length} unread</span>}>New</SectionLabel>
              <div className="space-y-2">
                {fresh.map((r) => (
                  <AlertCard key={r.id} r={r} when={when(r)} />
                ))}
              </div>
            </section>
          )}

          {groups.map((g) => (
            <section key={g.label}>
              <SectionLabel>{g.label}</SectionLabel>
              <AppCard className="px-3 py-1">
                <ol className="relative">
                  {g.rows.length > 1 && <span className="absolute bottom-6 left-[17px] top-6 w-0.5 rounded-full bg-line/80" aria-hidden />}
                  {g.rows.map((r) => (
                    <TimelineRow key={r.id} r={r} />
                  ))}
                </ol>
              </AppCard>
            </section>
          ))}
        </>
      )}

      {paged.pages > 1 && (
        <AppCard className="overflow-hidden [&>nav]:border-t-0">
          <Pagination {...paged} path="/parent/alerts" params={{ type: cat?.key }} noun={["alert", "alerts"]} />
        </AppCard>
      )}

      {/* How you're told */}
      <AppCard className="p-3.5">
        <p className="text-[12.5px] font-semibold text-body">You&apos;re told when {names.length === 1 ? names[0] : "your child"}…</p>
        <div className="mt-2.5 grid grid-cols-4 gap-1.5 text-center">
          {[
            { icon: CalendarCheck, tile: "from-sky-400 to-blue-600", text: "asks for or gets leave" },
            { icon: DoorOpen, tile: "from-violet-400 to-fuchsia-600", text: "leaves or comes back" },
            { icon: Utensils, tile: "from-amber-300 to-orange-500", text: "misses a booked meal" },
            { icon: AlertTriangle, tile: "from-rose-400 to-red-600", text: "is late back" },
          ].map((x) => (
            <div key={x.text} className="flex flex-col items-center">
              <span className={cn("grid size-8 place-items-center rounded-[10px] bg-gradient-to-br text-white shadow-sm", x.tile)}>
                <x.icon className="size-4" />
              </span>
              <span className="mt-1 text-[10.5px] leading-tight text-muted">{x.text}</span>
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-center gap-3 border-t border-line/70 pt-2.5 text-[11.5px] font-semibold text-muted">
          <span className="flex items-center gap-1">
            <Smartphone className="size-3.5 text-brand-600" /> This app
          </span>
          <span className="flex items-center gap-1">
            <Mail className="size-3.5 text-brand-600" /> Email
          </span>
          <span className="flex items-center gap-1">
            <MessageCircle className="size-3.5 text-[#128c4a]" /> WhatsApp
          </span>
        </div>
      </AppCard>
    </div>
  );
}

/** "View leave" / "View meals" / "View details" for an alert that links somewhere. */
function viewLabel(event: string) {
  const c = catOf(event);
  if (event === "parent_query_reply") return "View reply";
  return c === "meals" ? "View meals" : c === "leave" ? "View leave" : "View details";
}

/** An unread alert: a full card with the whole message. */
function AlertCard({ r, when }: { r: Row; when: string }) {
  const st = STYLE[r.event] ?? FALLBACK;
  const Icon = st.icon;
  const inner = (
    <div className="relative flex gap-3 p-3.5">
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-[13px] bg-gradient-to-br text-white shadow-sm", st.tile)}>
        <Icon className="size-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="text-[14px] font-semibold leading-snug text-body">{r.subject}</p>
          <span className="mt-1 size-2 shrink-0 rounded-full bg-rose-500" aria-label="New" />
        </div>
        <p className="mt-0.5 line-clamp-3 whitespace-pre-line text-[12.5px] leading-relaxed text-muted">{r.body}</p>
        <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
          <span className="truncate text-muted" title={EVENT_LABEL[r.event] ?? r.event}>
            {when}
          </span>
          {r.link && (
            <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-brand-700">
              {viewLabel(r.event)} <ChevronRight className="size-3.5" />
            </span>
          )}
        </div>
      </div>
    </div>
  );
  return (
    <AppCard className="overflow-hidden bg-gradient-to-r from-saffron-50/70 to-white ring-saffron-200/70">
      {r.link ? (
        <Link href={r.link} className="block transition active:bg-canvas">
          {inner}
        </Link>
      ) : (
        inner
      )}
    </AppCard>
  );
}

/** A read alert on the day's timeline: icon on the rail, subject, time and a short preview. */
function TimelineRow({ r }: { r: Row }) {
  const st = STYLE[r.event] ?? FALLBACK;
  const Icon = st.icon;
  const inner = (
    <div className="relative flex gap-3 py-2.5">
      <span className={cn("relative z-[1] grid size-[34px] shrink-0 place-items-center rounded-full bg-gradient-to-br text-white shadow-sm ring-4 ring-white", st.tile)}>
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className="truncate text-[13.5px] font-medium text-body">{r.subject}</p>
          <span className="shrink-0 text-[11px] text-muted">{formatTime(r.created_at.slice(11, 16))}</span>
        </div>
        <p className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-muted">{r.body}</p>
        {r.link && (
          <span className="mt-1 inline-flex items-center gap-0.5 text-[11.5px] font-semibold text-brand-700">
            {viewLabel(r.event)} <ChevronRight className="size-3.5" />
          </span>
        )}
      </div>
    </div>
  );
  return <li>{r.link ? <Link href={r.link} className="-mx-1 block rounded-2xl px-1 transition active:bg-canvas">{inner}</Link> : inner}</li>;
}
