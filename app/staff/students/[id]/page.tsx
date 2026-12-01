import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, BedDouble, CalendarClock, DoorOpen, Droplet, Home, Mail, MessageCircle, Phone, Route, UtensilsCrossed } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { query, queryOne } from "@/lib/db";
import { fmtDT, LEAVE_SELECT, type LeaveRow } from "@/lib/leave";
import { studentExtraLabels } from "@/lib/masters";
import { cn, formatDate } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { STUDENT_STATUS } from "@/components/ui/badge";
import { LeaveBadge } from "@/components/leave-ui";
import { StudentPhoto } from "@/components/student-photo";
import { DetailRows, HeroChip, ParentCards, ProfileFacts, QuickLink, ordinalYear, stayLength, type ParentRow, type ProfileFact } from "@/components/student/profile-ui";

export const metadata: Metadata = { title: "Student" };

/** A student's page for the hostel staff at the gate: are they in or out, their room, trips, leave and who to call. */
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
    allergies: string | null;
    joined_on: string;
    room_id: number | null;
    room_number: string | null;
    bed_no: number | null;
    block_name: string | null;
    floor_name: string | null;
  }>(
    `SELECT s.id, s.full_name, s.reg_no, s.course, s.department, s.year_of_study, s.mobile, s.email, s.status, s.out_since, s.blood_group, s.food_preference,
            s.allergies, s.joined_on, IF(s.photo_path IS NULL, NULL, UNIX_TIMESTAMP(s.updated_at)) AS photo_v,
            r.id AS room_id, r.room_number, bd.bed_no, b.name AS block_name, f.name AS floor_name
       FROM students s
       LEFT JOIN room_allocations ra ON ra.student_id = s.id AND ra.end_date IS NULL LEFT JOIN rooms r ON r.id = ra.room_id
       LEFT JOIN beds bd ON bd.id = ra.bed_id LEFT JOIN blocks b ON b.id = r.block_id LEFT JOIN floors f ON f.id = r.floor_id
      WHERE s.id = ? AND s.status <> 'vacated'`,
    [id]
  );
  if (!s) notFound();
  const [parents, leaves, moves, extras] = await Promise.all([
    query<ParentRow>(
      `SELECT p.name, p.relation, p.mobile, p.whatsapp, p.email, sp.is_primary, IF(pu.photo_path IS NULL, NULL, UNIX_TIMESTAMP(pu.photo_updated_at)) AS photo_v, p.user_id
         FROM parents p JOIN student_parents sp ON sp.parent_id = p.id LEFT JOIN users pu ON pu.id = p.user_id WHERE sp.student_id = ? ORDER BY sp.is_primary DESC`,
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
  const parent = parents[0];
  const lastMove = moves[0];
  const lastLeave = leaves[0];

  const facts: ProfileFact[] = [
    {
      label: "Room",
      value: s.room_number ? `${s.room_number} · Bed ${s.bed_no}` : "Not allocated",
      sub: s.block_name ?? "Ask the office for a room",
      icon: BedDouble,
      href: s.room_id ? `/staff/rooms/${s.room_id}` : undefined,
    },
    s.out_since
      ? { label: "Right now", value: "Outside", sub: `Since ${fmtDT(s.out_since)}`, icon: DoorOpen, alert: true }
      : { label: "Right now", value: "In the hostel", sub: lastMove?.direction === "in" ? `Back since ${fmtDT(lastMove.moved_at)}` : "No trips out recorded", icon: Home },
    {
      label: "Last at the gate",
      value: lastMove ? (lastMove.direction === "out" ? "Went out" : "Came back") : "No trips yet",
      sub: lastMove ? `${fmtDT(lastMove.moved_at)}${lastMove.by ? ` · ${lastMove.by}` : ""}` : "",
      icon: Route,
    },
    {
      label: "Latest leave",
      value: lastLeave ? lastLeave.leave_type_label : "None",
      sub: lastLeave ? `${fmtDT(lastLeave.from_at)} → ${fmtDT(lastLeave.to_at)}` : "No leave requests",
      icon: CalendarClock,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 text-xs font-semibold text-muted">
        <Link href="/staff/students" className="rounded-full bg-white/80 px-2.5 py-1 ring-1 ring-line hover:text-body">
          Students
        </Link>
        <span>›</span>
        <span className="text-body">{s.full_name}</span>
      </nav>

      {/* Profile header */}
      <section className="hero-mesh relative isolate animate-fade-up overflow-clip rounded-[28px] text-white shadow-[0_24px_50px_-24px] shadow-brand-900/50">
        <div className="mesh-grid pointer-events-none absolute inset-0 -z-10" aria-hidden />
        <div className="pointer-events-none absolute -right-16 -top-20 -z-10 size-72 rounded-full border border-white/[0.07]" aria-hidden />
        <div className="flex flex-col gap-6 px-6 pb-6 pt-6 sm:px-8 sm:pt-7 xl:flex-row xl:items-end xl:justify-between">
          <div className="flex min-w-0 flex-1 flex-col gap-5 sm:flex-row sm:items-end">
            <StudentPhoto id={s.id} name={s.full_name} v={s.photo_v} size="hero" square className="shrink-0 shadow-2xl ring-4 ring-white/80" />
            <div className="min-w-0 flex-1 pb-1">
              <div className="flex flex-wrap items-center gap-2">
                {s.out_since ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron-400 px-2.5 py-1 text-xs font-bold text-ink-900">
                    <DoorOpen className="size-3.5" /> Outside since {fmtDT(s.out_since)}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 px-2.5 py-1 text-xs font-bold text-emerald-200 ring-1 ring-emerald-300/30">
                    <span className="size-1.5 rounded-full bg-current" /> In the hostel
                  </span>
                )}
                {s.status !== "active" && <span className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-bold ring-1 ring-white/20">{st.label}</span>}
              </div>
              <h1 className="mt-2 font-display text-3xl font-medium leading-tight tracking-tight sm:text-[40px]">{s.full_name}</h1>
              <p className="mt-1 text-sm text-white/75">
                {s.reg_no}
                {s.course ? ` · ${s.course}` : ""}
                {s.year_of_study ? ` · ${ordinalYear(s.year_of_study)}` : ""}
                {s.department ? ` · ${s.department}` : ""}
              </p>
              <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
                <HeroChip>
                  <UtensilsCrossed className="size-3.5" /> {s.food_preference === "veg" ? "Veg" : "Non-veg"}
                </HeroChip>
                {s.blood_group && (
                  <HeroChip>
                    <Droplet className="size-3.5" /> {s.blood_group}
                  </HeroChip>
                )}
                {s.allergies && <HeroChip>Allergies: {s.allergies}</HeroChip>}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2 xl:justify-end">
            <QuickLink href={`tel:${s.mobile}`} icon={<Phone className="size-4" />}>
              Call student
            </QuickLink>
            {parent && (
              <QuickLink href={`tel:${parent.mobile}`} icon={<Phone className="size-4" />}>
                Call parent
              </QuickLink>
            )}
            {parent?.whatsapp && (
              <QuickLink href={`https://wa.me/91${parent.whatsapp}`} icon={<MessageCircle className="size-4" />} external>
                WhatsApp
              </QuickLink>
            )}
          </div>
        </div>
        <ProfileFacts facts={facts} />
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          {/* Room */}
          <Card className="overflow-hidden">
            <CardHeader title="Room" description={s.room_number ? `In ${s.block_name}${s.floor_name ? ` · ${s.floor_name}` : ""}` : "No bed allocated yet"} />
            {s.room_id ? (
              <Link href={`/staff/rooms/${s.room_id}`} className="group flex items-center gap-5 p-5 transition hover:bg-canvas/50">
                <div className="relative grid size-20 shrink-0 place-items-center rounded-3xl bg-gradient-to-br from-ink-800 to-ink-950 text-center text-white shadow-lg">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-ink-300">Room</p>
                    <p className="num font-display text-[22px] font-semibold leading-tight text-saffron-300">{s.room_number}</p>
                  </div>
                  <span className="absolute -bottom-2 rounded-full bg-saffron-400 px-2 py-0.5 text-[10px] font-bold text-ink-900 shadow">Bed {s.bed_no}</span>
                </div>
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-semibold text-body">{s.block_name}</p>
                  <p className="text-muted">{s.floor_name}</p>
                  <p className="mt-1 text-xs text-muted">In the hostel for {stayLength(s.joined_on)} · since {formatDate(s.joined_on)}</p>
                </div>
                <ArrowRight className="size-5 shrink-0 text-ink-300 transition group-hover:translate-x-1 group-hover:text-brand-600" />
              </Link>
            ) : (
              <p className="flex items-center gap-2 px-5 py-6 text-sm text-muted">
                <BedDouble className="size-4" /> Not allocated yet. The office assigns rooms.
              </p>
            )}
          </Card>

          {/* Gate trips */}
          <Card className="overflow-hidden">
            <CardHeader title="In and out" description="Recent trips recorded at the gate" />
            {moves.length === 0 ? (
              <p className="flex items-center gap-2 px-5 py-6 text-sm text-muted">
                <Route className="size-4" /> No trips recorded yet.
              </p>
            ) : (
              <ol className="relative px-5 py-4">
                <span className="absolute bottom-7 left-[39px] top-7 w-px bg-line" aria-hidden />
                {moves.map((m) => {
                  const out = m.direction === "out";
                  return (
                    <li key={m.id} className="relative flex items-center gap-3 py-2">
                      <span className={cn("relative grid size-10 shrink-0 place-items-center rounded-2xl ring-4 ring-white", out ? "bg-violet-50 text-violet-600" : "bg-brand-50 text-brand-600")}>
                        {out ? <DoorOpen className="size-[18px]" /> : <Home className="size-[18px]" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-body">{out ? "Went out" : "Came back"}</span>
                        {m.note && <span className="block truncate text-xs text-muted">{m.note}</span>}
                      </span>
                      <span className="shrink-0 text-right text-xs text-muted">
                        <span className="block font-semibold text-body">{fmtDT(m.moved_at)}</span>
                        {m.by && <span className="block">by {m.by}</span>}
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </Card>

          {/* Leave */}
          <Card className="overflow-hidden">
            <CardHeader title="Leave" description="Latest requests and their status" />
            {leaves.length === 0 ? (
              <p className="flex items-center gap-2 px-5 py-6 text-sm text-muted">
                <CalendarClock className="size-4" /> No leave requests.
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {leaves.map((l) => (
                  <li key={l.id} className="flex items-center gap-3 px-5 py-3.5">
                    <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-violet-50 text-violet-600 ring-1 ring-violet-100">
                      <CalendarClock className="size-[18px]" />
                    </span>
                    <div className="min-w-0 flex-1 text-sm">
                      <p className="font-semibold text-body">
                        {fmtDT(l.from_at)} → {fmtDT(l.to_at)}
                      </p>
                      <p className="truncate text-xs text-muted">
                        {l.leave_type_label} · {l.reason} · asked {formatDate(l.created_at, { day: "numeric", month: "short" })}
                      </p>
                    </div>
                    <LeaveBadge leave={l} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-6">
          <ParentCards parents={parents} />
          <DetailRows
            title="Details"
            rows={[
              ["Mobile", s.mobile],
              [
                "Email",
                <a key="e" href={`mailto:${s.email}`} className="inline-flex items-center gap-1.5 hover:text-brand-700">
                  <Mail className="size-3.5 shrink-0 text-ink-400" /> {s.email}
                </a>,
              ],
              ["Department", s.department],
              ["Food", s.food_preference === "veg" ? "Veg" : "Non-veg"],
              ["Blood group", s.blood_group],
              ["Allergies", s.allergies],
              ...extras.map((x) => [x.title, x.label] as [string, string]),
            ]}
          />
        </div>
      </div>
    </div>
  );
}
