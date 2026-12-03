import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ClipboardCheck,
  Eye,
  Hammer,
  Hourglass,
  MapPin,
  MessageSquareText,
  Package,
  RotateCcw,
  Send,
  Siren,
  ThumbsUp,
  Wrench,
  X,
} from "lucide-react";
import { requireRole } from "@/lib/auth";
import { masterLabels } from "@/lib/masters";
import { getSettings } from "@/lib/settings";
import { fmtDT } from "@/lib/leave";
import { complaintExtras, COMPLAINT_STATUS, getComplaint } from "@/lib/complaints";
import { cn } from "@/lib/utils";
import { ago, categoryStyle, EVENT_TEXT } from "@/components/complaints/meta";
import { PhotoStrip } from "@/components/complaints/photos";
import { AppCard, SectionLabel } from "@/components/student/ui";
import { CancelComplaint, ConfirmFix } from "./respond";

export const metadata: Metadata = { title: "Complaint" };

const STEPS = ["Sent", "Seen", "Assigned", "Working", "Fixed"];
const STEP_OF: Record<string, number> = { submitted: 0, in_review: 1, assigned: 2, in_progress: 3, resolved: 4, closed: 5 };

const EVENT_ICON: Record<string, { icon: React.ComponentType<{ className?: string }>; cls: string }> = {
  submitted: { icon: Send, cls: "bg-sky-100 text-sky-700" },
  in_review: { icon: Eye, cls: "bg-brand-100 text-brand-700" },
  assigned: { icon: ClipboardCheck, cls: "bg-amber-100 text-amber-700" },
  in_progress: { icon: Hammer, cls: "bg-orange-100 text-orange-700" },
  resolved: { icon: Check, cls: "bg-emerald-100 text-emerald-700" },
  closed: { icon: ThumbsUp, cls: "bg-emerald-600 text-white" },
  rejected: { icon: X, cls: "bg-rose-100 text-rose-600" },
  cancelled: { icon: X, cls: "bg-stone-200 text-stone-600" },
  reopened: { icon: RotateCcw, cls: "bg-rose-100 text-rose-600" },
  comment: { icon: MessageSquareText, cls: "bg-sky-100 text-sky-700" },
};

/** What happens next, for complaints still moving. */
const NEXT: Record<string, string> = {
  submitted: "The warden will look at it soon",
  in_review: "The warden will send someone to fix it",
  assigned: "The technician will come and start work",
  in_progress: "Waiting for the work to finish",
  resolved: "Tell us whether it is fixed",
};

