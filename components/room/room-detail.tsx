import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, BedDouble, Boxes, CalendarDays, DoorOpen, Fan, History, Phone, Snowflake, StickyNote, UserRound, Users, Wrench } from "lucide-react";
import { query, queryOne } from "@/lib/db";
import { GENDER_FOR_BLOCK, unallocatedStudents } from "@/lib/hostel";
import { COMPLAINT_STATUS, OPEN_STATUSES, type ComplaintStatus } from "@/lib/complaints";
import { can, perms } from "@/lib/rbac";
import { cn, formatDate } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge, ROOM_STATUS } from "@/components/ui/badge";
import { StudentPhoto } from "@/components/student-photo";
import { ReadOnly } from "@/components/ui/read-only";
import { RoomAssets } from "@/components/assets/room-assets";
import { ReleaseButton } from "@/app/admin/students/[id]/room-actions";
import { BedAllocateForm, RoomSettingsForm } from "@/app/admin/rooms/[id]/room-forms";

type Room = {
  id: number;
  room_number: string;
  room_type: string;
  capacity: number;
  status: string;
  notes: string | null;
  block_id: number;
  block_name: string;
  block_code: string;
  block_gender: string;
  floor_name: string;
};
type Bed = {
  bed_id: number;
  bed_no: number;
  student_id: number | null;
  full_name: string | null;
  reg_no: string | null;
  course: string | null;
  year_of_study: number | null;
  mobile: string | null;
  food_preference: string | null;
  student_status: string | null;
  out_since: string | null;
  photo_v: number | null;
  start_date: string | null;
};

/** "4 months", "12 days", "1.5 years" */
function stayLength(from: string, to?: string | null) {
  const days = Math.max(0, Math.round(((to ? new Date(to) : new Date()).getTime() - new Date(from).getTime()) / 86_400_000));
  if (days < 31) return `${days} day${days === 1 ? "" : "s"}`;
  const months = Math.round(days / 30.4);
  if (months < 12) return `${months} month${months === 1 ? "" : "s"}`;
  const years = (days / 365).toFixed(1).replace(/\.0$/, "");
  return `${years} year${years === "1" ? "" : "s"}`;
}

const ordinalYear = (y: number) => `${y}${["th", "st", "nd", "rd"][y] ?? "th"} year`;

/**
 * The room page, shared by the Admin Console (allocate, release, room settings) and the Hostel Staff
 * portal (read-only, with phone numbers for the gate). What can be changed follows the role.
 */
