import type { Metadata } from "next";
import Link from "next/link";
import { CalendarCheck, Phone } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { queryOne } from "@/lib/db";
import { fmtDT, LEAVE_SELECT, type LeaveRow } from "@/lib/leave";
import { cn, formatDate } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Avatar, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LeaveBadge } from "@/components/leave-ui";
import { DecideButtons, UnplannedExit } from "@/components/movement-forms";
import { MovementBoard } from "@/components/movement-board";
import { decideExtensionAction, searchResidentsAction } from "@/app/leave-actions";
import { paginate, PER_PAGE } from "@/lib/paging";
import { Pagination } from "@/components/ui/pagination";
import { perms } from "@/lib/rbac";

export const metadata: Metadata = { title: "Leave & movement" };

const TABS = [
  { key: "pending", label: "To decide" },
  { key: "out", label: "Leaving & out now" },
  { key: "upcoming", label: "Approved, upcoming" },
  { key: "history", label: "History" },
];

export default async function AdminLeavePage({ searchParams }: { searchParams: Promise<{ tab?: string; page?: string }> }) {
  await requirePage("leave");
  const may = await perms("leave");
  const sp = await searchParams;
  const tab = TABS.some((t) => t.key === sp.tab) ? sp.tab! : "pending";
  const counts = await queryOne<{ pending: number; ext: number; out: number; late: number }>(
    `SELECT (SELECT COUNT(*) FROM leave_requests WHERE status = 'pending') AS pending,
            (SELECT COUNT(*) FROM leave_requests WHERE ext_status = 'pending' AND status = 'approved') AS ext,
            (SELECT COUNT(*) FROM students WHERE out_since IS NOT NULL) AS \`out\`,
            (SELECT COUNT(*) FROM students s JOIN movements m ON m.id = (SELECT id FROM movements WHERE student_id = s.id AND direction='out' ORDER BY moved_at DESC, id DESC LIMIT 1)
               JOIN leave_requests l ON l.id = m.leave_id WHERE s.out_since IS NOT NULL AND l.to_at < NOW()) AS late`
  );

  const LIST_SQL: Record<string, string> = {
    pending: `${LEAVE_SELECT} WHERE l.status = 'pending' OR (l.status = 'approved' AND l.ext_status = 'pending') ORDER BY l.from_at, l.id`,
    upcoming: `${LEAVE_SELECT} WHERE l.status = 'approved' AND NOT EXISTS (SELECT 1 FROM movements m WHERE m.leave_id = l.id) ORDER BY l.from_at, l.id`,
    history: `${LEAVE_SELECT} ORDER BY l.created_at DESC, l.id DESC`,
  };
  const paged = LIST_SQL[tab] ? await paginate<LeaveRow>(LIST_SQL[tab], [], sp.page, tab === "pending" ? 10 : PER_PAGE) : null;
  const rows = paged?.rows ?? [];
  const pager = paged && <Pagination {...paged} path="/admin/leave" params={{ tab }} noun={["request", "requests"]} />;

  return (
    <>
      <PageHeader
        title="Leave & movement"
        description="Approve leave requests and see who is outside the hostel. Parents are told at every step."
        actions={may.add && <UnplannedExit search={searchResidentsAction} />}
      />
      <div className="no-scrollbar mb-5 flex gap-1 overflow-x-auto rounded-2xl bg-white p-1 ring-1 ring-line">
        {TABS.map((t) => {
          const n = t.key === "pending" ? (counts?.pending ?? 0) + (counts?.ext ?? 0) : t.key === "out" ? counts?.out ?? 0 : null;
          return (
            <Link key={t.key} href={`/admin/leave?tab=${t.key}`} className={cn("flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition", tab === t.key ? "bg-ink-900 text-white" : "text-muted hover:text-body")}>
              {t.label}
              {n ? <span className={cn("rounded-full px-1.5 text-[11px]", tab === t.key ? "bg-saffron-400 text-ink-900" : "bg-canvas text-body")}>{n}</span> : null}
              {t.key === "out" && counts?.late ? <span className="size-2 rounded-full bg-rose-500" title="Someone is late" /> : null}
            </Link>
          );
        })}
      </div>

      {tab === "out" && <MovementBoard studentHref="/admin/students" path="/admin/leave" params={sp} />}

      {tab === "pending" && (
        <div className="space-y-4">
          {rows.length === 0 && (
            <Card>
              <EmptyState icon={<CalendarCheck className="size-6" />} title="Nothing to decide" description="New leave requests from students will appear here." />
            </Card>
          )}
          {rows.map((l) => {
            const isExt = l.status === "approved" && l.ext_status === "pending";
            return (
              <Card key={l.id} className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center">
                <div className="flex min-w-0 flex-1 items-start gap-4">
                  <Avatar name={l.full_name} size="lg" />
                  <div className="min-w-0 space-y-1">
                    <p className="flex flex-wrap items-center gap-2">
                      <Link href={`/admin/students/${l.student_id}`} className="font-semibold text-body hover:underline">
                        {l.full_name}
                      </Link>
                      <span className="text-xs text-muted">
                        {l.reg_no}
                        {l.room_number ? ` · Room ${l.room_number}` : ""}
                      </span>
                      {isExt ? <Badge tone="amber">Extension</Badge> : <Badge tone="sky">{l.leave_type_label}</Badge>}
                    </p>
                    <p className="text-sm text-body">
                      {isExt ? (
                        <>
                          Wants to return <b>{fmtDT(l.ext_to_at!)}</b> instead of {fmtDT(l.to_at)}
                        </>
                      ) : (
                        <>
                          <b>{fmtDT(l.from_at)}</b> → <b>{fmtDT(l.to_at)}</b>
                        </>
                      )}
                    </p>
                    <p className="text-sm text-muted">
                      {isExt ? l.ext_reason : l.reason}
                      {!isExt && l.destination ? ` · ${l.destination}` : ""}
                    </p>
                    <p className="flex flex-wrap items-center gap-3 text-xs text-muted">
                      <span>Asked {formatDate(l.created_at, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
                      {l.contact_phone && (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="size-3" /> {l.contact_phone}
                        </span>
                      )}
                      {l.parent_ack_at ? <Badge tone="green">Parent acknowledged</Badge> : <span>Parent informed</span>}
                    </p>
                  </div>
                </div>
                {!may.edit ? (
                  <Badge tone="amber" dot>
                    Waiting for a decision
                  </Badge>
                ) : isExt ? (
                  <div className="flex gap-2">
                    {(["reject", "approve"] as const).map((d) => (
                      <form key={d} action={decideExtensionAction}>
                        <input type="hidden" name="id" value={l.id} />
                        <input type="hidden" name="decision" value={d} />
                        <Button size="sm" variant={d === "approve" ? "primary" : "secondary"}>
                          {d === "approve" ? "Approve extension" : "Reject"}
                        </Button>
                      </form>
                    ))}
                  </div>
                ) : (
                  <DecideButtons id={l.id} name={l.full_name.split(" ")[0]} />
                )}
              </Card>
            );
          })}
          {paged && paged.pages > 1 && <Card className="overflow-hidden [&>nav]:border-t-0">{pager}</Card>}
        </div>
      )}

      {(tab === "upcoming" || tab === "history") && (
        <Card className="overflow-hidden">
          {rows.length === 0 ? (
            <EmptyState title="Nothing here yet" />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Student</Th>
                  <Th>Dates</Th>
                  <Th>Reason</Th>
                  <Th>Left / returned</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((l) => (
                  <tr key={l.id} className="hover:bg-canvas/60">
                    <Td>
                      <Link href={`/admin/students/${l.student_id}`} className="font-semibold text-body hover:underline">
                        {l.full_name}
                      </Link>
                      <span className="block text-xs text-muted">{l.room_number ? `Room ${l.room_number}` : l.reg_no}</span>
                    </Td>
                    <Td className="whitespace-nowrap text-sm">
                      {fmtDT(l.from_at)}
                      <span className="block text-xs text-muted">to {fmtDT(l.to_at)}</span>
                    </Td>
                    <Td className="max-w-xs text-sm text-muted">
                      <span className="line-clamp-2">{l.reason}</span>
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-muted">
                      {l.out_at ? `Out ${fmtDT(l.out_at)}` : "—"}
                      {l.in_at && <span className="block">In {fmtDT(l.in_at)}</span>}
                    </Td>
                    <Td>
                      <LeaveBadge leave={l} />
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
          {pager}
        </Card>
      )}
    </>
  );
}
