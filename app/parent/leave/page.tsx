import type { Metadata } from "next";
import { CalendarCheck, CheckCircle2 } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { LEAVE_SELECT, fmtDT, type LeaveRow } from "@/lib/leave";
import { myChildren, pickChild } from "@/lib/parent";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { LeaveBadge, LeaveSteps, LeaveSummary } from "@/components/leave-ui";
import { acknowledgeLeaveAction } from "@/app/leave-actions";
import { ChildSwitcher } from "../child-switcher";
import { paginate } from "@/lib/paging";
import { Pagination } from "@/components/ui/pagination";

export const metadata: Metadata = { title: "Leave requests" };

export default async function ParentLeave({ searchParams }: { searchParams: Promise<{ child?: string; page?: string }> }) {
  const session = await requireRole("parent");
  const kids = await myChildren(session.uid);
  const sp = await searchParams;
  const child = pickChild(kids, sp.child);
  const paged = child ? await paginate<LeaveRow>(`${LEAVE_SELECT} WHERE l.student_id = ? ORDER BY l.from_at DESC, l.id DESC`, [child.id], sp.page, 6) : null;
  const leaves = paged?.rows ?? [];
  return (
    <>
      <PageHeader title="Leave requests" description={child ? `Every request ${child.full_name.split(" ")[0]} has made, and what the hostel decided.` : undefined} />
      {child && <ChildSwitcher children={kids} current={child.id} path="/parent/leave" />}
      {leaves.length === 0 ? (
        <Card>
          <EmptyState icon={<CalendarCheck className="size-6" />} title="No leave requests yet" />
        </Card>
      ) : (
        <div className="space-y-4">
          {leaves.map((l) => (
            <Card key={l.id} className="space-y-4 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <LeaveSummary leave={l} />
                <LeaveBadge leave={l} />
              </div>
              <LeaveSteps leave={l} />
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3 text-xs text-muted">
                <span>
                  Requested {fmtDT(l.created_at)}
                  {l.decided_by_name ? ` · decided by ${l.decided_by_name}` : ""}
                </span>
                {["pending", "approved"].includes(l.status) &&
                  (l.parent_ack_at ? (
                    <span className="inline-flex items-center gap-1.5 font-semibold text-brand-700">
                      <CheckCircle2 className="size-4" /> You confirmed you know about this
                    </span>
                  ) : (
                    <form action={acknowledgeLeaveAction}>
                      <input type="hidden" name="id" value={l.id} />
                      <Button size="sm" variant="secondary">
                        <CheckCircle2 className="size-3.5" /> I&apos;m aware of this leave
                      </Button>
                    </form>
                  ))}
              </div>
            </Card>
          ))}
          {paged && paged.pages > 1 && (
            <Card className="overflow-hidden [&>nav]:border-t-0">
              <Pagination {...paged} path="/parent/leave" params={{ child: sp.child }} noun={["request", "requests"]} />
            </Card>
          )}
        </div>
      )}
    </>
  );
}
