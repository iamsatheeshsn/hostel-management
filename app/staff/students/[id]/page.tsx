import type { Metadata } from "next";
import { UserPhoto } from "@/components/student-photo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DoorOpen, Home, Mail, MessageCircle, Phone } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { query, queryOne } from "@/lib/db";
import { fmtDT, LEAVE_SELECT, type LeaveRow } from "@/lib/leave";
import { studentExtraLabels } from "@/lib/masters";
import { formatDate } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { DefinitionList, PageHeader } from "@/components/ui/misc";
import { Badge, STUDENT_STATUS } from "@/components/ui/badge";
import { LeaveBadge } from "@/components/leave-ui";
import { StudentPhoto } from "@/components/student-photo";

export const metadata: Metadata = { title: "Student" };

export default async function StaffStudent({ params }: { params: Promise<{ id: string }> }) {
  await requirePage("students");
  const id = Number((await params).id);
  const s = await queryOne<{
    id: number;
    full_name: string;
    reg_no: string;
    course: string | null;
    department: string | null;
    year_of_study: number | null;
    mobile: string;
    email: string;
    status: string;
    photo_v: number | null;
    out_since: string | null;
    blood_group: string | null;
    food_preference: string;
    room_id: number | null;
    room_number: string | null;
    bed_no: number | null;
    block_name: string | null;
  }>(
    `SELECT s.id, s.full_name, s.reg_no, s.course, s.department, s.year_of_study, s.mobile, s.email, s.status, s.out_since, s.blood_group, s.food_preference, IF(s.photo_path IS NULL, NULL, UNIX_TIMESTAMP(s.updated_at)) AS photo_v,
            r.id AS room_id, r.room_number, bd.bed_no, b.name AS block_name
       FROM students s
       LEFT JOIN room_allocations ra ON ra.student_id = s.id AND ra.end_date IS NULL LEFT JOIN rooms r ON r.id = ra.room_id
       LEFT JOIN beds bd ON bd.id = ra.bed_id LEFT JOIN blocks b ON b.id = r.block_id
      WHERE s.id = ? AND s.status <> 'vacated'`,
    [id]
  );
  if (!s) notFound();
  const [parents, leaves, moves, extras] = await Promise.all([
    query<{ name: string; relation: string; mobile: string; whatsapp: string | null; email: string | null; photo_v: number | null; user_id: number | null }>(
      "SELECT p.name, p.relation, p.mobile, p.whatsapp, p.email, IF(pu.photo_path IS NULL, NULL, UNIX_TIMESTAMP(pu.photo_updated_at)) AS photo_v, p.user_id FROM parents p JOIN student_parents sp ON sp.parent_id = p.id LEFT JOIN users pu ON pu.id = p.user_id WHERE sp.student_id = ? ORDER BY sp.is_primary DESC",
      [id]
    ),
    query<LeaveRow>(`${LEAVE_SELECT} WHERE l.student_id = ? ORDER BY l.from_at DESC LIMIT 5`, [id]),
    query<{ id: number; direction: string; moved_at: string; note: string | null; by: string | null }>(
      "SELECT m.id, m.direction, m.moved_at, m.note, u.name AS `by` FROM movements m LEFT JOIN users u ON u.id = m.marked_by WHERE m.student_id = ? ORDER BY m.moved_at DESC, m.id DESC LIMIT 8",
      [id]
    ),
    studentExtraLabels(id),
  ]);
  const st = STUDENT_STATUS[s.status];

  return (
    <>
      <PageHeader title={s.full_name} crumbs={[{ label: "Students", href: "/staff/students" }, { label: s.full_name }]} actions={s.out_since ? <Badge tone="violet" dot>Outside since {fmtDT(s.out_since)}</Badge> : <Badge tone={st.tone} dot>In hostel</Badge>} />
      <div className="grid gap-6 xl:grid-cols-[340px_1fr]">
        <div className="space-y-6">
          <Card className="p-5">
            <StudentPhoto id={s.id} name={s.full_name} v={s.photo_v} size="2xl" square className="shadow-lg" />
            <p className="mt-3 text-lg font-semibold text-body">{s.full_name}</p>
            <p className="text-sm text-muted">
              {s.reg_no} · {s.course ?? "—"}
              {s.year_of_study ? `, Year ${s.year_of_study}` : ""}
            </p>
            <div className="mt-4 space-y-2 text-sm">
              <a href={`tel:${s.mobile}`} className="flex items-center gap-2.5 hover:text-brand-700">
                <Phone className="size-4 text-ink-400" /> {s.mobile}
              </a>
              <p className="flex items-center gap-2.5 break-all text-muted">
                <Mail className="size-4 shrink-0 text-ink-400" /> {s.email}
              </p>
            </div>
          </Card>
          <Card>
            <CardHeader title="Parent / guardian" />
            <ul className="divide-y divide-line">
              {parents.map((p) => (
                <li key={p.mobile} className="space-y-1.5 px-5 py-4 text-sm">
                  <p className="flex items-center gap-2.5 font-semibold text-body">
                    {p.user_id ? <UserPhoto id={p.user_id} name={p.name} v={p.photo_v} size="md" /> : null}
                    <span>
                      {p.name} <span className="text-xs font-normal capitalize text-muted">({p.relation})</span>
                    </span>
                  </p>
                  <a href={`tel:${p.mobile}`} className="flex items-center gap-2 text-muted hover:text-brand-700">
                    <Phone className="size-3.5" /> {p.mobile}
                  </a>
                  {p.whatsapp && (
                    <a href={`https://wa.me/91${p.whatsapp}`} target="_blank" rel="noreferrer" className="flex items-center gap-2 font-medium text-brand-700 hover:underline">
                      <MessageCircle className="size-3.5" /> WhatsApp {p.whatsapp}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Room & details" />
            <div className="p-5">
              <DefinitionList
                items={[
                  ["Room", s.room_number ? <Link key="r" href={`/staff/rooms/${s.room_id}`} className="text-brand-700 hover:underline">{`${s.room_number} · Bed ${s.bed_no}`}</Link> : "Not allocated"],
                  ["Block", s.block_name],
                  ["Department", s.department],
                  ["Food", s.food_preference === "veg" ? "Veg" : "Non-veg"],
                  ["Blood group", s.blood_group],
                  ...extras.map((x) => [x.title, x.label] as [string, string]),
                ]}
              />
            </div>
          </Card>
          <Card>
            <CardHeader title="In and out" description="Recent trips recorded at the gate" />
            {moves.length === 0 ? (
              <p className="px-5 py-5 text-sm text-muted">No trips recorded yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {moves.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                    <span className={`grid size-8 place-items-center rounded-lg ${m.direction === "out" ? "bg-violet-50 text-violet-600" : "bg-brand-50 text-brand-600"}`}>
                      {m.direction === "out" ? <DoorOpen className="size-4" /> : <Home className="size-4" />}
                    </span>
                    <span className="flex-1">
                      <span className="font-medium text-body">{m.direction === "out" ? "Left" : "Returned"}</span>
                      {m.note && <span className="block text-xs text-muted">{m.note}</span>}
                    </span>
                    <span className="text-right text-xs text-muted">
                      {fmtDT(m.moved_at)}
                      {m.by && <span className="block">by {m.by}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title="Leave" />
            {leaves.length === 0 ? (
              <p className="px-5 py-5 text-sm text-muted">No leave requests.</p>
            ) : (
              <ul className="divide-y divide-line">
                {leaves.map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                    <span>
                      <span className="font-medium text-body">
                        {fmtDT(l.from_at)} → {fmtDT(l.to_at)}
                      </span>
                      <span className="block text-xs text-muted">
                        {l.leave_type_label} · {l.reason} · asked {formatDate(l.created_at, { day: "numeric", month: "short" })}
                      </span>
                    </span>
                    <LeaveBadge leave={l} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
