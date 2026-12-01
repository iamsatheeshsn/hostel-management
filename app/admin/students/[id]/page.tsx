import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  BedDouble,
  CalendarDays,
  CheckCircle2,
  DoorOpen,
  Droplet,
  Fan,
  History,
  Mail,
  MessageCircle,
  Pencil,
  Phone,
  RotateCcw,
  Smartphone,
  Snowflake,
  UserRound,
  UtensilsCrossed,
} from "lucide-react";
import { query, queryOne } from "@/lib/db";
import { freeBeds } from "@/lib/hostel";
import { cn, formatDate } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm";
import { Badge, STUDENT_STATUS } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { AllocateButton, ReleaseButton, VacateButton } from "./room-actions";
import { readmitAction, resetDeviceAction } from "../actions";
import { masterOptions, studentExtraLabels } from "@/lib/masters";
import { addDays, getMeals, localDate, MEAL_ABBR } from "@/lib/meals";
import { mealDay } from "@/lib/student";
import { MEAL_STATE, MealDot } from "@/components/meal-chip";
import { LEAVE_SELECT, fmtDT, type LeaveRow } from "@/lib/leave";
import { LeaveBadge } from "@/components/leave-ui";
import { StudentPhoto, UserPhoto } from "@/components/student-photo";
import { UserPhotoButton } from "@/components/photo-forms";
import { perms, requirePage } from "@/lib/rbac";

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
  out_since: string | null;
  left_on: string | null;
  exit_reason: string | null;
  last_login_at: string | null;
  device_id: string | null;
  device_bound_at: string | null;
  photo_v: number | null;
};

