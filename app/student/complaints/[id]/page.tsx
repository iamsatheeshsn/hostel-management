import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CheckCircle2, MapPin, Package, Siren } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { masterLabels } from "@/lib/masters";
import { getSettings } from "@/lib/settings";
import { fmtDT } from "@/lib/leave";
import { complaintExtras, COMPLAINT_STATUS, getComplaint } from "@/lib/complaints";
import { cn } from "@/lib/utils";
import { categoryStyle, EVENT_TEXT } from "@/components/complaints/meta";
import { PhotoStrip } from "@/components/complaints/photos";
import { ComplaintTracker } from "@/components/complaints/tracker";
import { AppCard, SectionLabel } from "@/components/student/ui";
import { CancelComplaint, ConfirmFix } from "./respond";

export const metadata: Metadata = { title: "Complaint" };

export default async function StudentComplaint({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> }) {
  const session = await requireRole("student");
  const c = await getComplaint(Number((await params).id));
  if (!c || c.student_user_id !== session.uid) notFound();
  const [extras, cats, settings] = await Promise.all([complaintExtras(c.id), masterLabels("complaint_category"), getSettings()]);
  const st = COMPLAINT_STATUS[c.status];
  const { icon: Icon } = categoryStyle(c.category);
  const isNew = (await searchParams).new === "1";
  // Students see what happened, not internal email details
  const timeline = extras.events.filter((e) => e.status !== "submitted").reverse();

  return (
    <div className="space-y-5 pt-2">
      {isNew && (
        <p className="flex items-center gap-2 rounded-[20px] bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-100">
          <CheckCircle2 className="size-5 shrink-0" /> Sent! The warden has been told. You&apos;ll get an alert at each step.
        </p>
      )}

      <AppCard className="overflow-hidden">
        <div className="relative overflow-clip bg-gradient-to-br from-brand-500 to-brand-800 p-5 text-white">
          <div className="grain absolute inset-0 opacity-60" aria-hidden />
          <div className="relative flex items-start gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/20">
              <Icon className="size-6" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-mono text-[12px] font-semibold text-white/70">{c.ticket_no}</p>
              <h1 className="font-display text-xl font-semibold leading-snug">{c.title}</h1>
              <p className="mt-0.5 text-[13px] text-white/75">
                {cats[c.category] ?? c.category} · {fmtDT(c.created_at)}
              </p>
            </div>
          </div>
          <div className="relative mt-3 flex flex-wrap gap-1.5">
            <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-brand-700">{st.student}</span>
            {c.priority === "urgent" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-500 px-2.5 py-1 text-[11px] font-bold">
                <Siren className="size-3" /> Urgent
              </span>
            )}
            {c.reopen_count > 0 && <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold">Reopened {c.reopen_count}×</span>}
          </div>
        </div>
        <div className="space-y-3 p-5">
          {c.description && <p className="text-[15px] leading-relaxed text-body">{c.description}</p>}
          <p className="flex items-center gap-2 text-sm text-muted">
            <MapPin className="size-4 shrink-0" />
            {c.room_number ? `Room ${c.room_number} · ${c.block_name}` : "Common area"}
            {c.location_note ? ` · ${c.location_note}` : ""}
          </p>
          {c.asset_no && (
            <p className="flex items-center gap-2 text-sm text-muted">
              <Package className="size-4 shrink-0" /> {c.asset_type} <span className="rounded-md bg-ink-900 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-saffron-300">{c.asset_no}</span>
            </p>
          )}
          <PhotoStrip files={extras.reportPhotos} />
          {(c.status === "submitted" || c.status === "in_review") && (
            <div className="pt-1">
              <CancelComplaint id={c.id} />
            </div>
          )}
        </div>
      </AppCard>

      {c.status === "resolved" && (
        <section>
          <SectionLabel>Is it fixed?</SectionLabel>
          <AppCard className="space-y-4 p-5">
            {c.resolution_note && (
              <div>
                <p className="text-[12px] font-bold uppercase tracking-wider text-muted">What was done</p>
                <p className="mt-1 text-[15px] text-body">{c.resolution_note}</p>
              </div>
            )}
            <PhotoStrip files={extras.donePhotos} size="lg" />
            <ConfirmFix id={c.id} autoCloseDays={Number(settings.complaint_autoclose_days) || 3} />
          </AppCard>
        </section>
      )}

      {c.status === "closed" && (c.resolution_note || extras.donePhotos.length > 0) && (
        <section>
          <SectionLabel>Finished work</SectionLabel>
          <AppCard className="space-y-3 p-5">
            {c.resolution_note && <p className="text-[15px] text-body">{c.resolution_note}</p>}
            <PhotoStrip files={extras.donePhotos} size="lg" />
          </AppCard>
        </section>
      )}

      <section>
        <SectionLabel>Progress</SectionLabel>
        <AppCard className="p-5">
          <ComplaintTracker status={c.status} submitted={c.created_at} at={extras.times} technician={c.technician} />
        </AppCard>
      </section>

      {timeline.length > 0 && (
        <section>
          <SectionLabel>Updates</SectionLabel>
          <AppCard className="divide-y divide-line/70 overflow-hidden">
            {timeline.map((e) => (
              <div key={e.id} className="px-4 py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <p className={cn("text-sm font-semibold", e.status === "rejected" || e.status === "reopened" ? "text-rose-600" : "text-body")}>
                    {EVENT_TEXT[e.status] ?? e.status}
                    {e.status === "assigned" && e.technician ? `: ${e.technician}` : ""}
                  </p>
                  <p className="shrink-0 text-xs text-muted">{fmtDT(e.created_at)}</p>
                </div>
                {e.note && <p className="mt-0.5 text-[13px] text-muted">{e.note}</p>}
              </div>
            ))}
          </AppCard>
        </section>
      )}
    </div>
  );
}
