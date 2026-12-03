import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Hourglass,
  ImageIcon,
  Mail,
  MailCheck,
  MailX,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  Send,
  Siren,
  Wrench,
  X,
} from "lucide-react";
import type { Session } from "@/lib/session";
import { query, queryOne } from "@/lib/db";
import { masterLabels } from "@/lib/masters";
import { getSettings } from "@/lib/settings";
import { fmtDT } from "@/lib/leave";
import { waLink } from "@/lib/notify";
import { canSee, complaintExtras, COMPLAINT_STATUS, getComplaint, OPEN_STATUSES, techMessage, techSubject, type ComplaintStatus } from "@/lib/complaints";
import { cn } from "@/lib/utils";
import { ago, categoryStyle, EVENT_TEXT } from "./meta";
import { PhotoStrip } from "./photos";
import { EVENT_ICON, STEP_OF, STEPS } from "./steps";
import { CommentBox, OfficePanel, type Tech } from "./office-panel";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge, ROLE_LABEL } from "@/components/ui/badge";
import { StudentPhoto } from "@/components/student-photo";
import { can } from "@/lib/rbac";

const EMAIL_UI = {
  sent: { icon: MailCheck, text: "Email sent", cls: "text-emerald-700" },
  not_set_up: { icon: MailX, text: "Email not sent: email isn't set up", cls: "text-amber-700" },
  failed: { icon: MailX, text: "Email failed", cls: "text-rose-600" },
} as const;

/** Header colour for each status. */
const HERO: Record<ComplaintStatus, string> = {
  submitted: "from-sky-500 via-blue-600 to-ink-900",
  in_review: "from-violet-500 via-violet-700 to-ink-900",
  assigned: "from-amber-500 via-orange-600 to-ink-900",
  in_progress: "from-orange-500 via-orange-700 to-ink-900",
  resolved: "from-emerald-500 via-emerald-600 to-teal-800",
  closed: "from-brand-500 via-brand-700 to-ink-900",
  rejected: "from-rose-500 via-rose-600 to-ink-900",
  cancelled: "from-stone-400 via-stone-500 to-ink-800",
};

