import Link from "next/link";
import { AlertTriangle, DoorOpen, Home } from "lucide-react";
import { dueOut, fmtDT, outNow } from "@/lib/leave";
import { Card, CardHeader } from "@/components/ui/card";
import { Avatar, EmptyState } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/pagination";
import { paginateArray } from "@/lib/paging";
import { CheckInButton, CheckOutButton } from "./movement-forms";
import { can } from "@/lib/rbac";

/** Students due to leave today (approved leave) and students currently outside. */
export async function MovementBoard({
  blockIds,
  studentHref,
  path,
  params = {},
}: {
  blockIds?: number[];
  studentHref?: string;
  /** Page the board is on, for the page links of each list. */
  path: string;
  params?: Record<string, string | string[] | undefined>;
}) {
  // Check-out / check-in buttons need the Add permission on Leave & movement
  const canMove = await can("leave", "add");
  const [due, out] = await Promise.all([dueOut(blockIds), outNow(blockIds)]);
  // Late students first so they are never pushed to a later page
  const dueP = paginateArray(due, params.due, 10);
  const outP = paginateArray([...out].sort((a, b) => Number(!!b.overdue) - Number(!!a.overdue)), params.out, 10);
  const name = (id: number, n: string) => (studentHref ? <Link href={`${studentHref}/${id}`} className="hover:underline">{n}</Link> : n);
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Card>
        <CardHeader title="Leaving on approved leave" description="Check them out when they actually leave" action={<Badge tone="sky">{due.length}</Badge>} />
        {due.length === 0 ? (
          <EmptyState icon={<DoorOpen className="size-6" />} title="Nobody is due to leave" />
        ) : (
          <ul className="divide-y divide-line">
            {dueP.rows.map((l) => (
              <li key={l.id} className="flex items-center gap-3 px-5 py-3.5">
                <Avatar name={l.full_name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-body">{name(l.student_id, l.full_name)}</p>
                  <p className="text-xs text-muted">
                    {l.room_number ? `Room ${l.room_number} · ` : ""}
                    {l.leave_type_label} · from {fmtDT(l.from_at)}
                  </p>
                  <p className="text-xs text-muted">Back by {fmtDT(l.to_at)}</p>
                </div>
                {canMove && <CheckOutButton studentId={l.student_id} leaveId={l.id} name={l.full_name.split(" ")[0]} />}
              </li>
            ))}
          </ul>
        )}
        {dueP.pages > 1 && <Pagination {...dueP} path={path} params={params} pageKey="due" noun={["student", "students"]} />}
      </Card>
      <Card>
        <CardHeader
          title="Outside the hostel now"
          description="Check them in when they return"
          action={
            <div className="flex gap-1.5">
              {out.some((o) => o.overdue) && <Badge tone="rose" dot>{out.filter((o) => o.overdue).length} late</Badge>}
              <Badge tone="violet">{out.length}</Badge>
            </div>
          }
        />
        {out.length === 0 ? (
          <EmptyState icon={<Home className="size-6" />} title="Everyone is in the hostel" />
        ) : (
          <ul className="divide-y divide-line">
            {outP.rows.map((o) => (
              <li key={o.student_id} className={`flex items-center gap-3 px-5 py-3.5 ${o.overdue ? "bg-rose-50/60" : ""}`}>
                <Avatar name={o.full_name} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 truncate text-sm font-semibold text-body">
                    {name(o.student_id, o.full_name)}
                    {o.overdue ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-rose-700">
                        <AlertTriangle className="size-3" /> Late
                      </span>
                    ) : null}
                    {!o.leave_id && <span className="rounded-md bg-saffron-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-saffron-700">Unplanned</span>}
                  </p>
                  <p className="text-xs text-muted">
                    Out since {fmtDT(o.out_since)}
                    {o.to_at ? ` · due ${fmtDT(o.to_at)}` : ""}
                  </p>
                  {(o.reason || o.note) && <p className="truncate text-xs text-muted">{o.reason ?? o.note}</p>}
                </div>
                {canMove && <CheckInButton studentId={o.student_id} name={o.full_name} />}
              </li>
            ))}
          </ul>
        )}
        {outP.pages > 1 && <Pagination {...outP} path={path} params={params} pageKey="out" noun={["student", "students"]} />}
      </Card>
    </div>
  );
}
