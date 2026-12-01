import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, Mail, MailCheck, MailX, MapPin, MessageCircle, Package, Phone, Siren } from "lucide-react";
import type { Session } from "@/lib/session";
import { query, queryOne } from "@/lib/db";
import { masterLabels } from "@/lib/masters";
import { getSettings } from "@/lib/settings";
import { fmtDT } from "@/lib/leave";
import { waLink } from "@/lib/notify";
import { canSee, complaintExtras, COMPLAINT_STATUS, getComplaint, techMessage, techSubject } from "@/lib/complaints";
import { cn } from "@/lib/utils";
import { ago, categoryStyle, EVENT_TEXT } from "./meta";
import { PhotoStrip } from "./photos";
import { ComplaintTracker } from "./tracker";
import { OfficePanel, type Tech } from "./office-panel";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge, ROLE_LABEL } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/misc";
import { StudentPhoto } from "@/components/student-photo";
import { can } from "@/lib/rbac";

const EMAIL_UI = {
  sent: { icon: MailCheck, text: "Email sent", cls: "text-emerald-700" },
  not_set_up: { icon: MailX, text: "Email not sent: email isn't set up", cls: "text-amber-700" },
  failed: { icon: MailX, text: "Email failed", cls: "text-rose-600" },
} as const;

