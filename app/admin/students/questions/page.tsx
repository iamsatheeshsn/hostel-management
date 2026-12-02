import type { Metadata } from "next";
import Link from "next/link";
import { CheckCheck, MessageSquareReply, MessagesSquare } from "lucide-react";
import { queryOne } from "@/lib/db";
import { fmtDT } from "@/lib/leave";
import { QUERY_SELECT, QUERY_TOPICS, type ParentQuery } from "@/lib/parent-queries";
import { paginate } from "@/lib/paging";
import { perms, requirePage } from "@/lib/rbac";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { Pagination } from "@/components/ui/pagination";
import { UserPhoto } from "@/components/student-photo";
import { ReplyForm } from "./reply-form";
import { closeParentQuestionAction } from "./actions";

export const metadata: Metadata = { title: "Parent questions" };

const TABS = [
  { key: "open", label: "Waiting for reply" },
  { key: "answered", label: "Answered" },
  { key: "closed", label: "Closed" },
  { key: "all", label: "All" },
] as const;

/** PP-08: questions parents sent from the Parent App, answered by the hostel office. */
export default async function ParentQuestionsPage({ searchParams }: { searchParams: Promise<{ tab?: string; page?: string }> }) {
  await requirePage("students");
  const may = await perms("students");
  const sp = await searchParams;
  const tab = TABS.find((t) => t.key === sp.tab)?.key ?? "open";
  const where = tab === "all" ? "" : "WHERE q.status = ?";
  const [paged, counts] = await Promise.all([
    paginate<ParentQuery & { photo_v: number | null }>(
      `${QUERY_SELECT.replace("SELECT q.id,", "SELECT IF(u.photo_path IS NULL, NULL, UNIX_TIMESTAMP(u.photo_updated_at)) AS photo_v, q.id,")} ${where} ORDER BY q.created_at ${tab === "open" ? "ASC" : "DESC"}`,
      tab === "all" ? [] : [tab],
      sp.page,
      20
    ),
    queryOne<{ open: number | null; answered: number | null; closed: number | null; total: number }>(
      "SELECT SUM(status = 'open') AS open, SUM(status = 'answered') AS answered, SUM(status = 'closed') AS closed, COUNT(*) AS total FROM parent_queries"
    ),
  ]);
  const count: Record<string, number> = { open: Number(counts?.open ?? 0), answered: Number(counts?.answered ?? 0), closed: Number(counts?.closed ?? 0), all: Number(counts?.total ?? 0) };

  return (
    <>
      <PageHeader
        title="Parent questions"
        description="Questions parents send from the Parent App. Your reply appears in their app and reaches them as an alert."
        crumbs={[{ label: "Students", href: "/admin/students" }, { label: "Parent questions" }]}
      />

      <nav className="mb-5 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={t.key === "open" ? "/admin/students/questions" : `/admin/students/questions?tab=${t.key}`}
            className={cn(
              "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold ring-1 transition",
              tab === t.key ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-muted ring-line hover:text-body"
            )}
          >
            {t.label} <span className={cn(tab === t.key ? "text-white/70" : "text-ink-400")}>{count[t.key]}</span>
          </Link>
        ))}
      </nav>

      {paged.rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={<MessagesSquare className="size-6" />}
            title={tab === "open" ? "No questions waiting" : "Nothing here"}
            description={tab === "open" ? "When a parent asks something in the Parent App, it appears here." : "Questions move here as they are answered or closed."}
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {paged.rows.map((q) => (
            <Card key={q.id} className="overflow-hidden">
              <div className="flex flex-wrap items-start gap-3.5 p-5">
                <UserPhoto id={q.parent_user_id} name={q.parent_name} v={q.photo_v} size="md" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p className="font-semibold text-body">{q.parent_name}</p>
                    {q.student_id && (
                      <Link href={`/admin/students/${q.student_id}`} className="text-xs font-semibold text-brand-700 hover:underline">
                        parent of {q.student_name}
                        {q.room_number ? ` · Room ${q.room_number}` : ""}
                      </Link>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-muted">
                    {QUERY_TOPICS[q.topic] ?? q.topic} · {fmtDT(q.created_at)}
                  </p>
                  <p className="mt-2.5 whitespace-pre-line text-sm leading-relaxed text-body">{q.message}</p>
                </div>
                <Badge tone={q.status === "open" ? "amber" : q.status === "answered" ? "green" : "slate"} dot>
                  {q.status === "open" ? "Waiting" : q.status === "answered" ? "Answered" : "Closed"}
                </Badge>
              </div>
              {q.reply && (
                <div className="border-t border-line bg-brand-50/40 px-5 py-3.5">
                  <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-brand-700">
                    <MessageSquareReply className="size-3.5" /> Reply by {q.replied_by_name ?? "the office"}
                    {q.replied_at ? ` · ${fmtDT(q.replied_at)}` : ""}
                  </p>
                  <p className="mt-1.5 whitespace-pre-line text-sm text-body">{q.reply}</p>
                </div>
              )}
              {may.edit && q.status !== "closed" && (
                <div className="space-y-2 border-t border-line bg-canvas/40 px-5 py-4">
                  <ReplyForm id={q.id} existing={q.reply} />
                  <form action={closeParentQuestionAction} className="flex justify-end">
                    <input type="hidden" name="id" value={q.id} />
                    <button className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted transition hover:text-body">
                      <CheckCheck className="size-3.5" /> Close without replying (handled by phone)
                    </button>
                  </form>
                </div>
              )}
            </Card>
          ))}
          {paged.pages > 1 && (
            <Card className="overflow-hidden">
              <Pagination {...paged} path="/admin/students/questions" params={{ tab: tab === "open" ? undefined : tab }} noun={["question", "questions"]} />
            </Card>
          )}
        </div>
      )}
    </>
  );
}