export async function RoomDetail({ roomId, portal }: { roomId: number; portal: "admin" | "staff" }) {
  const room = await queryOne<Room>(
    `SELECT r.id, r.room_number, r.room_type, r.capacity, r.status, r.notes, b.id AS block_id, b.name AS block_name, b.code AS block_code,
            b.gender AS block_gender, f.name AS floor_name
       FROM rooms r JOIN blocks b ON b.id = r.block_id JOIN floors f ON f.id = r.floor_id WHERE r.id = ?`,
    [roomId]
  );
  if (!room) notFound();

  const office = portal === "admin";
  const [may, seeComplaints, seeAssets] = await Promise.all([perms("rooms"), office ? can("complaints") : Promise.resolve(false), can("assets")]);
  const canEdit = office && may.edit;

  const [beds, history, assetStats, complaints] = await Promise.all([
    query<Bed>(
      `SELECT bd.id AS bed_id, bd.bed_no, s.id AS student_id, s.full_name, s.reg_no, s.course, s.year_of_study, s.mobile, s.food_preference,
              s.status AS student_status, s.out_since, IF(s.photo_path IS NULL, NULL, UNIX_TIMESTAMP(s.updated_at)) AS photo_v, ra.start_date
         FROM beds bd
         LEFT JOIN room_allocations ra ON ra.bed_id = bd.id AND ra.end_date IS NULL
         LEFT JOIN students s ON s.id = ra.student_id
        WHERE bd.room_id = ? AND bd.bed_no <= ? ORDER BY bd.bed_no`,
      [room.id, room.capacity]
    ),
    query<{ id: number; student_id: number; full_name: string; photo_v: number | null; bed_no: number; start_date: string; end_date: string; end_reason: string | null }>(
      `SELECT ra.id, s.id AS student_id, s.full_name, IF(s.photo_path IS NULL, NULL, UNIX_TIMESTAMP(s.updated_at)) AS photo_v, bd.bed_no,
              ra.start_date, ra.end_date, ra.end_reason
         FROM room_allocations ra JOIN students s ON s.id = ra.student_id JOIN beds bd ON bd.id = ra.bed_id
        WHERE ra.room_id = ? AND ra.end_date IS NOT NULL ORDER BY ra.end_date DESC LIMIT 12`,
      [room.id]
    ),
    queryOne<{ n: number; bad: number }>("SELECT COUNT(*) AS n, SUM(status IN ('repair','damaged')) AS bad FROM assets WHERE room_id = ? AND status <> 'disposed'", [room.id]),
    seeComplaints
      ? query<{ id: number; ticket_no: string; title: string; status: ComplaintStatus; priority: string; created_at: string }>(
          "SELECT id, ticket_no, title, status, priority, created_at FROM complaints WHERE room_id = ? ORDER BY id DESC LIMIT 5",
          [room.id]
        )
      : Promise.resolve([]),
  ]);
  const waiting = canEdit && room.status === "active" ? await unallocatedStudents(GENDER_FOR_BLOCK[room.block_gender]) : [];

  const st = ROOM_STATUS[room.status];
  const active = room.status === "active";
  const filled = beds.filter((b) => b.student_id).length;
  const free = room.capacity - filled;
  const outside = beds.filter((b) => b.out_since).length;
  const openComplaints = complaints.filter((c) => OPEN_STATUSES.includes(c.status)).length;
  const studentHref = (id: number) => (office ? `/admin/students/${id}` : `/staff/students/${id}`);
  const roomsHref = office ? `/admin/rooms?block=${room.block_id}` : `/staff/rooms?block=${room.block_id}`;
  const TypeIcon = room.room_type === "ac" ? Snowflake : Fan;

  const stats = [
    { label: "Residents", value: filled, sub: `of ${room.capacity} bed${room.capacity === 1 ? "" : "s"}`, icon: Users, tint: "from-violet-400 to-fuchsia-600" },
    { label: "Free beds", value: active ? free : 0, sub: active ? (free ? "Ready to allocate" : "Room is full") : "Allocation paused", icon: BedDouble, tint: "from-emerald-400 to-teal-600" },
    {
      label: "Assets",
      value: Number(assetStats?.n ?? 0),
      sub: Number(assetStats?.bad ?? 0) ? `${assetStats!.bad} need repair` : "All in order",
      icon: Boxes,
      tint: "from-amber-300 to-orange-500",
      alert: Number(assetStats?.bad ?? 0) > 0,
    },
    office && seeComplaints
      ? { label: "Open complaints", value: openComplaints, sub: complaints.length ? `${complaints.length} recent in total` : "None reported", icon: Wrench, tint: "from-rose-400 to-pink-600", alert: openComplaints > 0 }
      : { label: "Outside", value: outside, sub: outside ? "Checked out at the gate" : "Everyone is in", icon: DoorOpen, tint: "from-sky-400 to-blue-600", alert: false },
  ];

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 text-xs font-semibold text-muted">
        <Link href={roomsHref} className="rounded-full bg-white/80 px-2.5 py-1 ring-1 ring-line hover:text-body">
          Rooms
        </Link>
        <span>›</span>
        <span>{room.block_name}</span>
        <span>›</span>
        <span className="text-body">Room {room.room_number}</span>
      </nav>

      {/* Hero */}
      <section className="hero-mesh relative isolate animate-fade-up overflow-clip rounded-[28px] px-6 py-6 text-white shadow-[0_24px_50px_-24px] shadow-brand-900/50 sm:px-8 sm:py-7">
        <div className="mesh-grid pointer-events-none absolute inset-0 -z-10" aria-hidden />
        <div className="pointer-events-none absolute -right-16 -top-20 -z-10 size-72 rounded-full border border-white/[0.07]" aria-hidden />
        <div className="flex flex-col gap-6 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex min-w-0 items-center gap-5">
            <div className="relative grid size-16 shrink-0 place-items-center rounded-3xl bg-white/12 ring-1 ring-white/20 backdrop-blur sm:size-20">
              <DoorOpen className="size-8 text-saffron-300 sm:size-9" />
              <span className="absolute -bottom-2 rounded-full bg-saffron-400 px-2 py-0.5 text-[10px] font-bold text-ink-900 shadow">Block {room.block_code}</span>
            </div>
            <div className="min-w-0">
              <h1 className="whitespace-nowrap font-display text-3xl font-medium tracking-tight sm:text-[38px]">Room {room.room_number}</h1>
              <p className="mt-1 text-sm text-white/70">
                {room.block_name} · {room.floor_name}
              </p>
              <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
                <HeroChip>
                  <TypeIcon className="size-3.5" /> {room.room_type === "ac" ? "AC" : "Non-AC"}
                </HeroChip>
                <HeroChip>
                  <BedDouble className="size-3.5" /> {room.capacity} bed{room.capacity === 1 ? "" : "s"}
                </HeroChip>
                <HeroChip>
                  <UserRound className="size-3.5" /> <span className="capitalize">{room.block_gender}</span> block
                </HeroChip>
                <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1", active ? "bg-emerald-400/20 text-emerald-200 ring-1 ring-emerald-300/30" : "bg-saffron-400 text-ink-900")}>
                  <span className="size-1.5 rounded-full bg-current" /> {st.label}
                </span>
              </div>
            </div>
          </div>

          {/* Occupancy */}
          <div className="w-full shrink-0 rounded-3xl bg-black/15 p-4 ring-1 ring-white/10 xl:w-72">
            <div className="flex items-end justify-between">
              <p className="text-xs font-semibold text-white/65">Occupancy</p>
              <p className="font-display text-3xl font-semibold leading-none">
                <span className="text-saffron-300">{filled}</span>
                <span className="text-white/50">/{room.capacity}</span>
              </p>
            </div>
            <div className="mt-3 flex gap-1.5">
              {beds.map((b) => (
                <span
                  key={b.bed_id}
                  title={b.full_name ? `Bed ${b.bed_no}: ${b.full_name}` : `Bed ${b.bed_no}: free`}
                  className={cn("h-2.5 flex-1 rounded-full", b.student_id ? (b.out_since ? "bg-sky-300" : "bg-saffron-300") : "border border-dashed border-white/40")}
                />
              ))}
            </div>
            <p className="mt-2.5 text-xs text-white/65">
              {!active ? "New allocations are paused" : free ? `${free} bed${free === 1 ? "" : "s"} free` : "Full"}
              {outside ? ` · ${outside} outside now` : ""}
            </p>
          </div>
        </div>
      </section>

      {!active && (
        <div className="stripes flex items-center gap-3 rounded-2xl border border-saffron-300 bg-saffron-50 px-4 py-3 text-sm font-medium text-saffron-800">
          <Wrench className="size-4 shrink-0" /> This room is marked <b>{st.label.toLowerCase()}</b>. New allocations are paused until it is active again.
        </div>
      )}

      {/* Quick stats */}
      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="flex items-center gap-3.5 px-4 py-4">
            <span className={cn("grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-md", s.tint)}>
              <s.icon className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-muted">{s.label}</p>
              <p className="num text-2xl font-semibold leading-tight text-ink-900">{s.value}</p>
              <p className={cn("truncate text-[11px]", s.alert ? "font-semibold text-rose-600" : "text-muted")}>{s.sub}</p>
            </div>
          </Card>
        ))}
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          {/* Beds */}
          <Card className="overflow-hidden">
            <CardHeader title="Beds" description={`${filled} of ${room.capacity} filled${outside ? ` · ${outside} outside the hostel now` : ""}`} />
            <div className="grid gap-4 p-5 md:grid-cols-2 2xl:grid-cols-3">
              {beds.map((b) =>
                b.student_id ? (
                  <div key={b.bed_id} className="flex flex-col rounded-3xl border border-line bg-gradient-to-b from-white to-canvas/40 p-4 shadow-sm">
                    <div className="flex items-center justify-between">
                      <BedTag no={b.bed_no} />
                      {b.out_since ? (
                        <Badge tone="violet" dot>
                          Outside
                        </Badge>
                      ) : b.student_status === "on_leave" ? (
                        <Badge tone="amber" dot>
                          On leave
                        </Badge>
                      ) : b.student_status === "suspended" ? (
                        <Badge tone="rose" dot>
                          Suspended
                        </Badge>
                      ) : (
                        <Badge tone="green" dot>
                          In hostel
                        </Badge>
                      )}
                    </div>
                    <Link href={studentHref(b.student_id)} className="group mt-4 flex items-center gap-3.5">
                      <StudentPhoto id={b.student_id} name={b.full_name!} v={b.photo_v} size="xl" square className="shadow-md ring-4 ring-white transition group-hover:scale-[1.03]" />
                      <div className="min-w-0">
                        <p className="truncate text-[15px] font-semibold text-body group-hover:text-brand-700">{b.full_name}</p>
                        <p className="truncate text-xs text-muted">{b.reg_no}</p>
                        <p className="mt-1 truncate text-xs text-muted">
                          {b.course}
                          {b.year_of_study ? ` · ${ordinalYear(b.year_of_study)}` : ""}
                        </p>
                      </div>
                    </Link>
                    <div className="mt-4 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                      <span className={cn("rounded-full px-2 py-0.5 ring-1", b.food_preference === "veg" ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-rose-50 text-rose-700 ring-rose-200")}>
                        {b.food_preference === "veg" ? "Veg" : "Non-veg"}
                      </span>
                      {b.start_date && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-canvas px-2 py-0.5 text-muted ring-1 ring-line">
                          <CalendarDays className="size-3" /> {stayLength(b.start_date)} here
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-xs text-muted">
                      Since {formatDate(b.start_date)}
                      {b.out_since && ` · out since ${formatDate(b.out_since, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}`}
                    </p>
                    <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                      {!office && b.mobile && (
                        <a href={`tel:${b.mobile}`} className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-brand-50 px-3 text-xs font-semibold text-brand-700 ring-1 ring-brand-100 hover:bg-brand-100">
                          <Phone className="size-3.5" /> {b.mobile}
                        </a>
                      )}
                      <Link href={studentHref(b.student_id)} className="inline-flex h-8 items-center gap-1 rounded-xl px-2 text-xs font-semibold text-brand-700 hover:bg-brand-50">
                        Profile <ArrowRight className="size-3.5" />
                      </Link>
                      {canEdit && (
                        <span className="ml-auto">
                          <ReleaseButton studentId={b.student_id} />
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <div key={b.bed_id} className={cn("flex flex-col rounded-3xl border-2 border-dashed p-4", active ? "border-brand-200 bg-brand-50/40" : "border-line bg-canvas/60")}>
                    <BedTag no={b.bed_no} />
                    <div className="my-4 flex flex-col items-center text-center">
                      <span className={cn("grid size-16 place-items-center rounded-full", active ? "bg-white text-brand-500 shadow-sm ring-1 ring-brand-100" : "bg-white text-ink-300 ring-1 ring-line")}>
                        <BedDouble className="size-7" />
                      </span>
                      <p className={cn("mt-3 text-sm font-semibold", active ? "text-brand-700" : "text-muted")}>{active ? "Free bed" : "Unavailable"}</p>
                      <p className="text-xs text-muted">{active ? (canEdit ? "Choose a student to move in" : "Ready for a new resident") : "Room is not active"}</p>
                    </div>
                    {canEdit && active && (
                      <div className="mt-auto">
                        <BedAllocateForm bedId={b.bed_id} students={waiting} />
                      </div>
                    )}
                  </div>
                )
              )}
            </div>
          </Card>

          {/* Past residents */}
          <Card className="overflow-hidden">
            <CardHeader title="Past residents" description={history.length ? "Who stayed here before, and for how long" : "Students who previously stayed in this room"} />
            {history.length === 0 ? (
              <p className="flex items-center gap-2 px-5 py-6 text-sm text-muted">
                <History className="size-4" /> Nobody has moved out of this room yet.
              </p>
            ) : (
              <ol className="relative px-5 py-4">
                <span className="absolute bottom-6 left-[38px] top-6 w-px bg-line" aria-hidden />
                {history.map((h) => (
                  <li key={h.id} className="relative flex items-center gap-3 py-2.5">
                    <StudentPhoto id={h.student_id} name={h.full_name} v={h.photo_v} size="md" className="relative ring-4 ring-white" />
                    <div className="min-w-0 flex-1">
                      <Link href={studentHref(h.student_id)} className="block truncate text-sm font-semibold text-body hover:text-brand-700">
                        {h.full_name}
                      </Link>
                      <p className="truncate text-xs text-muted">
                        Bed {h.bed_no} · {formatDate(h.start_date, { day: "numeric", month: "short", year: "2-digit" })} – {formatDate(h.end_date, { day: "numeric", month: "short", year: "2-digit" })}
                        {h.end_reason ? ` · ${h.end_reason}` : ""}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-canvas px-2.5 py-1 text-[11px] font-semibold text-muted ring-1 ring-line">{stayLength(h.start_date, h.end_date)}</span>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-6">
          {office ? (
            <Card className="overflow-hidden">
              <CardHeader title="Room settings" description="Capacity can't go above 3 or below the beds in use." />
              <div className="p-5">
                <ReadOnly when={!canEdit}>
                  <RoomSettingsForm room={room} />
                </ReadOnly>
              </div>
            </Card>
          ) : (
            <Card className="overflow-hidden">
              <CardHeader title="About this room" />
              <dl className="divide-y divide-line text-sm">
                {[
                  ["Block", room.block_name],
                  ["Floor", room.floor_name],
                  ["Type", room.room_type === "ac" ? "AC" : "Non-AC"],
                  ["Beds", String(room.capacity)],
                  ["Status", st.label],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 px-5 py-3">
                    <dt className="text-muted">{k}</dt>
                    <dd className="font-semibold text-body">{v}</dd>
                  </div>
                ))}
              </dl>
              {room.notes && (
                <p className="flex items-start gap-2 border-t border-line bg-saffron-50/50 px-5 py-3 text-sm text-body">
                  <StickyNote className="mt-0.5 size-4 shrink-0 text-saffron-600" /> {room.notes}
                </p>
              )}
            </Card>
          )}

          {office && seeComplaints && (
            <Card className="overflow-hidden">
              <CardHeader
                title="Complaints"
                description={complaints.length ? "Latest problems reported from this room" : "Nothing reported from this room"}
                action={
                  complaints.length ? (
                    <Link href="/admin/complaints?tab=all" className="text-xs font-semibold text-brand-700 hover:underline">
                      All →
                    </Link>
                  ) : undefined
                }
              />
              {complaints.length === 0 ? (
                <p className="flex items-center gap-2 px-5 py-4 text-sm text-muted">
                  <Wrench className="size-4" /> No complaints so far.
                </p>
              ) : (
                <ul className="divide-y divide-line">
                  {complaints.map((c) => (
                    <li key={c.id}>
                      <Link href={`/admin/complaints/${c.id}`} className="flex items-center gap-3 px-5 py-3 transition hover:bg-canvas/60">
                        <span className={cn("size-2 shrink-0 rounded-full", c.priority === "urgent" ? "bg-rose-500" : OPEN_STATUSES.includes(c.status) ? "bg-amber-400" : "bg-emerald-400")} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-body">{c.title}</span>
                          <span className="block truncate text-xs text-muted">
                            {c.ticket_no} · {formatDate(c.created_at, { day: "numeric", month: "short" })}
                          </span>
                        </span>
                        <Badge tone={COMPLAINT_STATUS[c.status]?.tone ?? "slate"}>{COMPLAINT_STATUS[c.status]?.label ?? c.status}</Badge>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}

          <RoomAssets roomId={room.id} linkable={seeAssets} />
        </div>
      </div>
    </div>
  );
}

function HeroChip({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-white/90 ring-1 ring-white/15">{children}</span>;
}

function BedTag({ no }: { no: number }) {
  return (
    <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-ink-900 px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wider text-saffron-300">
      <BedDouble className="size-3.5" /> Bed {no}
    </span>
  );
}
