import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckCircle2, ChevronRight, Clock, MapPin, MessageSquareWarning, Plus, Siren, ThumbsUp, Wrench } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { query } from "@/lib/db";
import { masterOptions } from "@/lib/masters";
import { myStudent } from "@/lib/student";
import { paginateArray } from "@/lib/paging";
import { COMPLAINT_SELECT, COMPLAINT_STATUS, OPEN_STATUSES, type ComplaintRow } from "@/lib/complaints";
import { cn, formatDate } from "@/lib/utils";
import { ago, categoryStyle } from "@/components/complaints/meta";
import { Pagination } from "@/components/ui/pagination";
import { AppCard, LargeTitle, Pill, SectionLabel, type Tint } from "@/components/student/ui";

export const metadata: Metadata = { title: "Complaints" };

const TINT: Record<string, Tint> = { sky: "sky", violet: "violet", amber: "amber", green: "lime", slate: "slate", rose: "rose" };

/** The steps an open complaint goes through, and how far along each status is. */
const STEPS = ["Sent", "Seen", "Assigned", "Working", "Fixed"];
const STEP_OF: Record<string, number> = { submitted: 0, in_review: 1, assigned: 2, in_progress: 3, resolved: 4 };

const where = (c: ComplaintRow) => (c.room_number ? `Room ${c.room_number}` : c.location_note || "Common area");