/** "4 months", "12 days", "1.5 years" */
function since(from: string | null, to?: string | null) {
  if (!from) return "";
  const days = Math.max(0, Math.round(((to ? new Date(to) : new Date()).getTime() - new Date(from).getTime()) / 86_400_000));
  if (days < 31) return `${days} day${days === 1 ? "" : "s"}`;
  const months = Math.round(days / 30.4);
  if (months < 12) return `${months} month${months === 1 ? "" : "s"}`;
  const years = (days / 365).toFixed(1).replace(/\.0$/, "");
  return `${years} year${years === "1" ? "" : "s"}`;
}
const ordinalYear = (y: number) => `${y}${["th", "st", "nd", "rd"][y] ?? "th"} year`;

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
    queryOne<{ room_id: number; room_number: string; bed_no: number; start_date: string; block_name: string; floor_name: string; room_type: string; roommates: string | null }>(
      `SELECT r.id AS room_id, r.room_number, bd.bed_no, ra.start_date, b.name AS block_name, f.name AS floor_name, r.room_type,
              (SELECT GROUP_CONCAT(x.full_name ORDER BY x.full_name SEPARATOR ', ') FROM room_allocations o JOIN students x ON x.id = o.student_id
                WHERE o.room_id = ra.room_id AND o.end_date IS NULL AND o.student_id <> ra.student_id) AS roommates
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
  const allMeals = week.flatMap((d) => d.meals);
  const taken = allMeals.filter((m) => m.state === "served").length;
  const missedCount = allMeals.filter((m) => m.state === "missed").length;
  const booked = taken + missedCount;
  const beds = current ? await freeBeds(s.gender) : [];
  const exitReasons = current ? await masterOptions("exit_reason") : [];
  const extraDetails = await studentExtraLabels(s.id);
  const st = STUDENT_STATUS[s.status];
  const parent = parents[0];
  const TypeIcon = room?.room_type === "ac" ? Snowflake : Fan;

  const facts = [
    {
      label: "Room",
      value: room ? `${room.room_number} · Bed ${room.bed_no}` : current ? "Waiting" : "—",
      sub: room ? room.block_name : current ? "No bed yet" : s.status === "vacated" ? "Left the hostel" : "",
      icon: BedDouble,
      href: room ? `/admin/rooms/${room.room_id}` : undefined,
    },
    { label: "In the hostel", value: since(s.joined_on) || "—", sub: `Since ${formatDate(s.joined_on)}`, icon: CalendarDays },
    { label: "Meals · 7 days", value: `${taken} taken`, sub: missedCount ? `${missedCount} booked but missed` : booked ? "None missed" : "Nothing booked", icon: UtensilsCrossed, alert: missedCount > 0 },
    {
      label: "Student app",
      value: s.last_login_at ? formatDate(s.last_login_at, { day: "numeric", month: "short" }) : "Never",
      sub: s.device_id ? "QR phone linked" : "No QR phone yet",
      icon: Smartphone,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 text-xs font-semibold text-muted">
        <Link href="/admin/students" className="rounded-full bg-white/80 px-2.5 py-1 ring-1 ring-line hover:text-body">
          Students
        </Link>
        <span>›</span>
        <span className="text-body">{s.full_name}</span>
      </nav>

      {(sp.created || sp.updated) && (
        <div className="flex animate-fade-up items-center gap-2.5 rounded-2xl bg-brand-50 px-4 py-3 text-sm font-medium text-brand-800 ring-1 ring-brand-200">
          <CheckCircle2 className="size-5 text-brand-600" />
          {sp.created ? "Student added. Student and parent logins were created. Allocate a room below." : "Changes saved."}
        </div>
      )}

      {/* Profile header */}
      <section className="hero-mesh relative isolate animate-fade-up overflow-clip rounded-[28px] text-white shadow-[0_24px_50px_-24px] shadow-brand-900/50">
        <div className="mesh-grid pointer-events-none absolute inset-0 -z-10" aria-hidden />
        <div className="pointer-events-none absolute -right-16 -top-20 -z-10 size-72 rounded-full border border-white/[0.07]" aria-hidden />
        <div className="flex flex-col gap-6 px-6 pb-6 pt-6 sm:px-8 sm:pt-7 xl:flex-row xl:items-end xl:justify-between">
          <div className="flex min-w-0 flex-1 flex-col gap-5 sm:flex-row sm:items-end">
            <StudentPhoto id={s.id} name={s.full_name} v={s.photo_v} size="hero" square className="shrink-0 shadow-2xl ring-4 ring-white/80" />
            <div className="min-w-0 flex-1 pb-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold", s.status === "active" ? "bg-emerald-400/20 text-emerald-200 ring-1 ring-emerald-300/30" : s.status === "on_leave" ? "bg-saffron-400 text-ink-900" : "bg-white/15 text-white ring-1 ring-white/20")}>
                  <span className="size-1.5 rounded-full bg-current" /> {st.label}
                </span>
                {s.out_since && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-400/25 px-2.5 py-1 text-xs font-bold text-violet-100 ring-1 ring-violet-300/30">
                    <DoorOpen className="size-3.5" /> Outside since {fmtDT(s.out_since)}
                  </span>
                )}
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
                <HeroChip>
                  <UserRound className="size-3.5" /> <span className="capitalize">{s.gender}</span>
                </HeroChip>
                {s.allergies && <HeroChip>Allergies: {s.allergies}</HeroChip>}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-col gap-3 xl:items-end">
            <div className="flex flex-wrap gap-2">
              {may.edit && (
                <LinkButton href={`/admin/students/${s.id}/edit`} variant="secondary" className="border-transparent">
                  <Pencil className="size-4" /> Edit
                </LinkButton>
              )}
              {current && may.delete && <VacateButton studentId={s.id} name={s.full_name.split(" ")[0]} reasons={exitReasons} />}
              {s.status === "vacated" && may.edit && (
                <form action={readmitAction}>
                  <input type="hidden" name="student_id" value={s.id} />
                  <Button className="bg-saffron-400 text-ink-900 hover:bg-saffron-300">
                    <RotateCcw className="size-4" /> Re-admit
                  </Button>
                </form>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <QuickLink href={`tel:${s.mobile}`} icon={<Phone className="size-4" />}>
                Call
              </QuickLink>
              <QuickLink href={`mailto:${s.email}`} icon={<Mail className="size-4" />}>
                Email
              </QuickLink>
              {parent?.whatsapp && (
                <QuickLink href={`https://wa.me/91${parent.whatsapp}`} icon={<MessageCircle className="size-4" />} external>
                  Parent
                </QuickLink>
              )}
            </div>
          </div>
        </div>

        {/* Key facts */}
        <div className="grid grid-cols-1 border-t border-white/10 bg-black/15 sm:grid-cols-2 xl:grid-cols-4">
          {facts.map((f, i) => {
            const body = (
              <>
                <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-white/10 text-saffron-300 ring-1 ring-white/10">
                  <f.icon className="size-[18px]" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[10.5px] font-bold uppercase tracking-[0.12em] text-white/55">{f.label}</span>
                  <span className="block truncate text-[15px] font-semibold">{f.value}</span>
                  <span className={cn("block truncate text-[11px]", f.alert ? "font-semibold text-rose-200" : "text-white/60")}>{f.sub}</span>
                </span>
              </>
            );
            // One per row on phones, 2 × 2 on tablets, one row on wide screens, with thin dividers between
    const cls = cn(
      "flex items-center gap-3 border-white/10 px-5 py-4 sm:px-6",
      i > 0 && "border-t",
      i === 1 && "sm:border-t-0",
      i % 2 === 1 && "sm:border-l",
      i > 0 && "xl:border-l xl:border-t-0"
    );
            return f.href ? (
              <Link key={f.label} href={f.href} className={cn(cls, "transition hover:bg-white/5")}>
                {body}
              </Link>
            ) : (
              <div key={f.label} className={cls}>
                {body}
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          {/* Room */}
          <Card className="overflow-hidden">
            <CardHeader
              title="Room"
              description={room ? `Since ${formatDate(room.start_date)} · ${since(room.start_date)}` : current ? "No bed allocated yet" : "Not a current resident"}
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
              <Link href={`/admin/rooms/${room.room_id}`} className="group flex flex-col gap-5 p-5 transition hover:bg-canvas/50 sm:flex-row sm:items-center">
                <div className="relative grid size-24 shrink-0 place-items-center rounded-3xl bg-gradient-to-br from-ink-800 to-ink-950 text-center text-white shadow-lg">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-ink-300">Room</p>
                    <p className="num font-display text-[26px] font-semibold leading-tight text-saffron-300">{room.room_number}</p>
                  </div>
                  <span className="absolute -bottom-2 rounded-full bg-saffron-400 px-2 py-0.5 text-[10px] font-bold text-ink-900 shadow">Bed {room.bed_no}</span>
                </div>
                <div className="grid min-w-0 flex-1 grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
                  <Fact label="Block" value={room.block_name} />
                  <Fact label="Floor" value={room.floor_name} />
                  <Fact
                    label="Type"
                    value={
                      <span className="inline-flex items-center gap-1.5">
                        <TypeIcon className="size-3.5 text-ink-400" /> {room.room_type === "ac" ? "AC" : "Non-AC"}
                      </span>
                    }
                  />
                  <div className="col-span-2 sm:col-span-3">
                    <Fact label="Roommates" value={room.roommates || "Nobody else yet"} />
                  </div>
                </div>
                <ArrowRight className="hidden size-5 shrink-0 text-ink-300 transition group-hover:translate-x-1 group-hover:text-brand-600 sm:block" />
              </Link>
            ) : (
              <div className="flex flex-col items-center px-5 py-8 text-center">
                <span className="grid size-14 place-items-center rounded-full bg-canvas text-ink-400 ring-1 ring-line">
                  <BedDouble className="size-6" />
                </span>
                <p className="mt-3 font-semibold text-body">{current ? "Waiting for a room" : s.status === "vacated" ? `Left the hostel on ${formatDate(s.left_on)}` : "No room"}</p>
                <p className="mt-1 text-sm text-muted">{current ? `${beds.length} free bed${beds.length === 1 ? "" : "s"} available for this student.` : s.exit_reason ?? ""}</p>
              </div>
            )}
          </Card>

          {/* Meals */}
          <Card className="overflow-hidden">
            <CardHeader
              title="Meals · last 7 days"
              description={booked ? `${taken} of ${booked} booked meals taken` : "No meals booked in the last 7 days"}
              action={
                booked ? (
                  <span className={cn("rounded-full px-2.5 py-1 text-xs font-bold", missedCount ? "bg-rose-50 text-rose-700 ring-1 ring-rose-200" : "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200")}>
                    {Math.round((taken / booked) * 100)}% taken
                  </span>
                ) : undefined
              }
            />
            <div className="overflow-x-auto px-5 pb-2 pt-4">
              <div className="grid min-w-[420px] grid-cols-[1fr_repeat(4,3rem)] gap-x-2 gap-y-1.5 text-center text-[10px] font-bold uppercase tracking-wider text-muted">
                <span className="text-left">Day</span>
                {meals.map((m) => (
                  <span key={m.code}>{MEAL_ABBR[m.code]}</span>
                ))}
                {week.map((d, i) => (
                  <div key={d.date} className="contents">
                    <span className={cn("flex items-center py-1 text-left text-xs font-semibold normal-case tracking-normal", i === 0 ? "text-brand-700" : "text-body")}>
                      {i === 0 ? "Today" : formatDate(d.date, { weekday: "short", day: "numeric" })}
                    </span>
                    {d.meals.map((m) => (
                      <span key={m.code} className="flex justify-center">
                        <MealDot state={m.state} title={`${m.name}: ${MEAL_STATE[m.state].label}${m.servedAt ? ` at ${m.servedAt.slice(11, 16)}` : ""}`} />
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-2 border-t border-line px-5 py-3 text-xs text-muted">
              {(["served", "booked", "missed", "skipped"] as const).map((k) => (
                <span key={k} className="inline-flex items-center gap-1.5">
                  <span className={cn("size-3 rounded", MEAL_STATE[k].cls)} /> {MEAL_STATE[k].label}
                </span>
              ))}
            </div>
          </Card>

          {/* Leave */}
          <Card className="overflow-hidden">
            <CardHeader
              title="Leave"
              description={s.status === "on_leave" ? "Currently outside the hostel" : "Latest requests"}
              action={
                <Link href="/admin/leave?tab=history" className="text-xs font-semibold text-brand-700 hover:underline">
                  All leave →
                </Link>
              }
            />
            {leaves.length === 0 ? (
              <p className="flex items-center gap-2 px-5 py-5 text-sm text-muted">
                <DoorOpen className="size-4" /> No leave requests yet.
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {leaves.map((l) => (
                  <li key={l.id} className="flex items-center gap-3 px-5 py-3.5">
                    <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-violet-50 text-violet-600 ring-1 ring-violet-100">
                      <DoorOpen className="size-[18px]" />
                    </span>
                    <div className="min-w-0 flex-1 text-sm">
                      <p className="font-semibold text-body">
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

          {/* Room history */}
          <Card className="overflow-hidden">
            <CardHeader title="Room history" description="Every room this student has stayed in" />
            {history.length === 0 ? (
              <p className="flex items-center gap-2 px-5 py-6 text-sm text-muted">
                <History className="size-4" /> No room history yet.
              </p>
            ) : (
              <ol className="relative px-5 py-4">
                {history.map((h, i) => (
                  <li key={h.id} className="relative flex gap-4 pb-5 last:pb-0">
                    {i < history.length - 1 && <span className="absolute left-[9px] top-6 h-[calc(100%-12px)] w-px bg-line" />}
                    <span className={cn("mt-1 size-[19px] shrink-0 rounded-full border-4", h.end_date ? "border-line bg-white" : "border-brand-100 bg-brand-500")} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-body">
                        <Link href={`/admin/rooms/${h.room_id}`} className="hover:text-brand-700">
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
                    <span className={cn("h-fit shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1", h.end_date ? "bg-canvas text-muted ring-line" : "bg-brand-50 text-brand-700 ring-brand-100")}>
                      {since(h.start_date, h.end_date)}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-6">
          {/* Parents */}
          <Card className="overflow-hidden">
            <CardHeader title="Parent / guardian" description={parents.length > 1 ? `${parents.length} linked` : undefined} />
            <div className="divide-y divide-line">
              {parents.length === 0 && <p className="px-5 py-4 text-sm text-muted">No parent linked.</p>}
              {parents.map((p) => (
                <div key={p.mobile} className="px-5 py-4">
                  <div className="flex items-center gap-3">
                    {p.user_id ? <UserPhoto id={p.user_id} name={p.name} v={p.photo_v} size="lg" /> : null}
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-body">{p.name}</p>
                      <p className="text-xs text-muted">
                        <span className="capitalize">{p.relation}</span>
                        {p.is_primary ? " · main contact" : ""}
                      </p>
                    </div>
                    {p.user_id && may.edit ? <UserPhotoButton userId={p.user_id} name={p.name} v={p.photo_v} /> : null}
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <a href={`tel:${p.mobile}`} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-canvas text-xs font-semibold text-body ring-1 ring-line hover:text-brand-700">
                      <Phone className="size-3.5" /> {p.mobile}
                    </a>
                    {p.whatsapp ? (
                      <a href={`https://wa.me/91${p.whatsapp}`} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#e7f8ee] text-xs font-semibold text-[#128c4a] ring-1 ring-[#bfe9cf] hover:brightness-95">
                        <MessageCircle className="size-3.5" /> WhatsApp
                      </a>
                    ) : (
                      <span className="inline-flex h-9 items-center justify-center rounded-xl bg-canvas text-xs text-muted ring-1 ring-line">No WhatsApp</span>
                    )}
                  </div>
                  {p.email && (
                    <a href={`mailto:${p.email}`} className="mt-2 flex items-center gap-2 break-all text-xs text-muted hover:text-brand-700">
                      <Mail className="size-3.5 shrink-0" /> {p.email}
                    </a>
                  )}
                  {p.siblings > 0 && <p className="mt-2 text-xs font-medium text-saffron-700">Also parent of {p.siblings} other resident{p.siblings > 1 ? "s" : ""}</p>}
                </div>
              ))}
            </div>
          </Card>

          {/* Meal QR phone */}
          <Card className="overflow-hidden">
            <div className="flex items-center gap-3.5 p-5">
              <span className={cn("grid size-12 shrink-0 place-items-center rounded-2xl", s.device_id ? "bg-brand-50 text-brand-600 ring-1 ring-brand-100" : "bg-canvas text-ink-400 ring-1 ring-line")}>
                <Smartphone className="size-6" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-body">Meal QR phone</p>
                <p className="text-xs text-muted">{s.device_id ? `Linked on ${formatDate(s.device_bound_at)}` : "Links to the first phone the student signs in on"}</p>
              </div>
              {s.device_id && may.edit && (
                <ConfirmButton
                  action={resetDeviceAction}
                  fields={{ student_id: s.id }}
                  tone="warning"
                  title="Unlink this phone?"
                  message={`${s.full_name}'s current meal QR stops working. The next phone they sign in on becomes their QR phone.`}
                  confirmLabel="Unlink phone"
                  className="rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 ring-1 ring-rose-200 hover:bg-rose-50"
                  label="Unlink phone and issue a new QR code"
                >
                  Reset
                </ConfirmButton>
              )}
            </div>
          </Card>

          {/* Details */}
          <Card className="overflow-hidden">
            <CardHeader title="Personal details" />
            <dl className="divide-y divide-line text-sm">
              {(
                [
                  ["Mobile", s.mobile],
                  ["Email", s.email],
                  ["Date of birth", s.dob ? formatDate(s.dob) : null],
                  ["Department", s.department],
                  ["Joined hostel", formatDate(s.joined_on)],
                  ["Allergies / diet", s.allergies],
                  ["Address", s.address],
                  ...extraDetails.map((x) => [x.title, x.label] as [string, string]),
                ] as [string, string | null][]
              ).map(([k, v]) => (
                <div key={k} className="flex gap-4 px-5 py-3">
                  <dt className="w-28 shrink-0 text-muted">{k}</dt>
                  <dd className="min-w-0 flex-1 break-words font-medium text-body">{v || "—"}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </div>
      </div>
    </div>
  );
}

function HeroChip({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-white/90 ring-1 ring-white/15">{children}</span>;
}

function QuickLink({ href, icon, external, children }: { href: string; icon: React.ReactNode; external?: boolean; children: React.ReactNode }) {
  return (
    <a
      href={href}
      {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white/10 px-3.5 text-sm font-semibold text-white ring-1 ring-white/20 backdrop-blur transition hover:bg-white/20"
    >
      {icon}
      {children}
    </a>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">{label}</p>
      <p className="mt-0.5 truncate text-sm font-semibold text-body">{value}</p>
    </div>
  );
}
