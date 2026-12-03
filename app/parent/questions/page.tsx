import type { Metadata } from "next";
import { Building2, CheckCheck, Clock, Mail, MessageSquareReply, MessagesSquare, Phone } from "lucide-react";
import { getSettings } from "@/lib/settings";
import { requireRole } from "@/lib/auth";
import { query } from "@/lib/db";
import { myChildren } from "@/lib/parent";
import { QUERY_SELECT, QUERY_TOPICS, type ParentQuery } from "@/lib/parent-queries";
import { fmtDT } from "@/lib/leave";
import { cn } from "@/lib/utils";
import { AppCard, LargeTitle, Pill, SectionLabel } from "@/components/student/ui";
import { AskForm } from "./ask-form";
import { closeQuestionAction } from "./actions";

export const metadata: Metadata = { title: "Ask the office" };

/** PP-08: the parent's questions to the hostel office, with the office's replies. */
export default async function ParentQuestions() {
  const session = await requireRole("parent");
  const [kids, list, settings] = await Promise.all([
    myChildren(session.uid),
    query<ParentQuery>(`${QUERY_SELECT} WHERE q.parent_user_id = ? ORDER BY q.status = 'closed', q.created_at DESC LIMIT 50`, [session.uid]),
    getSettings(),
  ]);
  const office = { address: settings.college_address?.trim(), phone: settings.college_phone?.trim(), email: settings.college_email?.trim() };
  const warden = kids.find((k) => k.warden_mobile);
  const open = list.filter((q) => q.status !== "closed");
  const closed = list.filter((q) => q.status === "closed");

  return (
    <div className="space-y-6">
      <LargeTitle kicker="Hostel office" title="Ask the office" sub="Questions about fees, leave, food or anything else. The reply comes here and as an alert." />

      <AppCard className="p-4">
        <AskForm kids={kids.map((k) => ({ id: k.id, name: k.full_name.split(" ")[0] }))} topics={QUERY_TOPICS} />
      </AppCard>

      {warden?.warden_mobile && (
        <a href={`tel:${warden.warden_mobile}`} className="flex items-center gap-3 rounded-[22px] bg-rose-50 px-4 py-3 ring-1 ring-rose-100 transition active:scale-[0.99]">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-rose-500 text-white">
            <Phone className="size-4" />
          </span>
          <span className="min-w-0 flex-1 text-[12.5px] leading-snug text-rose-800">
            <b className="font-semibold">Urgent?</b> Call {warden.warden_name ?? "the warden"} instead of writing.
          </span>
        </a>
      )}

      {(office.address || office.phone || office.email) && (
        <section>
          <SectionLabel>Hostel office</SectionLabel>
          <AppCard className="divide-y divide-line/70 overflow-hidden">
            {office.phone && (
              <a href={`tel:${office.phone.replace(/\s/g, "")}`} className="flex items-center gap-3 px-4 py-3 transition active:bg-canvas">
                <Phone className="size-4 shrink-0 text-brand-600" />
                <span className="num text-[14px] font-semibold text-body">{office.phone}</span>
              </a>
            )}
            {office.email && (
              <a href={`mailto:${office.email}`} className="flex items-center gap-3 px-4 py-3 transition active:bg-canvas">
                <Mail className="size-4 shrink-0 text-brand-600" />
                <span className="min-w-0 truncate text-[14px] font-semibold text-body">{office.email}</span>
              </a>
            )}
            {office.address && (
              <p className="flex items-start gap-3 px-4 py-3 text-[13px] text-muted">
                <Building2 className="mt-0.5 size-4 shrink-0 text-brand-600" />
                <span className="min-w-0 whitespace-pre-line">{office.address}</span>
              </p>
            )}
          </AppCard>
        </section>
      )}

      {open.length > 0 && (
        <section>
          <SectionLabel>Your questions</SectionLabel>
          <div className="space-y-3">
            {open.map((q) => (
              <QuestionCard key={q.id} q={q} />
            ))}
          </div>
        </section>
      )}

      {closed.length > 0 && (
        <section>
          <SectionLabel>Done</SectionLabel>
          <div className="space-y-3">
            {closed.map((q) => (
              <QuestionCard key={q.id} q={q} />
            ))}
          </div>
        </section>
      )}

      {list.length === 0 && (
        <div className="flex flex-col items-center px-6 py-6 text-center">
          <span className="grid size-14 place-items-center rounded-full bg-brand-50 text-brand-600 ring-1 ring-brand-100">
            <MessagesSquare className="size-6" />
          </span>
          <p className="mt-3 text-[15px] font-semibold text-body">No questions yet</p>
          <p className="mt-1 max-w-xs text-[13px] text-muted">Your questions and the office&apos;s replies will appear here.</p>
        </div>
      )}
    </div>
  );
}

function QuestionCard({ q }: { q: ParentQuery }) {
  const status =
    q.status === "open"
      ? { label: "Waiting for reply", tint: "amber" as const, icon: Clock }
      : q.status === "answered"
        ? { label: "Answered", tint: "lime" as const, icon: MessageSquareReply }
        : { label: "Done", tint: "slate" as const, icon: CheckCheck };
  return (
    <AppCard className={cn("overflow-hidden", q.status === "closed" && "opacity-80")}>
      <div className="p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[11.5px] font-bold uppercase tracking-[0.08em] text-muted">
            {QUERY_TOPICS[q.topic] ?? q.topic}
            {q.student_name ? ` · ${q.student_name.split(" ")[0]}` : ""}
          </span>
          <Pill tint={status.tint} dot>
            {status.label}
          </Pill>
        </div>
        <p className="mt-2 whitespace-pre-line text-[14.5px] leading-relaxed text-body">{q.message}</p>
        <p className="mt-1.5 text-[11.5px] text-muted">Sent {fmtDT(q.created_at)}</p>
      </div>
      {q.reply && (
        <div className="border-t border-line/70 bg-brand-50/50 px-4 py-3.5">
          <p className="flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-[0.08em] text-brand-700">
            <MessageSquareReply className="size-3.5" /> Reply from {q.replied_by_name ?? "the hostel office"}
          </p>
          <p className="mt-1.5 whitespace-pre-line text-[14px] leading-relaxed text-body">{q.reply}</p>
          {q.replied_at && <p className="mt-1.5 text-[11.5px] text-muted">{fmtDT(q.replied_at)}</p>}
          {q.status === "answered" && (
            <form action={closeQuestionAction} className="mt-3">
              <input type="hidden" name="id" value={q.id} />
              <button className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white px-3.5 text-[13px] font-semibold text-brand-700 shadow-sm ring-1 ring-brand-200 transition active:scale-95">
                <CheckCheck className="size-4" /> Thanks, that answers it
              </button>
            </form>
          )}
        </div>
      )}
    </AppCard>
  );
}
