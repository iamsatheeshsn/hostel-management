import {
  AlarmClock,
  CalendarClock,
  CalendarX,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  Clock,
  DoorOpen,
  Home,
  MessageCircle,
  MoonStar,
  UserRound,
  UtensilsCrossed,
  X,
  XCircle,
} from "lucide-react";
import { queryOne } from "@/lib/db";
import { paginate } from "@/lib/paging";
import { Pagination } from "@/components/ui/pagination";
import { EVENT_LABEL, waLink } from "@/lib/notify";
import { cn, formatDate } from "@/lib/utils";
import { Badge, type Tone } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/misc";
import { ConfirmButton } from "@/components/ui/confirm";
import { skipWhatsappAction } from "@/app/leave-actions";
import { WhatsAppSendButton } from "./whatsapp-send-button";
import { can } from "@/lib/rbac";

type Icon = React.ComponentType<{ className?: string }>;

/** Colour and icon for each kind of alert, so the list can be scanned at a glance. */
const EVENT_STYLE: Record<string, { tone: Tone; icon: Icon }> = {
  overdue: { tone: "rose", icon: AlarmClock },
  checked_out: { tone: "violet", icon: DoorOpen },
  checked_in: { tone: "sky", icon: Home },
  leave_submitted: { tone: "amber", icon: CalendarClock },
  extension_requested: { tone: "amber", icon: CalendarClock },
  leave_approved: { tone: "green", icon: CheckCircle2 },
  extension_approved: { tone: "green", icon: CheckCircle2 },
  leave_rejected: { tone: "rose", icon: XCircle },
  extension_rejected: { tone: "rose", icon: XCircle },
  leave_cancelled: { tone: "slate", icon: CalendarX },
  absent_night: { tone: "amber", icon: MoonStar },
  missed_meal: { tone: "amber", icon: UtensilsCrossed },
};

const TILE: Record<Tone, string> = {
  green: "bg-brand-50 text-brand-600 ring-brand-100",
  amber: "bg-amber-50 text-amber-600 ring-amber-100",
  rose: "bg-rose-50 text-rose-600 ring-rose-100",
  slate: "bg-stone-100 text-stone-500 ring-stone-200",
  sky: "bg-sky-50 text-sky-600 ring-sky-100",
  violet: "bg-violet-50 text-violet-600 ring-violet-100",
  ink: "bg-stone-100 text-ink-700 ring-stone-200",
};

