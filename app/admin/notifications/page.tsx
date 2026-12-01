import type { Metadata } from "next";
import Link from "next/link";
import { Mail, MessageCircle, RotateCcw } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { EVENT_LABEL } from "@/lib/notify";
import { cn, formatDate } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/misc";
import { Badge, type Tone } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { AlertsList } from "@/components/alerts-list";
import { WhatsAppQueue } from "@/components/whatsapp-queue";
import { retryNotificationAction } from "@/app/leave-actions";
import { paginate } from "@/lib/paging";
import { Pagination } from "@/components/ui/pagination";
import { perms } from "@/lib/rbac";

export const metadata: Metadata = { title: "Notifications" };

const STATUS: Record<string, { label: string; tone: Tone }> = {
  sent: { label: "Sent", tone: "green" },
  queued: { label: "Sending", tone: "sky" },
  manual: { label: "To send", tone: "amber" },
  failed: { label: "Failed", tone: "rose" },
  skipped: { label: "Not sent", tone: "slate" },
};

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ tab?: string; status?: string; page?: string }> }) {
  const session = await requireRole("admin");
  const sp = await searchParams;
  // Everyone in the Admin Console has "My alerts"; the message log and WhatsApp list need Notifications
  const may = await perms("notifications");
  const tab = !may.view ? "mine" : ["whatsapp", "log", "mine"].includes(sp.tab ?? "") ? sp.tab! : "whatsapp";
  const [settings, counts] = await Promise.all([
    getSettings(),
    queryOne<{ manual: number; failed: number; skipped: number; mine: number }>(
      `SELECT SUM(channel='whatsapp' AND status='manual') AS manual, SUM(status='failed') AS failed, SUM(channel='email' AND status='skipped') AS skipped,
              (SELECT COUNT(*) FROM notifications WHERE recipient_user_id = ? AND channel='inapp' AND read_at IS NULL) AS mine
         FROM notifications`,
      [session.uid]
    ),
  ]);
  const statusFilter = Object.keys(STATUS).includes(sp.status ?? "") ? sp.status : undefined;
  const logPage =
    tab === "log"
      ? await paginate<{ id: number; event: string; channel: string; to_address: string; subject: string; status: string; error: string | null; created_at: string; sent_at: string | null; student: string | null; student_id: number | null }>(
          `SELECT n.id, n.event, n.channel, n.to_address, n.subject, n.status, n.error, n.created_at, n.sent_at, s.full_name AS student, n.student_id
             FROM notifications n LEFT JOIN students s ON s.id = n.student_id
            WHERE n.channel <> 'inapp' ${statusFilter ? "AND n.status = ?" : ""} ORDER BY n.id DESC`,
          statusFilter ? [statusFilter] : [],
          sp.page,
          20
        )
      : null;
  const log = logPage?.rows ?? [];
  const waMode = settings.whatsapp_mode || "click_to_chat";
  const tabs = [
    { key: "whatsapp", label: "WhatsApp to send", n: Number(counts?.manual ?? 0) },
    { key: "log", label: "Message log", n: Number(counts?.failed ?? 0) },
    { key: "mine", label: "My alerts", n: Number(counts?.mine ?? 0) },
  ].filter((t) => may.view || t.key === "mine");

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Every message sent to parents by email and WhatsApp, and alerts for the office."
        actions={may.view && <LinkButton href="/admin/settings" variant="secondary">Alert settings</LinkButton>}
      />

      <div className={cn("mb-5 grid gap-3 md:grid-cols-2", !may.view && "hidden")}>
        <div className="flex items-center gap-3 rounded-2xl border border-line bg-white p-4 shadow-card">
          <span className="grid size-10 place-items-center rounded-xl bg-sky-50 text-sky-600">
            <Mail className="size-5" />
          </span>
          <div className="text-sm">
            <p className="font-semibold text-body">Email · {process.env.SMTP_HOST ? "sending automatically" : "not set up yet"}</p>
            <p className="text-xs text-muted">{process.env.SMTP_HOST ? `Through ${process.env.SMTP_HOST}` : `Add SMTP settings to .env.local. ${counts?.skipped ?? 0} emails are waiting in the log.`}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-2xl border border-line bg-white p-4 shadow-card">
          <span className="grid size-10 place-items-center rounded-xl bg-[#e7f8ee] text-[#128c4a]">
            <MessageCircle className="size-5" />
          </span>
          <div className="text-sm">
            <p className="font-semibold text-body">WhatsApp · {waMode === "api" ? "automatic (API)" : waMode === "off" ? "off" : "click-to-chat"}</p>
            <p className="text-xs text-muted">{waMode === "click_to_chat" ? "Staff send each message with one tap below." : waMode === "api" ? "Sent through the WhatsApp Business Platform." : "No WhatsApp messages are created."}</p>
          </div>
        </div>
      </div>

      <div className="no-scrollbar mb-5 flex gap-1 overflow-x-auto rounded-2xl bg-white p-1 ring-1 ring-line">
        {tabs.map((t) => (
          <Link key={t.key} href={`/admin/notifications?tab=${t.key}`} className={cn("flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold", tab === t.key ? "bg-ink-900 text-white" : "text-muted hover:text-body")}>
            {t.label}
            {t.n ? <span className={cn("rounded-full px-1.5 text-[11px]", tab === t.key ? "bg-saffron-400 text-ink-900" : "bg-canvas text-body")}>{t.n}</span> : null}
          </Link>
        ))}
      </div>

      {tab === "whatsapp" && (
        <Card className="overflow-hidden">
          <WhatsAppQueue path="/admin/notifications" params={{ tab: "whatsapp", page: sp.page }} />
        </Card>
      )}
      {tab === "mine" && (
        <Card className="overflow-hidden">
          <AlertsList userId={session.uid} path="/admin/notifications" params={{ tab: "mine", page: sp.page }} />
        </Card>
      )}
      {tab === "log" && (
        <Card className="overflow-hidden">
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto border-b border-line p-3">
            {[undefined, ...Object.keys(STATUS)].map((s) => (
              <Link key={s ?? "all"} href={`/admin/notifications?tab=log${s ? `&status=${s}` : ""}`} className={cn("whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ring-1", statusFilter === s ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-muted ring-line")}>
                {s ? STATUS[s].label : "All"}
              </Link>
            ))}
          </div>
          {log.length === 0 ? (
            <EmptyState title="No messages yet" />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>When</Th>
                  <Th>Message</Th>
                  <Th>To</Th>
                  <Th>Status</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {log.map((n) => (
                  <tr key={n.id}>
                    <Td className="whitespace-nowrap text-xs text-muted">{formatDate(n.created_at, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</Td>
                    <Td>
                      <p className="text-sm font-semibold text-body">{n.subject}</p>
                      <p className="text-xs text-muted">
                        {EVENT_LABEL[n.event] ?? n.event}
                        {n.student && (
                          <>
                            {" · "}
                            <Link href={`/admin/students/${n.student_id}`} className="hover:underline">
                              {n.student}
                            </Link>
                          </>
                        )}
                      </p>
                    </Td>
                    <Td className="whitespace-nowrap text-xs">
                      <span className="inline-flex items-center gap-1.5 text-body">
                        {n.channel === "email" ? <Mail className="size-3.5 text-sky-600" /> : <MessageCircle className="size-3.5 text-[#128c4a]" />}
                        {n.to_address}
                      </span>
                    </Td>
                    <Td>
                      <Badge tone={STATUS[n.status].tone}>{STATUS[n.status].label}</Badge>
                      {n.error && <p className="mt-1 max-w-56 text-[11px] text-muted">{n.error}</p>}
                    </Td>
                    <Td className="text-right">
                      {may.edit && (n.status === "failed" || (n.status === "skipped" && n.channel === "email")) && (
                        <form action={retryNotificationAction}>
                          <input type="hidden" name="id" value={n.id} />
                          <button className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-50">
                            <RotateCcw className="size-3" /> Retry
                          </button>
                        </form>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
          {logPage && <Pagination {...logPage} path="/admin/notifications" params={{ tab: "log", status: statusFilter }} noun={["message", "messages"]} />}
        </Card>
      )}
    </>
  );
}
