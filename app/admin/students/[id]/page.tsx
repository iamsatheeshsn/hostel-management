import type { Metadata } from "next";
import { UserPhoto } from "@/components/student-photo";
import { UserPhotoButton } from "@/components/photo-forms";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BedDouble, CheckCircle2, Mail, MessageCircle, Pencil, Phone, RotateCcw, Smartphone } from "lucide-react";
import { query, queryOne } from "@/lib/db";
import { freeBeds } from "@/lib/hostel";
import { formatDate } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm";
import { DefinitionList, EmptyState, PageHeader } from "@/components/ui/misc";
import { Badge, STUDENT_STATUS } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { AllocateButton, ReleaseButton, VacateButton } from "./room-actions";
import { readmitAction, resetDeviceAction } from "../actions";
import { masterOptions, studentExtraLabels } from "@/lib/masters";
import { addDays, getMeals, localDate, MEAL_ABBR } from "@/lib/meals";
import { mealDay } from "@/lib/student";
import { MealDot } from "@/components/meal-chip";
import { LEAVE_SELECT, fmtDT, type LeaveRow } from "@/lib/leave";
import { LeaveBadge } from "@/components/leave-ui";
import { StudentPhoto } from "@/components/student-photo";
import { requirePage } from "@/lib/rbac";
import { perms } from "@/lib/rbac";

export const metadata: Metadata = { title: "Student" };

type Student = {
  id: number;
  full_name: string;
  reg_no: string;
  gender: string;
  dob: string | null;
  course: string | null;
  department: string | null;
  year_of_study: number | null;
  mobile: string;
  email: string;
  address: string | null;
  blood_group: string | null;
  food_preference: string;
  allergies: string | null;
  joined_on: string;
  status: string;
  left_on: string | null;
  exit_reason: string | null;
  last_login_at: string | null;
  device_id: string | null;
  device_bound_at: string | null;
  photo_v: number | null;
};