/** "2 days", "5 hours" between two times. */
function took(from: string, to: string) {
  const h = Math.max(0, (new Date(to.replace(" ", "T")).getTime() - new Date(from.replace(" ", "T")).getTime()) / 3_600_000);
  if (h < 1) return "under an hour";
  if (h < 24) return `${Math.round(h)} hour${Math.round(h) === 1 ? "" : "s"}`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? "" : "s"}`;
}

const agoText = (d: string) => (ago(d) === "just now" ? "just now" : `${ago(d)} ago`);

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
  const category = cats[c.category] ?? c.category;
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

  const fwdMail = lastForward?.email_status ? EMAIL_UI[lastForward.email_status] : null;
  const step = STEP_OF[c.status];
  const stopped = step < 0;
  const isOpen = OPEN_STATUSES.includes(c.status);
  const done = c.status === "resolved" || c.status === "closed";
  const autoClose = Math.max(1, Number(settings.complaint_autoclose_days) || 3);
  const headline: Record<ComplaintStatus, string> = {
    submitted: "New: not looked at yet",
    in_review: "Seen: no technician yet",
    assigned: c.technician ? `With ${c.technician}` : "Sent to a technician",
    in_progress: "Work started",
    resolved: "Done: waiting for the student to confirm",
    closed: `Closed${c.resolved_at ? `: fixed in ${took(c.created_at, c.resolved_at)}` : ""}`,
    rejected: "Rejected",
    cancelled: "Cancelled by the student",
  };
  /** What happens next, for complaints still moving. */
  const next: Partial<Record<ComplaintStatus, string>> = {
    submitted: "Mark it as seen, or forward it straight to a technician",
    in_review: "Forward it to a technician who can fix it",
    assigned: "The technician will come; mark it when work starts",
    in_progress: "When the work is finished, mark it as done with a photo",
    resolved: `The student confirms it's fixed; it closes by itself after ${autoClose} day${autoClose === 1 ? "" : "s"} without an answer`,
  };
  const stepTimes = [c.created_at, extras.times.seen, extras.times.assigned, extras.times.started, extras.times.resolved];
  const timeline = [...extras.events].reverse();
  const trade = techs.find((t) => t.id === c.technician_id)?.tradeLabel;

  // Details, two to a row on wider screens
  const details: { icon: React.ComponentType<{ className?: string }>; label: string; value: React.ReactNode }[] = [
    {
      icon: MapPin,
      label: "Where",
      value: (
        <>
          {c.room_number ? (
            <>
              <span className="font-semibold">Room {c.room_number}</span>
              {c.block_name ? ` · ${c.block_name}` : ""}
            </>
          ) : (
            "Common area"
          )}
          {c.location_note ? <span className="text-muted"> · {c.location_note}</span> : null}
        </>
      ),
    },
    ...(c.asset_no
      ? [
          {
            icon: Package,
            label: "Item",
            value: (
              <span className="flex flex-wrap items-center gap-2">
                <span>{c.asset_type}</span>
                {session.role === "admin" ? (
                  <Link href={`/asset/items/${c.asset_id}`} className="rounded-md bg-ink-900 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-saffron-300 hover:bg-ink-700">
                    {c.asset_no}
                  </Link>
                ) : (
                  <span className="rounded-md bg-ink-900 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-saffron-300">{c.asset_no}</span>
                )}
              </span>
            ),
          },
        ]
      : []),
    { icon: Icon, label: "Kind", value: category },
    {
      icon: CalendarDays,
      label: "Raised",
      value: (
        <>
          {fmtDT(c.created_at)} <span className="text-muted">· {agoText(c.created_at)}</span>
        </>
      ),
    },
    {
      icon: Clock,
      label: "Last update",
      value: (
        <>
          {fmtDT(c.updated_at)} <span className="text-muted">· {agoText(c.updated_at)}</span>
        </>
      ),
    },
  ];

  return (
    <>
      <nav className="mb-4 flex flex-wrap items-center gap-1 text-xs font-semibold text-muted">
        <Link href={base} className="rounded-full bg-white px-2.5 py-1 text-brand-700 shadow-sm ring-1 ring-line transition hover:ring-brand-200">
          Complaints
        </Link>
        <ChevronRight className="size-3" />
        <span className="px-1 font-mono text-body">{c.ticket_no}</span>
      </nav>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:grid-rows-[auto_auto_1fr] xl:grid-cols-[minmax(0,1fr)_22rem]">
        {/* Header */}
        <section
          className={cn(
            "relative min-w-0 overflow-clip rounded-[22px] bg-gradient-to-br p-5 text-white shadow-[0_24px_48px_-24px] shadow-ink-900/50 sm:p-6 lg:col-start-1 lg:row-start-1",
            HERO[c.status]
          )}
        >
          <div className="grain absolute inset-0 opacity-60" aria-hidden />
          <div className="absolute -right-10 -top-10 size-40 rounded-full bg-white/10 blur-2xl" aria-hidden />
          <div className="relative flex items-start gap-4">
            <span className="grid size-14 shrink-0 place-items-center rounded-[20px] bg-white/15 ring-1 ring-white/25">
              <Icon className="size-7" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-mono text-[12px] font-semibold text-white/70">{c.ticket_no}</p>
              <h1 className="break-words font-display text-[1.5rem] font-semibold leading-snug sm:text-[1.75rem]">{c.title}</h1>
            </div>
          </div>
          <div className="relative mt-3 flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-ink-900">{st.label}</span>
            <span className="rounded-full bg-black/15 px-2.5 py-1 text-[11px] font-semibold ring-1 ring-white/15">{category}</span>
            {c.priority === "urgent" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-500 px-2.5 py-1 text-[11px] font-bold ring-1 ring-white/20">
                <Siren className="size-3" /> Urgent
              </span>
            )}
            {c.reopen_count > 0 && <span className="rounded-full bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-ink-950">Reopened {c.reopen_count}×</span>}
            <span className="px-1 text-[12px] text-white/70">Raised {agoText(c.created_at)}</span>
          </div>

          <div className="relative mt-4 rounded-2xl bg-white/12 p-3.5 ring-1 ring-white/15">
            <p className="flex items-center gap-2 text-[14px] font-semibold">
              {done ? <CheckCircle2 className="size-4 shrink-0" /> : stopped ? <X className="size-4 shrink-0" /> : <Hourglass className="size-4 shrink-0 text-saffron-300" />}
              {headline[c.status]}
            </p>
            {!stopped && (
              <>
                <div className="mt-3 grid grid-cols-5 gap-1">
                  {STEPS.map((s, i) => (
                    <span key={s} className={cn("h-1.5 rounded-full", i < step || c.status === "closed" ? "bg-white" : i === step ? "bg-saffron-300" : "bg-white/20")} />
                  ))}
                </div>
                <div className="mt-1.5 grid grid-cols-5 gap-1 text-center">
                  {STEPS.map((s, i) => {
                    const t = stepTimes[i];
                    return (
                      <span key={s} className="min-w-0">
                        <span className={cn("block truncate text-[9.5px] font-bold uppercase tracking-wide", i <= step ? "text-white" : "text-white/45")}>{s}</span>
                        <span className="block truncate text-[10.5px] text-white/60">{i <= step ? (t ? agoText(t) : "skipped") : " "}</span>
                      </span>
                    );
                  })}
                </div>
              </>
            )}
            {next[c.status] && <p className="mt-2.5 border-t border-white/15 pt-2.5 text-[12.5px] text-white/80">Next: {next[c.status]}</p>}
          </div>
        </section>

        {/* Details and the student's photos */}
        <Card className="min-w-0 overflow-hidden lg:col-start-1 lg:row-start-2">
          <CardHeader title="Details" />
          {c.description ? (
            <p className="whitespace-pre-line break-words border-b border-line/80 px-5 py-4 text-[15px] leading-relaxed text-body">{c.description}</p>
          ) : (
            <p className="border-b border-line/80 px-5 py-4 text-sm text-muted">No details given.</p>
          )}
          <dl className="grid gap-px bg-line/70 sm:grid-cols-2">
            {details.map((d, i) => (
              <div key={d.label} className={cn("flex min-w-0 items-start gap-3 bg-white px-5 py-3.5", i === details.length - 1 && details.length % 2 === 1 && "sm:col-span-2")}>
                <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-canvas text-muted ring-1 ring-line">
                  <d.icon className="size-4" />
                </span>
                <div className="min-w-0">
                  <dt className="text-[11px] font-bold uppercase tracking-wider text-muted">{d.label}</dt>
                  <dd className="mt-0.5 break-words text-sm font-medium text-body">{d.value}</dd>
                </div>
              </div>
            ))}
          </dl>
          {extras.reportPhotos.length > 0 && (
            <div className="border-t border-line/80 px-5 py-4">
              <p className="mb-2.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                <ImageIcon className="size-3.5" /> Student&apos;s photos · {extras.reportPhotos.length}
              </p>
              <PhotoStrip files={extras.reportPhotos} size="lg" />
            </div>
          )}
        </Card>

        {/* Side: next step, people */}
        <aside className="min-w-0 space-y-6 lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:self-start [@media(min-height:820px)]:lg:sticky [@media(min-height:820px)]:lg:top-24">
          <Card className={cn("overflow-hidden", canHandle && isOpen && "ring-2 ring-brand-100")}>
            <CardHeader title="Next step" />
            <div className="p-4">
              {canHandle ? (
                <OfficePanel key={`${c.status}-${c.technician_id}`} id={c.id} status={c.status} techs={techs} category={c.category} technicianId={c.technician_id} />
              ) : (
                <p className="rounded-xl bg-canvas px-4 py-3 text-sm text-muted">View only. Your role can&apos;t update complaints.</p>
              )}
            </div>
          </Card>

          {canHandle && (
            <Card className="overflow-hidden">
              <CardHeader title="Add a comment" description="Without changing the status" />
              <div className="p-4">
                <CommentBox key={`comment-${c.id}`} id={c.id} />
              </div>
            </Card>
          )}

          <Card className="overflow-hidden">
            <CardHeader title="Raised by" />
            <div className="flex items-center gap-4 p-5">
              <StudentPhoto id={c.student_id} name={c.student} v={student?.photo_v ?? null} size="lg" />
              <div className="min-w-0">
                {session.role === "admin" ? (
                  <Link href={`/admin/students/${c.student_id}`} className="block truncate font-semibold text-ink-900 hover:text-brand-700">
                    {c.student}
                  </Link>
                ) : (
                  <p className="truncate font-semibold text-ink-900">{c.student}</p>
                )}
                <p className="truncate text-sm text-muted">
                  {c.reg_no}
                  {c.room_number ? ` · Room ${c.room_number}` : ""}
                </p>
              </div>
            </div>
            <div className="border-t border-line/80 px-5 py-3">
              <a href={`tel:${c.student_mobile}`} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand-50 px-3 text-sm font-semibold text-brand-700 ring-1 ring-brand-100 transition hover:bg-brand-100">
                <Phone className="size-4" /> Call {c.student_mobile}
              </a>
            </div>
          </Card>

          {c.technician ? (
            <Card className="overflow-hidden">
              <CardHeader title="Technician" description={c.assigned_at ? `Sent ${fmtDT(c.assigned_at)}` : undefined} />
              <div className="space-y-4 p-5">
                <div className="flex items-center gap-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-amber-100 text-amber-700">
                    <Wrench className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-ink-900">{c.technician}</p>
                    {trade && <p className="truncate text-xs text-muted">{trade}</p>}
                  </div>
                </div>
                {(c.technician_phone || c.technician_email) && (
                  <div className="space-y-1.5 text-sm">
                    {c.technician_phone && (
                      <a href={`tel:${c.technician_phone}`} className="flex min-w-0 items-center gap-2 font-semibold text-brand-700 hover:underline">
                        <Phone className="size-4 shrink-0" /> <span className="truncate">{c.technician_phone}</span>
                      </a>
                    )}
                    {c.technician_email && (
                      <a href={`mailto:${c.technician_email}`} className="flex min-w-0 items-center gap-2 text-body hover:text-brand-700 hover:underline">
                        <Mail className="size-4 shrink-0 text-muted" /> <span className="truncate">{c.technician_email}</span>
                      </a>
                    )}
                  </div>
                )}

                {lastForward && (
                  <div className="rounded-xl bg-canvas px-3.5 py-3 text-[13px] ring-1 ring-line/70">
                    <p className="flex items-center gap-1.5 font-semibold text-body">
                      <Send className="size-3.5 shrink-0 text-muted" /> Forwarded {agoText(lastForward.created_at)}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {fmtDT(lastForward.created_at)}
                      {lastForward.by_name ? ` · by ${lastForward.by_name}` : ""}
                    </p>
                    {fwdMail && (
                      <p className={cn("mt-1.5 flex items-center gap-1.5 text-xs font-semibold", fwdMail.cls)}>
                        <fwdMail.icon className="size-3.5 shrink-0" /> {fwdMail.text}
                      </p>
                    )}
                    {lastForward.note && <p className="mt-1.5 break-words border-t border-line/70 pt-1.5 text-body">&ldquo;{lastForward.note}&rdquo;</p>}
                  </div>
                )}

                {needsManual && (
                  <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-[13px] text-amber-800 ring-1 ring-amber-100">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                    The email didn&apos;t go out. Send the details yourself with one of the buttons below.
                  </p>
                )}
                {(c.technician_phone || c.technician_email) && (
                  <div>
                    <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted">Send the details</p>
                    <div className="flex flex-wrap gap-2">
                      {c.technician_phone && (
                        <a
                          href={waLink(c.technician_phone, message)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-50 px-3 text-sm font-semibold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100"
                        >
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
                )}
              </div>
            </Card>
          ) : (
            isOpen && (
              <Card className="flex items-center gap-3 p-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-canvas text-ink-300 ring-1 ring-line">
                  <Wrench className="size-[18px]" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-body">No technician yet</p>
                  <p className="text-xs text-muted">{techs.length ? `${techs.length} technician${techs.length === 1 ? "" : "s"} can be chosen when you forward it.` : "No technicians have been added yet."}</p>
                </div>
              </Card>
            )
          )}
        </aside>

        {/* Finished work and timeline */}
        <div className="min-w-0 space-y-6 lg:col-start-1 lg:row-start-3">
          {(c.resolution_note || extras.donePhotos.length > 0) && (
            <Card className="overflow-hidden">
              <CardHeader title="Finished work" description={c.resolved_at ? `Marked done ${fmtDT(c.resolved_at)}` : undefined} />
              <div className="space-y-3 p-5">
                {c.resolution_note && (
                  <p className="flex items-start gap-2.5 text-[15px] text-body">
                    <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-700">
                      <Check className="size-4" />
                    </span>
                    <span className="min-w-0 break-words pt-1">{c.resolution_note}</span>
                  </p>
                )}
                <PhotoStrip files={extras.donePhotos} size="lg" />
              </div>
            </Card>
          )}

          <Card className="overflow-hidden">
            <CardHeader title="Timeline" description="Every step, newest first" />
            <ol className="p-5">
              {next[c.status] && (
                <li className="relative flex gap-3 pb-5">
                  <span className="absolute left-[17px] top-9 h-[calc(100%-30px)] w-0.5 rounded-full bg-line" aria-hidden />
                  <span className="relative z-[1] grid size-9 shrink-0 place-items-center rounded-full bg-saffron-300 text-ink-950 ring-4 ring-saffron-100">
                    <Hourglass className="size-4" />
                  </span>
                  <div className="min-w-0 pt-1.5">
                    <p className="text-sm font-semibold text-body">Next</p>
                    <p className="text-[13px] text-muted">{next[c.status]}</p>
                  </div>
                </li>
              )}
              {timeline.map((e, i) => {
                const m = EVENT_ICON[e.status] ?? EVENT_ICON.submitted;
                const EIcon = m.icon;
                const mail = e.email_status ? EMAIL_UI[e.email_status] : null;
                return (
                  <li key={e.id} className="relative flex gap-3 pb-5 last:pb-0">
                    {i < timeline.length - 1 && <span className="absolute left-[17px] top-9 h-[calc(100%-30px)] w-0.5 rounded-full bg-brand-100" aria-hidden />}
                    <span className={cn("relative z-[1] grid size-9 shrink-0 place-items-center rounded-full", m.cls)}>
                      <EIcon className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1 pt-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <p className={cn("min-w-0 break-words text-sm font-semibold", e.status === "rejected" || e.status === "reopened" ? "text-rose-600" : "text-ink-900")}>
                          {EVENT_TEXT[e.status] ?? e.status}
                          {e.technician ? `: ${e.technician}` : ""}
                        </p>
                        <p className="shrink-0 text-[11.5px] text-muted">{agoText(e.created_at)}</p>
                      </div>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted">
                        <span>{fmtDT(e.created_at)}</span>
                        <span aria-hidden>·</span>
                        {e.by_name ? (
                          <>
                            <span>by {e.by_name}</span>
                            {e.by_role && (
                              <Badge tone={ROLE_LABEL[e.by_role]?.tone ?? "slate"}>
                                {ROLE_LABEL[e.by_role]?.label ?? e.by_role}
                              </Badge>
                            )}
                          </>
                        ) : (
                          <span>Automatic</span>
                        )}
                      </p>
                      {e.note && (
                        <p
                          className={cn(
                            "mt-1.5 whitespace-pre-line break-words rounded-xl px-3 py-2 text-[13px] text-body ring-1",
                            e.status === "staff_note" ? "bg-amber-50 ring-amber-200" : e.status === "comment" ? "bg-sky-50 ring-sky-100" : "bg-canvas ring-line/70"
                          )}
                        >
                          {e.note}
                        </p>
                      )}
                      {e.status === "staff_note" && <p className="mt-1 text-[11px] font-semibold text-amber-700">Only the office and wardens can see this</p>}
                      {mail && (
                        <p className={cn("mt-1.5 flex items-center gap-1.5 text-xs font-semibold", mail.cls)}>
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
      </div>
    </>
  );
}
