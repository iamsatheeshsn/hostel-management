import Link from "next/link";
import { AlertTriangle, BellOff, CalendarCheck, CalendarX, DoorOpen, Home, MoonStar, Utensils } from "lucide-react";
import { queryOne } from "@/lib/db";
import { paginate } from "@/lib/paging";
import { Pagination } from "@/components/ui/pagination";
import { EVENT_LABEL } from "@/lib/notify";
import { cn, formatDate } from "@/lib/utils";
import { markAllReadAction } from "@/app/leave-actions";

const ICON: Record<string, { icon: React.ComponentType<{ className?: string }>; tone: string }> = {
  leave_submitted: { icon: CalendarCheck, tone: "bg-sky-50 text-sky-600" },
  leave_approved: { icon: CalendarCheck, tone: "bg-brand-50 text-brand-600" },
  leave_rejected: { icon: CalendarX, tone: "bg-rose-50 text-rose-600" },
  leave_cancelled: { icon: CalendarX, tone: "bg-stone-100 text-stone-500" },
  extension_requested: { icon: CalendarCheck, tone: "bg-saffron-50 text-saffron-600" },
  extension_approved: { icon: CalendarCheck, tone: "bg-brand-50 text-brand-600" },
  extension_rejected: { icon: CalendarX, tone: "bg-rose-50 text-rose-600" },
  checked_out: { icon: DoorOpen, tone: "bg-violet-50 text-violet-600" },
  checked_in: { icon: Home, tone: "bg-brand-50 text-brand-600" },
  overdue: { icon: AlertTriangle, tone: "bg-rose-50 text-rose-600" },
  absent_night: { icon: MoonStar, tone: "bg-rose-50 text-rose-600" },
  missed_meal: { icon: Utensils, tone: "bg-saffron-50 text-saffron-600" },
};

/** In-app alerts for the signed-in user, newest first, with a "mark all as read" button. */
export async function AlertsList({
  userId,
  path,
  params = {},
  limit,
  compact,
}: {
  userId: number;
  /** Page the list is on, for the page links. Not needed with `limit`. */
  path?: string;
  params?: Record<string, string | string[] | undefined>;
  /** Show only the newest few, without page links (for previews on a home screen). */
  limit?: number;
  compact?: boolean;
}) {
  const [paged, unreadRow] = await Promise.all([
    paginate<{ id: number; event: string; subject: string; body: string; link: string | null; read_at: string | null; created_at: string }>(
      "SELECT id, event, subject, body, link, read_at, created_at FROM notifications WHERE recipient_user_id = ? AND channel = 'inapp' ORDER BY id DESC",
      [userId],
      limit ? undefined : params.page,
      limit ?? 20
    ),
    queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM notifications WHERE recipient_user_id = ? AND channel = 'inapp' AND read_at IS NULL", [userId]),
  ]);
  const rows = paged.rows;
  const unread = Number(unreadRow?.n ?? 0);
  return (
    <div>
      {unread > 0 && (
        <form action={markAllReadAction} className="flex items-center justify-between border-b border-line px-5 py-2.5 text-sm">
          <span className="font-semibold text-body">{unread} new</span>
          <button className="text-xs font-semibold text-brand-700 hover:underline">Mark all as read</button>
        </form>
      )}
      {rows.length === 0 ? (
        <div className="flex flex-col items-center px-6 py-12 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-canvas text-ink-400">
            <BellOff className="size-5" />
          </span>
          <p className="mt-3 text-sm font-semibold text-body">No alerts yet</p>
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((r) => {
            const meta = ICON[r.event] ?? { icon: CalendarCheck, tone: "bg-canvas text-ink-400" };
            const Icon = meta.icon;
            const inner = (
              <div className={cn("flex gap-3 px-5 py-3.5", !r.read_at && "bg-saffron-50/40")}>
                <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", meta.tone)}>
                  <Icon className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-body">{r.subject}</p>
                    {!r.read_at && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-saffron-500" />}
                  </div>
                  {!compact && <p className="mt-0.5 whitespace-pre-line text-[13px] text-muted">{r.body}</p>}
                  <p className="mt-1 text-[11px] text-muted">
                    {EVENT_LABEL[r.event] ?? r.event} · {formatDate(r.created_at, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                  </p>
                </div>
              </div>
            );
            return <li key={r.id}>{r.link ? <Link href={r.link} className="block transition hover:bg-canvas/60">{inner}</Link> : inner}</li>;
          })}
        </ul>
      )}
      {!limit && path && <Pagination {...paged} path={path} params={params} noun={["alert", "alerts"]} />}
    </div>
  );
}