/** One complaint for the office: details, photos, timeline and the next steps. */
export async function ComplaintDetail({ session, id, base }: { session: Session; id: number; base: string }) {
  const canHandle = await can("complaints", "edit");
  const c = await getComplaint(id);
  if (!c || !canSee(session, c)) notFound();
  const [extras, cats, settings, techRows, me, student] = await Promise.all([
    complaintExtras(c.id),
    masterLabels("complaint_category"),
    getSettings(),
    query<{ id: number; name: string; trade: string; phone: string | null; email: string }>("SELECT id, name, trade, phone, email FROM technicians WHERE is_active = 1 ORDER BY name"),
    queryOne<{ mobile: string | null; email: string | null }>("SELECT mobile, email FROM users WHERE id = ?", [session.uid]),
    queryOne<{ photo_v: number | null }>("SELECT IF(photo_path IS NULL, NULL, UNIX_TIMESTAMP(updated_at)) AS photo_v FROM students WHERE id = ?", [c.student_id]),
  ]);
  const techs: Tech[] = techRows.map((t) => ({ ...t, tradeLabel: cats[t.trade] ?? t.trade }));
  const st = COMPLAINT_STATUS[c.status];
  const { icon: Icon, cls } = categoryStyle(c.category);
  const lastForward = [...extras.events].reverse().find((e) => e.status === "assigned");
  // When the email didn't go out, offer to send the same message by email app or WhatsApp
  const needsManual = c.technician && lastForward && lastForward.email_status !== "sent" && ["assigned", "in_progress"].includes(c.status);
  const message = c.technician
    ? techMessage(c, {
        technician: c.technician,
        college: settings.college_name,
        category: cats[c.category] ?? c.category,
        note: lastForward?.note,
        contact: [session.name, me?.mobile, me?.email].filter(Boolean).join(", "),
      })
    : "";

  return (
    <>
      <PageHeader
        title={c.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono font-semibold text-body">{c.ticket_no}</span>
            <Badge tone={st.tone}>{st.label}</Badge>
            {c.priority === "urgent" && (
              <Badge tone="rose">
                <Siren className="mr-0.5 inline size-3" /> Urgent
              </Badge>
            )}
            {c.reopen_count > 0 && <Badge tone="amber">Reopened {c.reopen_count}×</Badge>}
            <span className="text-muted">Raised {ago(c.created_at)} ago</span>
          </span>
        }
        crumbs={[{ label: "Complaints", href: base }, { label: c.ticket_no }]}
      />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(320px,1fr)]">
        <div className="space-y-6">
          <Card className="overflow-hidden">
            <div className="flex items-start gap-4 p-5">
              <span className={cn("grid size-12 shrink-0 place-items-center rounded-2xl", cls)}>
                <Icon className="size-6" />
              </span>
              <div className="min-w-0 flex-1 space-y-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted">{cats[c.category] ?? c.category}</p>
                  {c.description ? <p className="mt-1 whitespace-pre-line text-[15px] leading-relaxed text-body">{c.description}</p> : <p className="mt-1 text-sm text-muted">No details given.</p>}
                </div>
                <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
                  <span className="flex items-center gap-1.5 text-body">
                    <MapPin className="size-4 text-muted" />
                    {c.room_number ? (
                      <>
                        <span className="font-semibold">Room {c.room_number}</span> · {c.block_name}
                      </>
                    ) : (
                      "Common area"
                    )}
                    {c.location_note ? <span className="text-muted"> · {c.location_note}</span> : null}
                  </span>
                  {c.asset_no && (
                    <span className="flex items-center gap-1.5 text-body">
                      <Package className="size-4 text-muted" /> {c.asset_type}
                      {session.role === "admin" ? (
                        <Link href={`/asset/items/${c.asset_id}`} className="rounded-md bg-ink-900 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-saffron-300 hover:bg-ink-700">
                          {c.asset_no}
                        </Link>
                      ) : (
                        <span className="rounded-md bg-ink-900 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-saffron-300">{c.asset_no}</span>
                      )}
                    </span>
                  )}
                </div>
              </div>
            </div>
            {extras.reportPhotos.length > 0 && (
              <div className="border-t border-line/80 px-5 py-4">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Student&apos;s photos</p>
                <PhotoStrip files={extras.reportPhotos} size="lg" />
              </div>
            )}
          </Card>

          {(c.resolution_note || extras.donePhotos.length > 0) && (
            <Card className="overflow-hidden">
              <CardHeader title="Finished work" description={c.resolved_at ? `Marked done ${fmtDT(c.resolved_at)}` : undefined} />
              <div className="space-y-3 p-5">
                {c.resolution_note && <p className="text-[15px] text-body">{c.resolution_note}</p>}
                <PhotoStrip files={extras.donePhotos} size="lg" />
              </div>
            </Card>
          )}

          <Card className="overflow-hidden">
            <CardHeader title="Timeline" description="Every step, newest first" />
            <ol className="divide-y divide-line/80">
              {[...extras.events].reverse().map((e) => {
                const mail = e.email_status ? EMAIL_UI[e.email_status] : null;
                return (
                  <li key={e.id} className="flex gap-4 px-5 py-3.5">
                    <span className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", e.status === "rejected" || e.status === "reopened" ? "bg-rose-500" : e.status === "resolved" || e.status === "closed" ? "bg-emerald-500" : "bg-brand-500")} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <p className={cn("font-semibold", e.status === "reopened" ? "text-rose-600" : "text-ink-900")}>
                          {EVENT_TEXT[e.status] ?? e.status}
                          {e.technician ? `: ${e.technician}` : ""}
                        </p>
                        <p className="text-xs text-muted">{fmtDT(e.created_at)}</p>
                      </div>
                      <p className="text-xs text-muted">{e.by_name ? `by ${e.by_name}${e.by_role ? ` (${ROLE_LABEL[e.by_role]?.label ?? e.by_role})` : ""}` : "Automatic"}</p>
                      {e.note && <p className="mt-1 rounded-xl bg-canvas px-3 py-2 text-sm text-body">{e.note}</p>}
                      {mail && (
                        <p className={cn("mt-1 flex items-center gap-1.5 text-xs font-semibold", mail.cls)}>
                          <mail.icon className="size-3.5" /> {mail.text}
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </Card>
        </div>

        <div className="space-y-6 xl:sticky xl:top-24">
          <Card className="overflow-hidden">
            <CardHeader title="Next step" />
            <div className="p-4">
              {canHandle ? (
                <OfficePanel key={`${c.status}-${c.technician_id}`} id={c.id} status={c.status} techs={techs} category={c.category} technicianId={c.technician_id} />
              ) : (
                <p className="text-sm text-muted">View only. Your role can&apos;t update complaints.</p>
              )}
            </div>
          </Card>

          {c.technician && (
            <Card className="overflow-hidden">
              <CardHeader title="Technician" description={c.assigned_at ? `Sent ${fmtDT(c.assigned_at)}` : undefined} />
              <div className="space-y-3 p-5">
                <div>
                  <p className="font-semibold text-ink-900">{c.technician}</p>
                  <p className="text-sm text-muted">{c.technician_email}</p>
                </div>
                {needsManual && (
                  <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-[13px] text-amber-800">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                    The email didn&apos;t go out. Send the details yourself with one of the buttons below.
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  {c.technician_phone && (
                    <a href={`tel:${c.technician_phone}`} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-canvas px-3 text-sm font-semibold text-body ring-1 ring-line hover:bg-white">
                      <Phone className="size-4" /> Call
                    </a>
                  )}
                  {c.technician_phone && (
                    <a href={waLink(c.technician_phone, message)} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-50 px-3 text-sm font-semibold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100">
                      <MessageCircle className="size-4" /> WhatsApp
                    </a>
                  )}
                  {c.technician_email && (
                    <a
                      href={`mailto:${c.technician_email}?subject=${encodeURIComponent(techSubject(c))}&body=${encodeURIComponent(message)}`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-sky-50 px-3 text-sm font-semibold text-sky-700 ring-1 ring-sky-200 hover:bg-sky-100"
                    >
                      <Mail className="size-4" /> Email app
                    </a>
                  )}
                </div>
              </div>
            </Card>
          )}

          <Card className="overflow-hidden">
            <CardHeader title="Raised by" />
            <div className="flex items-center gap-4 p-5">
              <StudentPhoto id={c.student_id} name={c.student} v={student?.photo_v ?? null} size="lg" />
              <div className="min-w-0">
                {session.role === "admin" ? (
                  <Link href={`/admin/students/${c.student_id}`} className="font-semibold text-ink-900 hover:text-brand-700">
                    {c.student}
                  </Link>
                ) : (
                  <p className="font-semibold text-ink-900">{c.student}</p>
                )}
                <p className="text-sm text-muted">{c.reg_no}</p>
                <a href={`tel:${c.student_mobile}`} className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline">
                  <Phone className="size-3.5" /> {c.student_mobile}
                </a>
              </div>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader title="Progress" />
            <div className="p-5">
              <ComplaintTracker status={c.status} submitted={c.created_at} at={extras.times} technician={c.technician} />
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
