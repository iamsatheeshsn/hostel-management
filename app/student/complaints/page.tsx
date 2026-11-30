import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight, MessageSquareWarning, Plus } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { query } from "@/lib/db";
import { masterLabels } from "@/lib/masters";
import { myStudent } from "@/lib/student";
import { paginateArray } from "@/lib/paging";
import { COMPLAINT_SELECT, COMPLAINT_STATUS, OPEN_STATUSES, type ComplaintRow } from "@/lib/complaints";
import { cn } from "@/lib/utils";
import { ago, categoryStyle } from "@/components/complaints/meta";
import { Pagination } from "@/components/ui/pagination";
import { AppCard, LargeTitle, Pill, SectionLabel, type Tint } from "@/components/student/ui";

export const metadata: Metadata = { title: "Complaints" };

const TINT: Record<string, Tint> = { sky: "sky", violet: "violet", amber: "amber", green: "lime", slate: "slate", rose: "rose" };

function Row({ c, cats }: { c: ComplaintRow; cats: Record<string, string> }) {
  const st = COMPLAINT_STATUS[c.status];
  const { icon: Icon, cls } = categoryStyle(c.category);
  return (
    <Link href={`/student/complaints/${c.id}`} className="flex items-center gap-3 px-4 py-3.5 transition active:bg-canvas">
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-[14px]", cls)}>
        <Icon className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold text-body">{c.title}</p>
        <p className="truncate text-xs text-muted">
          {c.ticket_no} · {cats[c.category] ?? c.category} · {ago(c.created_at)} ago
        </p>
      </div>
      <Pill tint={TINT[st.tone] ?? "slate"}>{st.student}</Pill>
      <ChevronRight className="size-4 shrink-0 text-ink-300" />
    </Link>
  );
}

export default async function StudentComplaints({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const session = await requireRole("student");
  const me = await myStudent(session.uid);
  if (!me) redirect("/login/student");
  const [all, cats] = await Promise.all([
    query<ComplaintRow>(`${COMPLAINT_SELECT} WHERE c.student_id = ? ORDER BY c.created_at DESC, c.id DESC`, [me.id]),
    masterLabels("complaint_category"),
  ]);
  const waiting = all.filter((c) => c.status === "resolved");
  const open = all.filter((c) => OPEN_STATUSES.includes(c.status));
  const pastP = paginateArray(
    all.filter((c) => !waiting.includes(c) && !open.includes(c)),
    (await searchParams).page,
    10
  );

  return (
    <div className="space-y-6">
      <LargeTitle
        title="Complaints"
        sub="Something broken? Tell the warden."
        action={
          <Link
            href="/student/complaints/new"
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-brand-500 to-brand-700 px-4 text-sm font-semibold text-white shadow-lg shadow-brand-600/30 transition active:scale-95"
          >
            <Plus className="size-4" /> New
          </Link>
        }
      />

      {waiting.length > 0 && (
        <section>
          <SectionLabel>Please confirm</SectionLabel>
          <div className="space-y-3">
            {waiting.map((c) => (
              <Link key={c.id} href={`/student/complaints/${c.id}`} className="block transition active:scale-[0.985]">
                <AppCard className="relative overflow-clip bg-gradient-to-br from-emerald-500 to-teal-700 p-5 text-white ring-0">
                  <div className="grain absolute inset-0 opacity-50" aria-hidden />
                  <p className="relative text-[12px] font-semibold text-white/75">{c.ticket_no} · Marked as done</p>
                  <p className="relative mt-0.5 font-display text-lg font-semibold leading-snug">{c.title}</p>
                  <p className="relative mt-2 inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[12px] font-bold text-emerald-700">
                    Is it fixed? Tap to answer <ChevronRight className="size-3.5" />
                  </p>
                </AppCard>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section>
        <SectionLabel>Open</SectionLabel>
        {open.length === 0 ? (
          <AppCard className="flex flex-col items-center gap-2 px-6 py-8 text-center">
            <span className="grid size-14 place-items-center rounded-[20px] bg-brand-50 text-brand-600">
              <MessageSquareWarning className="size-7" />
            </span>
            <p className="font-semibold text-body">No open complaints</p>
            <p className="text-sm text-muted">Fan not working, tap leaking, Wi-Fi down? Raise a complaint and follow it here.</p>
            <Link href="/student/complaints/new" className="mt-2 text-sm font-semibold text-brand-600">
              Raise a complaint →
            </Link>
          </AppCard>
        ) : (
          <AppCard className="divide-y divide-line/70 overflow-hidden">
            {open.map((c) => (
              <Row key={c.id} c={c} cats={cats} />
            ))}
          </AppCard>
        )}
      </section>

      {pastP.total > 0 && (
        <section>
          <SectionLabel>Earlier</SectionLabel>
          <AppCard className="overflow-hidden">
            <div className="divide-y divide-line/70">
              {pastP.rows.map((c) => (
                <Row key={c.id} c={c} cats={cats} />
              ))}
            </div>
            <Pagination {...pastP} path="/student/complaints" noun={["complaint", "complaints"]} />
          </AppCard>
        </section>
      )}
    </div>
  );
}