/** "2 days", "5 hours" between two times. */
function took(from: string, to: string) {
  const h = Math.max(0, (new Date(to.replace(" ", "T")).getTime() - new Date(from.replace(" ", "T")).getTime()) / 3_600_000);
  if (h < 1) return "under an hour";
  if (h < 24) return `${Math.round(h)} hour${Math.round(h) === 1 ? "" : "s"}`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? "" : "s"}`;
}

function OpenCard({ c, cat }: { c: ComplaintRow; cat: string }) {
  const { icon: Icon, cls } = categoryStyle(c.category);
  const step = STEP_OF[c.status] ?? 0;
  const st = COMPLAINT_STATUS[c.status];
  return (
    <Link href={`/student/complaints/${c.id}`} className="block transition active:scale-[0.985]">
      <AppCard className="overflow-hidden">
        <div className="flex gap-3 p-4 pb-3">
          <span className={cn("grid size-11 shrink-0 place-items-center rounded-[15px]", cls)}>
            <Icon className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <p className="text-[15px] font-semibold leading-snug text-body">{c.title}</p>
              <ChevronRight className="mt-0.5 size-4 shrink-0 text-ink-300" />
            </div>
            <p className="mt-0.5 truncate text-xs text-muted">
              <span className="num">{c.ticket_no}</span> · {cat}
            </p>
            <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted">
              <MapPin className="size-3 shrink-0" /> {where(c)}
            </p>
            {(c.priority === "urgent" || c.reopen_count > 0) && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {c.priority === "urgent" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10.5px] font-bold text-rose-600 ring-1 ring-rose-100">
                    <Siren className="size-3" /> Urgent
                  </span>
                )}
                {c.reopen_count > 0 && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10.5px] font-bold text-amber-700 ring-1 ring-amber-100">Reopened</span>}
              </div>
            )}
          </div>
        </div>

        {/* Progress */}
        <div className="px-4 pb-3">
          <div className="grid grid-cols-5 gap-1">
            {STEPS.map((s, i) => (
              <span key={s} className={cn("h-1.5 rounded-full", i < step ? "bg-brand-500" : i === step ? "bg-saffron-400" : "bg-canvas ring-1 ring-inset ring-line")} />
            ))}
          </div>
          <div className="mt-1 grid grid-cols-5 gap-1 text-center text-[9.5px] font-semibold uppercase tracking-wide">
            {STEPS.map((s, i) => (
              <span key={s} className={cn("truncate", i <= step ? "text-body" : "text-ink-300")}>
                {s}
              </span>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 border-t border-line/70 bg-canvas/50 px-4 py-2.5 text-[12px]">
          <span className="inline-flex min-w-0 flex-1 items-center gap-1.5 font-semibold text-body">
            {c.technician && step >= 2 ? (
              <>
                <Wrench className="size-3.5 shrink-0 text-amber-600" />
                <span className="truncate">{c.technician}</span>
              </>
            ) : (
              <span className="truncate">{st.student}</span>
            )}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 text-muted">
            <Clock className="size-3.5" /> {ago(c.updated_at)} ago
          </span>
        </div>
      </AppCard>
    </Link>
  );
}

export default async function StudentComplaints({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const session = await requireRole("student");
  const me = await myStudent(session.uid);
  if (!me) redirect("/login/student");
  const [all, categories] = await Promise.all([
    query<ComplaintRow>(`${COMPLAINT_SELECT} WHERE c.student_id = ? ORDER BY c.created_at DESC, c.id DESC`, [me.id]),
    masterOptions("complaint_category"),
  ]);
  const cats = Object.fromEntries(categories.map((c) => [c.value, c.label]));
  const waiting = all.filter((c) => c.status === "resolved");
  const open = all.filter((c) => OPEN_STATUSES.includes(c.status));
  const fixed = all.filter((c) => c.status === "closed");
  const pastP = paginateArray(
    all.filter((c) => !waiting.includes(c) && !open.includes(c)),
    (await searchParams).page,
    10
  );
  const times = fixed.filter((c) => c.resolved_at).map((c) => (new Date(c.resolved_at!.replace(" ", "T")).getTime() - new Date(c.created_at.replace(" ", "T")).getTime()) / 3_600_000);
  const avg = times.length ? times.reduce((a, b) => a + b, 0) / times.length : null;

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

      {/* Numbers */}
      {all.length > 0 && (
        <div className="grid grid-cols-3 gap-2.5">
          {[
            { label: "Open", value: String(open.length + waiting.length), icon: Wrench, cls: "from-amber-100 to-amber-50 text-amber-700" },
            { label: "Fixed", value: String(fixed.length), icon: CheckCircle2, cls: "from-emerald-100 to-emerald-50 text-emerald-700" },
            {
              label: "Avg. fix time",
              value: avg === null ? "–" : avg < 24 ? `${Math.max(1, Math.round(avg))}h` : `${Math.round(avg / 24)}d`,
              icon: Clock,
              cls: "from-brand-100 to-brand-50 text-brand-700",
            },
          ].map((s) => (
            <AppCard key={s.label} className="px-3 py-3">
              <span className={cn("grid size-8 place-items-center rounded-xl bg-gradient-to-br", s.cls)}>
                <s.icon className="size-4" />
              </span>
              <p className="num mt-2 font-display text-2xl font-semibold leading-none text-ink-900">{s.value}</p>
              <p className="mt-1 truncate text-[11.5px] font-semibold text-muted">{s.label}</p>
            </AppCard>
          ))}
        </div>
      )}

      {/* Fixed: waiting for the student to confirm */}
      {waiting.length > 0 && (
        <section>
          <SectionLabel>Please confirm</SectionLabel>
          <div className="space-y-3">
            {waiting.map((c) => (
              <Link key={c.id} href={`/student/complaints/${c.id}`} className="block transition active:scale-[0.985]">
                <div className="relative overflow-clip rounded-[26px] bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-800 p-5 text-white shadow-[0_20px_40px_-20px] shadow-emerald-700/70">
                  <div className="grain absolute inset-0 opacity-50" aria-hidden />
                  <div className="absolute -right-8 -top-8 size-32 rounded-full bg-white/10 blur-xl" aria-hidden />
                  <div className="relative flex items-start gap-3">
                    <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/25">
                      <ThumbsUp className="size-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[12px] font-semibold text-white/75">
                        {c.ticket_no} · Marked as done{c.resolved_at ? ` ${ago(c.resolved_at)} ago` : ""}
                      </p>
                      <p className="mt-0.5 font-display text-lg font-semibold leading-snug">{c.title}</p>
                      {c.resolution_note && <p className="mt-1 line-clamp-2 text-[13px] text-white/80">&ldquo;{c.resolution_note}&rdquo;</p>}
                    </div>
                  </div>
                  <p className="relative mt-3 flex items-center justify-center gap-1 rounded-2xl bg-white py-2.5 text-[13px] font-bold text-emerald-700">
                    Is it fixed? Tap to answer <ChevronRight className="size-4" />
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* In progress */}
      <section>
        <SectionLabel action={open.length ? <span className="text-xs font-semibold text-muted">{open.length}</span> : undefined}>In progress</SectionLabel>
        {open.length === 0 ? (
          <AppCard className="flex items-center gap-3.5 p-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-[18px] bg-gradient-to-br from-emerald-100 to-emerald-50 text-emerald-600">
              <CheckCircle2 className="size-6" />
            </span>
            <div className="min-w-0">
              <p className="font-semibold text-body">Nothing being fixed right now</p>
              <p className="text-[13px] text-muted">Raise a complaint and follow every step here.</p>
            </div>
          </AppCard>
        ) : (
          <div className="space-y-3">
            {open.map((c) => (
              <OpenCard key={c.id} c={c} cat={cats[c.category] ?? c.category} />
            ))}
          </div>
        )}
      </section>

      {/* Report a problem */}
      <section>
        <SectionLabel>Report a problem</SectionLabel>
        <AppCard className="p-3">
          <div className="grid grid-cols-3 gap-2">
            {categories.map((c) => {
              const { icon: Icon, cls } = categoryStyle(c.value);
              return (
                <Link key={c.value} href={`/student/complaints/new?category=${encodeURIComponent(c.value)}`} className="flex flex-col items-center gap-1.5 rounded-2xl px-1 py-3 text-center transition active:scale-95 active:bg-canvas">
                  <span className={cn("grid size-11 place-items-center rounded-[15px]", cls)}>
                    <Icon className="size-5" />
                  </span>
                  <span className="w-full truncate text-[12px] font-semibold text-body">{c.label}</span>
                </Link>
              );
            })}
          </div>
        </AppCard>
        <p className="mt-2 flex items-start gap-1.5 px-1 text-[11.5px] text-muted">
          <MessageSquareWarning className="mt-px size-3.5 shrink-0" />
          The warden sees it straight away. You get an alert at every step.
        </p>
      </section>

      {/* History */}
      {pastP.total > 0 && (
        <section>
          <SectionLabel action={<span className="text-xs font-semibold text-muted">{pastP.total}</span>}>Earlier</SectionLabel>
          <AppCard className="overflow-hidden">
            <ul className="divide-y divide-line/70">
              {pastP.rows.map((c) => {
                const st = COMPLAINT_STATUS[c.status];
                const { icon: Icon, cls } = categoryStyle(c.category);
                const done = c.status === "closed";
                return (
                  <li key={c.id}>
                    <Link href={`/student/complaints/${c.id}`} className="flex items-center gap-3 px-4 py-3.5 transition active:bg-canvas">
                      <span className={cn("grid size-10 shrink-0 place-items-center rounded-[14px]", done ? cls : "bg-stone-100 text-stone-500")}>
                        <Icon className="size-[18px]" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className={cn("truncate text-[14.5px] font-semibold", done ? "text-body" : "text-muted")}>{c.title}</p>
                        <p className="truncate text-xs text-muted">
                          {formatDate(c.created_at, { day: "numeric", month: "short" })}
                          {done && c.resolved_at ? ` · fixed in ${took(c.created_at, c.resolved_at)}` : ` · ${cats[c.category] ?? c.category}`}
                        </p>
                      </div>
                      <Pill tint={TINT[st.tone] ?? "slate"}>{st.student}</Pill>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <Pagination {...pastP} path="/student/complaints" noun={["complaint", "complaints"]} />
          </AppCard>
        </section>
      )}
    </div>
  );
}