function took(from: string, to: string) {
  const h = Math.max(0, (new Date(to.replace(" ", "T")).getTime() - new Date(from.replace(" ", "T")).getTime()) / 3_600_000);
  if (h < 1) return "under an hour";
  if (h < 24) return `${Math.round(h)} hour${Math.round(h) === 1 ? "" : "s"}`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? "" : "s"}`;
}

export default async function StudentComplaint({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> }) {
  const session = await requireRole("student");
  const c = await getComplaint(Number((await params).id));
  if (!c || c.student_user_id !== session.uid) notFound();
  const [extras, cats, settings] = await Promise.all([complaintExtras(c.id), masterLabels("complaint_category"), getSettings()]);
  const st = COMPLAINT_STATUS[c.status];
  const { icon: Icon } = categoryStyle(c.category);
  const isNew = (await searchParams).new === "1";
  const step = STEP_OF[c.status] ?? -1;
  const stopped = c.status === "rejected" || c.status === "cancelled";
  const done = c.status === "resolved" || c.status === "closed";

  const hero = stopped
    ? c.status === "rejected"
      ? "from-rose-500 via-rose-600 to-ink-900"
      : "from-stone-400 via-stone-500 to-ink-800"
    : done
      ? "from-emerald-500 via-emerald-600 to-teal-800"
      : "from-brand-500 via-brand-700 to-ink-900";
  const headline =
    c.status === "closed"
      ? `Fixed${c.resolved_at ? ` in ${took(c.created_at, c.resolved_at)}` : ""}`
      : c.status === "resolved"
        ? "Marked as done: is it fixed?"
        : c.status === "rejected"
          ? "Not accepted by the office"
          : c.status === "cancelled"
            ? "You cancelled this complaint"
            : st.student;
  // Everything that happened, newest first
  const timeline = [...extras.events].filter((e) => e.status !== "staff_note").reverse();

  return (
    <div className="space-y-5 pt-2">
      <Link href="/student/complaints" className="-ml-1 inline-flex items-center gap-0.5 text-[15px] font-semibold text-brand-600 transition active:opacity-60">
        <ChevronLeft className="size-5" /> Complaints
      </Link>

      {isNew && (
        <p className="flex items-center gap-2 rounded-[20px] bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-100">
          <CheckCircle2 className="size-5 shrink-0" /> Sent! The warden has been told. You&apos;ll get an alert at each step.
        </p>
      )}

      {/* Header */}
      <section className={cn("relative overflow-clip rounded-[28px] bg-gradient-to-br p-5 text-white shadow-[0_24px_48px_-22px] shadow-ink-900/50", hero)}>
        <div className="grain absolute inset-0 opacity-60" aria-hidden />
        <div className="absolute -right-10 -top-10 size-36 rounded-full bg-white/10 blur-2xl" aria-hidden />
        <div className="relative flex items-start gap-3.5">
          <span className="grid size-14 shrink-0 place-items-center rounded-[20px] bg-white/15 ring-1 ring-white/25">
            <Icon className="size-7" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="num font-mono text-[12px] font-semibold text-white/65">{c.ticket_no}</p>
            <h1 className="font-display text-[1.35rem] font-semibold leading-snug">{c.title}</h1>
          </div>
        </div>
        <div className="relative mt-3 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-black/15 px-2.5 py-1 text-[11px] font-semibold ring-1 ring-white/15">{cats[c.category] ?? c.category}</span>
          {c.priority === "urgent" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-500 px-2.5 py-1 text-[11px] font-bold">
              <Siren className="size-3" /> Urgent
            </span>
          )}
          {c.reopen_count > 0 && <span className="rounded-full bg-black/15 px-2.5 py-1 text-[11px] font-semibold ring-1 ring-white/15">Reopened {c.reopen_count}×</span>}
        </div>

        <div className="relative mt-4 rounded-2xl bg-white/12 p-3 ring-1 ring-white/15">
          <p className="flex items-center gap-2 text-[14px] font-semibold">
            {done ? <CheckCircle2 className="size-4 shrink-0" /> : stopped ? <X className="size-4 shrink-0" /> : <Hourglass className="size-4 shrink-0 text-saffron-300" />}
            {headline}
          </p>
          {!stopped && (
            <>
              <div className="mt-2.5 grid grid-cols-5 gap-1">
                {STEPS.map((s, i) => (
                  <span key={s} className={cn("h-1.5 rounded-full", i < step || c.status === "closed" ? "bg-white" : i === step ? "bg-saffron-300" : "bg-white/20")} />
                ))}
              </div>
              <div className="mt-1 grid grid-cols-5 gap-1 text-center text-[9.5px] font-bold uppercase tracking-wide">
                {STEPS.map((s, i) => (
                  <span key={s} className={cn("truncate", i <= step ? "text-white" : "text-white/45")}>
                    {s}
                  </span>
                ))}
              </div>
            </>
          )}
          {NEXT[c.status] && <p className="mt-2 text-[12px] text-white/75">Next: {NEXT[c.status]}</p>}
        </div>
      </section>

      {/* Is it fixed? */}
      {c.status === "resolved" && (
        <section>
          <SectionLabel>Is it fixed?</SectionLabel>
          <AppCard className="space-y-4 p-5 ring-2 ring-emerald-200">
            {c.resolution_note && (
              <div className="rounded-2xl bg-emerald-50 px-4 py-3 ring-1 ring-emerald-100">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">What was done</p>
                <p className="mt-1 text-[15px] text-body">{c.resolution_note}</p>
              </div>
            )}
            <PhotoStrip files={extras.donePhotos} size="lg" />
            <ConfirmFix id={c.id} autoCloseDays={Number(settings.complaint_autoclose_days) || 3} />
          </AppCard>
        </section>
      )}

      {/* Finished work */}
      {c.status === "closed" && (c.resolution_note || extras.donePhotos.length > 0) && (
        <section>
          <SectionLabel>Finished work</SectionLabel>
          <AppCard className="space-y-3 p-4">
            {c.resolution_note && (
              <p className="flex items-start gap-2.5 text-[15px] text-body">
                <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-700">
                  <Check className="size-4" />
                </span>
                <span className="pt-1">{c.resolution_note}</span>
              </p>
            )}
            <PhotoStrip files={extras.donePhotos} size="lg" />
          </AppCard>
        </section>
      )}

      {/* Details */}
      <section>
        <SectionLabel>Details</SectionLabel>
        <AppCard className="overflow-hidden">
          {c.description && <p className="border-b border-line/70 px-4 py-3.5 text-[15px] leading-relaxed text-body">{c.description}</p>}
          <dl className="divide-y divide-line/70 text-[13.5px]">
            <div className="flex items-start gap-3 px-4 py-3">
              <MapPin className="mt-0.5 size-4 shrink-0 text-muted" />
              <dt className="w-16 shrink-0 text-muted">Where</dt>
              <dd className="min-w-0 flex-1 text-right font-medium text-body">
                {c.room_number ? `Room ${c.room_number} · ${c.block_name}` : "Common area"}
                {c.location_note ? ` · ${c.location_note}` : ""}
              </dd>
            </div>
            {c.asset_no && (
              <div className="flex items-center gap-3 px-4 py-3">
                <Package className="size-4 shrink-0 text-muted" />
                <dt className="w-16 shrink-0 text-muted">Item</dt>
                <dd className="flex min-w-0 flex-1 items-center justify-end gap-2 font-medium text-body">
                  <span className="truncate">{c.asset_type}</span>
                  <span className="shrink-0 rounded-md bg-ink-900 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-saffron-300">{c.asset_no}</span>
                </dd>
              </div>
            )}
            <div className="flex items-center gap-3 px-4 py-3">
              <CalendarDays className="size-4 shrink-0 text-muted" />
              <dt className="w-16 shrink-0 text-muted">Raised</dt>
              <dd className="min-w-0 flex-1 text-right font-medium text-body">{fmtDT(c.created_at)}</dd>
            </div>
            {c.technician && (
              <div className="flex items-center gap-3 px-4 py-3">
                <Wrench className="size-4 shrink-0 text-muted" />
                <dt className="shrink-0 text-muted">{c.status === "closed" ? "Fixed by" : "Technician"}</dt>
                <dd className="min-w-0 flex-1 truncate text-right font-medium text-body">{c.technician}</dd>
              </div>
            )}
          </dl>
          {extras.reportPhotos.length > 0 && (
            <div className="border-t border-line/70 px-4 py-3">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted">Your photos</p>
              <PhotoStrip files={extras.reportPhotos} />
            </div>
          )}
        </AppCard>
      </section>

      {/* Timeline */}
      <section>
        <SectionLabel>Timeline</SectionLabel>
        <AppCard className="p-4">
          <ol>
            {NEXT[c.status] && (
              <li className="relative flex gap-3 pb-4">
                <span className="absolute left-[17px] top-9 h-[calc(100%-30px)] w-0.5 rounded-full bg-line" aria-hidden />
                <span className="relative z-[1] grid size-9 shrink-0 place-items-center rounded-full bg-saffron-300 text-ink-950 ring-4 ring-saffron-100">
                  <Hourglass className="size-4" />
                </span>
                <div className="min-w-0 pt-1.5">
                  <p className="text-sm font-semibold text-body">Next</p>
                  <p className="text-[12.5px] text-muted">{NEXT[c.status]}</p>
                </div>
              </li>
            )}
            {timeline.map((e, i) => {
              const m = EVENT_ICON[e.status] ?? EVENT_ICON.submitted;
              const EIcon = m.icon;
              return (
                <li key={e.id} className="relative flex gap-3 pb-4 last:pb-0">
                  {i < timeline.length - 1 && <span className="absolute left-[17px] top-9 h-[calc(100%-30px)] w-0.5 rounded-full bg-brand-200" aria-hidden />}
                  <span className={cn("relative z-[1] grid size-9 shrink-0 place-items-center rounded-full", m.cls)}>
                    <EIcon className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1 pt-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className={cn("text-sm font-semibold", e.status === "rejected" || e.status === "reopened" ? "text-rose-600" : "text-body")}>
                        {e.status === "submitted" ? "You raised the complaint" : e.status === "comment" ? `Message from ${e.by_role === "warden" ? "the warden" : "the hostel office"}` : EVENT_TEXT[e.status] ?? e.status}
                        {e.status === "assigned" && e.technician ? `: ${e.technician}` : ""}
                      </p>
                      <p className="shrink-0 text-[11px] text-muted">{ago(e.created_at)} ago</p>
                    </div>
                    <p className="text-[11.5px] text-muted">{fmtDT(e.created_at)}</p>
                    {e.note && <p className="mt-1.5 rounded-xl bg-canvas px-3 py-2 text-[13px] text-body ring-1 ring-line/70">{e.note}</p>}
                  </div>
                </li>
              );
            })}
          </ol>
        </AppCard>
      </section>

      {(c.status === "submitted" || c.status === "in_review") && (
        <div className="flex flex-col items-center gap-2 pb-2">
          <CancelComplaint id={c.id} />
          <p className="text-center text-[11.5px] text-muted">You can cancel until a technician is sent.</p>
        </div>
      )}
    </div>
  );
}