const phone = (n: string) => (/^\d{10}$/.test(n) ? `${n.slice(0, 5)} ${n.slice(5)}` : n);
const when = (d: string) => formatDate(d, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Alerts waiting to be sent by a staff member through WhatsApp (click-to-chat mode). */
export async function WhatsAppQueue({ path, params = {} }: { path: string; params?: Record<string, string | string[] | undefined> }) {
  const canSend = (await can("whatsapp", "edit")) || (await can("notifications", "edit"));
  const [paged, oldest] = await Promise.all([
    paginate<{ id: number; event: string; subject: string; body: string; to_address: string; created_at: string; student: string | null; parent: string | null }>(
    `SELECT n.id, n.event, n.subject, n.body, n.to_address, n.created_at, s.full_name AS student,
            (SELECT p.name FROM parents p JOIN student_parents sp ON sp.parent_id = p.id WHERE sp.student_id = n.student_id ORDER BY sp.is_primary DESC LIMIT 1) AS parent
       FROM notifications n LEFT JOIN students s ON s.id = n.student_id
      WHERE n.channel = 'whatsapp' AND n.status = 'manual' ORDER BY n.id`,
      [],
      params.page,
      10
    ),
    queryOne<{ at: string | null }>("SELECT MIN(created_at) AS at FROM notifications WHERE channel = 'whatsapp' AND status = 'manual'"),
  ]);
  const rows = paged.rows;
  if (!rows.length)
    return <EmptyState icon={<CheckCheck className="size-6" />} title="All WhatsApp messages are sent" description="New parent alerts appear here when WhatsApp is in click-to-chat mode." />;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line bg-canvas/60 px-4 py-3 text-sm sm:px-5">
        <span className="flex items-center gap-2 font-semibold text-body">
          <span className="grid size-6 place-items-center rounded-full bg-[#25d366] text-[11px] font-bold text-[#073b1f]">{paged.total}</span>
          {paged.total === 1 ? "message" : "messages"} waiting
        </span>
        <span className="flex items-center gap-1.5 text-xs text-muted">
          <Clock className="size-3.5" /> Oldest from {when(oldest?.at ?? rows[0].created_at)}
        </span>
        <span className="text-xs text-muted sm:ml-auto">Email copies have already gone out automatically.</span>
      </div>

      <ul className="divide-y divide-line">
        {rows.map((r) => {
          const style = EVENT_STYLE[r.event] ?? { tone: "slate" as Tone, icon: MessageCircle };
          const Icon = style.icon;
          const long = r.body.length > 140 || r.body.split("\n").length > 3;
          return (
            <li key={r.id} className="flex flex-col gap-3 px-4 py-4 transition-colors hover:bg-canvas/40 sm:flex-row sm:items-start sm:gap-5 sm:px-5">
              <div className="flex min-w-0 flex-1 gap-3.5">
                <span className={cn("grid size-10 shrink-0 place-items-center rounded-2xl ring-1", TILE[style.tone])}>
                  <Icon className="size-[18px]" />
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Badge tone={style.tone}>{EVENT_LABEL[r.event] ?? r.event}</Badge>
                    <span className="text-xs text-muted">{when(r.created_at)}</span>
                  </div>
                  <p className="mt-1.5 text-[15px] font-semibold leading-snug text-body">{r.subject}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
                    <UserRound className="size-3.5" />
                    To <span className="font-medium text-body">{r.parent ?? "Parent"}</span>
                    <span aria-hidden>·</span>
                    <span className="tabular-nums">{phone(r.to_address)}</span>
                  </p>

                  {long ? (
                    <details className="group mt-2.5">
                      <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                        <Bubble textClassName="line-clamp-2 group-open:line-clamp-none">{r.body}</Bubble>
                        <span className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-brand-700">
                          <span className="group-open:hidden">Show full message</span>
                          <span className="hidden group-open:inline">Show less</span>
                          <ChevronDown className="size-3.5 transition group-open:rotate-180" />
                        </span>
                      </summary>
                    </details>
                  ) : (
                    <Bubble className="mt-2.5">{r.body}</Bubble>
                  )}
                </div>
              </div>

              {canSend && <div className="flex gap-2 pl-[54px] sm:w-32 sm:shrink-0 sm:flex-col sm:pl-0">
                <WhatsAppSendButton id={r.id} href={waLink(r.to_address, `${r.subject}\n\n${r.body}`)} className="flex-1 sm:w-full sm:flex-none" />
                <ConfirmButton
                  action={skipWhatsappAction}
                  fields={{ id: r.id }}
                  title="Remove this message from the list?"
                  message={`The WhatsApp message to ${r.parent ?? "the parent"} won't be sent. The email alert is not affected.`}
                  confirmLabel="Remove message"
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-white px-3.5 text-sm font-semibold text-muted transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 sm:h-9 sm:w-full"
                >
                  <X className="size-4" /> Dismiss
                </ConfirmButton>
              </div>}
            </li>
          );
        })}
      </ul>
      <Pagination {...paged} path={path} params={params} noun={["message", "messages"]} />
    </div>
  );
}

/** The message as it will appear in WhatsApp. */
function Bubble({ className, textClassName, children }: { className?: string; textClassName?: string; children: React.ReactNode }) {
  return (
    <div className={cn("rounded-2xl rounded-tl-md bg-[#effaf3] px-3.5 py-2.5 ring-1 ring-[#d3efdc]", className)}>
      <p className={cn("whitespace-pre-line text-[13px] leading-relaxed text-ink-800", textClassName)}>{children}</p>
    </div>
  );
}