export default async function StudentProfile({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string; updated?: string }>;
}) {
  await requirePage("students");
  const [may, rooms] = await Promise.all([perms("students"), perms("rooms")]);
  const { id } = await params;
  const sp = await searchParams;
  const s = await queryOne<Student>(
    `SELECT s.*, u.last_login_at, IF(s.photo_path IS NULL, NULL, UNIX_TIMESTAMP(s.updated_at)) AS photo_v FROM students s JOIN users u ON u.id = s.user_id WHERE s.id = ?`,
    [Number(id)]
  );
  if (!s) notFound();

  const [room, history, parents] = await Promise.all([
    queryOne<{ room_id: number; room_number: string; bed_no: number; start_date: string; block_name: string; floor_name: string; room_type: string }>(
      `SELECT r.id AS room_id, r.room_number, bd.bed_no, ra.start_date, b.name AS block_name, f.name AS floor_name, r.room_type
         FROM room_allocations ra JOIN rooms r ON r.id = ra.room_id JOIN beds bd ON bd.id = ra.bed_id
         JOIN blocks b ON b.id = r.block_id JOIN floors f ON f.id = r.floor_id
        WHERE ra.student_id = ? AND ra.end_date IS NULL`,
      [s.id]
    ),
    query<{ id: number; room_id: number; room_number: string; bed_no: number; start_date: string; end_date: string | null; end_reason: string | null; block_code: string }>(
      `SELECT ra.id, r.id AS room_id, r.room_number, bd.bed_no, ra.start_date, ra.end_date, ra.end_reason, b.code AS block_code
         FROM room_allocations ra JOIN rooms r ON r.id = ra.room_id JOIN beds bd ON bd.id = ra.bed_id JOIN blocks b ON b.id = r.block_id
        WHERE ra.student_id = ? ORDER BY ra.start_date DESC, ra.id DESC`,
      [s.id]
    ),
    query<{ name: string; relation: string; mobile: string; whatsapp: string | null; email: string | null; is_primary: number; siblings: number; photo_v: number | null; user_id: number | null }>(
      `SELECT p.name, p.relation, p.mobile, p.whatsapp, p.email, sp.is_primary, IF(pu.photo_path IS NULL, NULL, UNIX_TIMESTAMP(pu.photo_updated_at)) AS photo_v, p.user_id,
              (SELECT COUNT(*) - 1 FROM student_parents x WHERE x.parent_id = p.id) AS siblings
         FROM parents p JOIN student_parents sp ON sp.parent_id = p.id LEFT JOIN users pu ON pu.id = p.user_id WHERE sp.student_id = ? ORDER BY sp.is_primary DESC`,
      [s.id]
    ),
  ]);
  const current = ["active", "on_leave"].includes(s.status);
  const meals = await getMeals();
  const week = await Promise.all(Array.from({ length: 7 }, (_, i) => addDays(localDate(), -i)).map(async (d) => ({ date: d, meals: await mealDay(s.id, d, meals) })));
  const leaves = await query<LeaveRow>(`${LEAVE_SELECT} WHERE l.student_id = ? ORDER BY l.from_at DESC LIMIT 5`, [s.id]);
  const taken = week.flatMap((d) => d.meals).filter((m) => m.state === "served").length;
  const missedCount = week.flatMap((d) => d.meals).filter((m) => m.state === "missed").length;
  const beds = current ? await freeBeds(s.gender) : [];
  const exitReasons = current ? await masterOptions("exit_reason") : [];
  const extraDetails = await studentExtraLabels(s.id);
  const st = STUDENT_STATUS[s.status];

  return (
    <>
      <PageHeader
        title={s.full_name}
        crumbs={[{ label: "Students", href: "/admin/students" }, { label: s.full_name }]}
        actions={
          <>
            {may.edit && (
              <LinkButton href={`/admin/students/${s.id}/edit`} variant="secondary">
                <Pencil className="size-4" /> Edit
              </LinkButton>
            )}
            {current && may.delete && <VacateButton studentId={s.id} name={s.full_name.split(" ")[0]} reasons={exitReasons} />}
            {s.status === "vacated" && may.edit && (
              <form action={readmitAction}>
                <input type="hidden" name="student_id" value={s.id} />
                <Button variant="secondary">
                  <RotateCcw className="size-4" /> Re-admit
                </Button>
              </form>
            )}
          </>
        }
      />

      {(sp.created || sp.updated) && (
        <div className="mb-5 flex animate-fade-up items-center gap-2.5 rounded-2xl bg-brand-50 px-4 py-3 text-sm font-medium text-brand-800 ring-1 ring-brand-200">
          <CheckCircle2 className="size-5 text-brand-600" />
          {sp.created ? "Student added. Student and parent logins were created. Allocate a room below." : "Changes saved."}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[340px_1fr]">
        {/* Identity card */}
        <div className="space-y-6">
          <Card className="overflow-hidden">
            <div className="hero-mesh h-24" />
            <div className="-mt-14 px-5 pb-5">
              <StudentPhoto id={s.id} name={s.full_name} v={s.photo_v} size="2xl" square className="ring-4 ring-white shadow-lg" />
              <h2 className="mt-3 text-lg font-semibold text-body">{s.full_name}</h2>
              <p className="text-sm text-muted">
                {s.reg_no} · {s.course ?? "—"}
                {s.year_of_study ? `, Year ${s.year_of_study}` : ""}
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <Badge tone={st.tone} dot>
                  {st.label}
                </Badge>
                <Badge tone={s.food_preference === "veg" ? "green" : "rose"}>{s.food_preference === "veg" ? "Veg" : "Non-veg"}</Badge>
                {s.blood_group && <Badge tone="slate">{s.blood_group}</Badge>}
              </div>
              <div className="mt-5 space-y-2.5 text-sm">
                <a href={`tel:${s.mobile}`} className="flex items-center gap-2.5 text-body hover:text-brand-700">
                  <Phone className="size-4 text-ink-400" /> {s.mobile}
                </a>
                <a href={`mailto:${s.email}`} className="flex items-center gap-2.5 break-all text-body hover:text-brand-700">
                  <Mail className="size-4 shrink-0 text-ink-400" /> {s.email}
                </a>
              </div>
              <div className="mt-5 flex items-center gap-3 rounded-2xl bg-canvas px-3.5 py-3">
                <Smartphone className="size-5 shrink-0 text-ink-400" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-body">Meal QR phone</p>
                  <p className="text-[11px] text-muted">{s.device_id ? `Linked ${formatDate(s.device_bound_at)}` : "Not linked yet"}</p>
                </div>
                {s.device_id && may.edit && (
                  <ConfirmButton
                    action={resetDeviceAction}
                    fields={{ student_id: s.id }}
                    tone="warning"
                    title="Unlink this phone?"
                    message={`${s.full_name}'s current meal QR stops working. The next phone they sign in on becomes their QR phone.`}
                    confirmLabel="Unlink phone"
                    className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                    label="Unlink phone and issue a new QR code"
                  >
                    Reset
                  </ConfirmButton>
                )}
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Parent / guardian" />
            <div className="divide-y divide-line">
              {parents.length === 0 && <p className="px-5 py-4 text-sm text-muted">No parent linked.</p>}
              {parents.map((p) => (
                <div key={p.mobile} className="space-y-2 px-5 py-4">
                  <div className="flex items-center gap-3">
                    {p.user_id ? <UserPhoto id={p.user_id} name={p.name} v={p.photo_v} size="lg" /> : null}
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-body">{p.name}</p>
                      <Badge tone="slate" className="mt-0.5 capitalize">{p.relation}</Badge>
                    </div>
                    {p.user_id && may.edit ? <UserPhotoButton userId={p.user_id} name={p.name} v={p.photo_v} /> : null}
                  </div>
                  <p className="flex items-center gap-2 text-sm text-muted">
                    <Phone className="size-3.5" /> {p.mobile}
                  </p>
                  {p.whatsapp && (
                    <a
                      href={`https://wa.me/91${p.whatsapp}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-2 text-sm font-medium text-brand-700 hover:underline"
                    >
                      <MessageCircle className="size-3.5" /> WhatsApp {p.whatsapp}
                    </a>
                  )}
                  {p.email && (
                    <p className="flex items-center gap-2 break-all text-sm text-muted">
                      <Mail className="size-3.5 shrink-0" /> {p.email}
                    </p>
                  )}
                  {p.siblings > 0 && <p className="text-xs text-saffron-700">Also parent of {p.siblings} other resident{p.siblings > 1 ? "s" : ""}</p>}
                </div>
              ))}
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          {/* Room */}
          <Card>
            <CardHeader
              title="Room"
              description={room ? `Since ${formatDate(room.start_date)}` : current ? "No bed allocated yet" : "Not a current resident"}
              action={
                current &&
                rooms.edit && (
                  <div className="flex gap-2">
                    {room && <ReleaseButton studentId={s.id} />}
                    <AllocateButton studentId={s.id} beds={beds} transfer={!!room} />
                  </div>
                )
              }
            />
            {room ? (
              <Link href={`/admin/rooms/${room.room_id}`} className="flex flex-wrap items-center gap-5 p-5 transition hover:bg-canvas/50">
                <div className="grid size-20 place-items-center rounded-2xl bg-ink-900 text-center text-white">
                  <div>
                    <p className="num text-2xl font-semibold text-saffron-300">{room.room_number}</p>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-ink-400">Room</p>
                  </div>
                </div>
                <DefinitionList
                  items={[
                    ["Block", room.block_name],
                    ["Floor", room.floor_name],
                    ["Bed", `Bed ${room.bed_no}`],
                    ["Type", room.room_type === "ac" ? "AC" : "Non-AC"],
                  ]}
                />
              </Link>
            ) : (
              <EmptyState
                icon={<BedDouble className="size-6" />}
                title={current ? "Waiting for a room" : s.status === "vacated" ? `Left the hostel on ${formatDate(s.left_on)}` : "No room"}
                description={current ? `${beds.length} free bed${beds.length === 1 ? "" : "s"} available for this student.` : s.exit_reason ?? undefined}
              />
            )}
          </Card>

          {/* Meals */}
          <Card>
            <CardHeader title="Meals · last 7 days" description={`${taken} taken · ${missedCount} booked but missed`} />
            <div className="overflow-x-auto px-5 py-4">
              <div className="grid min-w-[420px] grid-cols-[1fr_repeat(4,2.75rem)] gap-2 text-center text-[10px] font-bold uppercase tracking-wider text-muted">
                <span className="text-left">Day</span>
                {meals.map((m) => (
                  <span key={m.code}>{MEAL_ABBR[m.code]}</span>
                ))}
                {week.map((d) => (
                  <div key={d.date} className="contents">
                    <span className="py-1 text-left text-xs font-semibold normal-case tracking-normal text-body">{formatDate(d.date, { weekday: "short", day: "numeric" })}</span>
                    {d.meals.map((m) => (
                      <span key={m.code} className="flex justify-center">
                        <MealDot state={m.state} />
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </Card>

          {/* Leave */}
          <Card>
            <CardHeader title="Leave" description={s.status === "on_leave" ? "Currently outside the hostel" : "Latest requests"} action={<Link href="/admin/leave?tab=history" className="text-xs font-semibold text-brand-700">All leave →</Link>} />
            {leaves.length === 0 ? (
              <p className="px-5 py-5 text-sm text-muted">No leave requests yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {leaves.map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0 text-sm">
                      <p className="font-medium text-body">
                        {fmtDT(l.from_at)} → {fmtDT(l.to_at)}
                      </p>
                      <p className="truncate text-xs text-muted">
                        {l.reason}
                        {l.out_at ? ` · left ${fmtDT(l.out_at)}` : ""}
                        {l.in_at ? ` · back ${fmtDT(l.in_at)}` : ""}
                      </p>
                    </div>
                    <LeaveBadge leave={l} />
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Details */}
          <Card>
            <CardHeader title="Details" />
            <div className="p-5">
              <DefinitionList
                items={[
                  ["Gender", <span key="g" className="capitalize">{s.gender}</span>],
                  ["Date of birth", formatDate(s.dob)],
                  ["Department", s.department],
                  ["Joined hostel", formatDate(s.joined_on)],
                  ["Allergies / diet", s.allergies],
                  ["Last app login", s.last_login_at ? formatDate(s.last_login_at, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "Never"],
                  ["Address", s.address],
                  ...extraDetails.map((x) => [x.title, x.label] as [string, string]),
                ]}
              />
            </div>
          </Card>

          {/* History */}
          <Card>
            <CardHeader title="Room history" description="Every room this student has stayed in" />
            {history.length === 0 ? (
              <p className="px-5 py-6 text-sm text-muted">No room history yet.</p>
            ) : (
              <ol className="relative space-y-0 px-5 py-4">
                {history.map((h, i) => (
                  <li key={h.id} className="relative flex gap-4 pb-5 last:pb-0">
                    {i < history.length - 1 && <span className="absolute left-[9px] top-6 h-[calc(100%-12px)] w-px bg-line" />}
                    <span className={`mt-1 size-[19px] shrink-0 rounded-full border-4 ${h.end_date ? "border-line bg-white" : "border-brand-100 bg-brand-500"}`} />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-body">
                        <Link href={`/admin/rooms/${h.room_id}`} className="hover:underline">
                          Room {h.room_number}
                        </Link>{" "}
                        <span className="font-normal text-muted">
                          · Block {h.block_code} · Bed {h.bed_no}
                        </span>
                      </p>
                      <p className="text-xs text-muted">
                        {formatDate(h.start_date)} → {h.end_date ? formatDate(h.end_date) : "Present"}
                        {h.end_reason && ` · ${h.end_reason}`}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
