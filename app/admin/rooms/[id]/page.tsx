import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BedDouble, Wrench } from "lucide-react";
import { query, queryOne } from "@/lib/db";
import { GENDER_FOR_BLOCK, unallocatedStudents } from "@/lib/hostel";
import { formatDate } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { Avatar, PageHeader } from "@/components/ui/misc";
import { Badge, ROOM_STATUS } from "@/components/ui/badge";
import { ReleaseButton } from "../../students/[id]/room-actions";
import { BedAllocateForm, RoomSettingsForm } from "./room-forms";
import { RoomAssets } from "@/components/assets/room-assets";
import { requirePage } from "@/lib/rbac";
import { perms } from "@/lib/rbac";
import { ReadOnly } from "@/components/ui/read-only";

export const metadata: Metadata = { title: "Room" };

export default async function RoomPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePage("rooms");
  const may = await perms("rooms");
  const { id } = await params;
  const room = await queryOne<{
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
  }>(
    `SELECT r.id, r.room_number, r.room_type, r.capacity, r.status, r.notes, b.id AS block_id, b.name AS block_name, b.code AS block_code,
            b.gender AS block_gender, f.name AS floor_name
       FROM rooms r JOIN blocks b ON b.id = r.block_id JOIN floors f ON f.id = r.floor_id WHERE r.id = ?`,
    [Number(id)]
  );
  if (!room) notFound();

  const [beds, history] = await Promise.all([
    query<{ bed_id: number; bed_no: number; student_id: number | null; full_name: string | null; reg_no: string | null; course: string | null; start_date: string | null }>(
      `SELECT bd.id AS bed_id, bd.bed_no, s.id AS student_id, s.full_name, s.reg_no, s.course, ra.start_date
         FROM beds bd
         LEFT JOIN room_allocations ra ON ra.bed_id = bd.id AND ra.end_date IS NULL
         LEFT JOIN students s ON s.id = ra.student_id
        WHERE bd.room_id = ? AND bd.bed_no <= ? ORDER BY bd.bed_no`,
      [room.id, room.capacity]
    ),
    query<{ id: number; student_id: number; full_name: string; bed_no: number; start_date: string; end_date: string; end_reason: string | null }>(
      `SELECT ra.id, s.id AS student_id, s.full_name, bd.bed_no, ra.start_date, ra.end_date, ra.end_reason
         FROM room_allocations ra JOIN students s ON s.id = ra.student_id JOIN beds bd ON bd.id = ra.bed_id
        WHERE ra.room_id = ? AND ra.end_date IS NOT NULL ORDER BY ra.end_date DESC LIMIT 20`,
      [room.id]
    ),
  ]);
  const waiting = room.status === "active" ? await unallocatedStudents(GENDER_FOR_BLOCK[room.block_gender]) : [];
  const st = ROOM_STATUS[room.status];
  const filled = beds.filter((b) => b.student_id).length;

  return (
    <>
      <PageHeader
        title={`Room ${room.room_number}`}
        description={`${room.block_name} · ${room.floor_name} · ${room.room_type === "ac" ? "AC" : "Non-AC"}`}
        crumbs={[{ label: "Rooms", href: `/admin/rooms?block=${room.block_id}` }, { label: `Room ${room.room_number}` }]}
        actions={
          <Badge tone={st.tone} dot>
            {st.label}
          </Badge>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Beds" description={`${filled} of ${room.capacity} beds filled`} />
            {room.status !== "active" && (
              <div className="stripes mx-5 mt-5 flex items-center gap-2 rounded-xl border border-saffron-300 bg-saffron-50 px-4 py-3 text-sm font-medium text-saffron-700">
                <Wrench className="size-4" /> This room is marked {room.status}. New allocations are paused.
              </div>
            )}
            <div className="grid gap-4 p-5 md:grid-cols-3">
              {beds.map((b) => (
                <div key={b.bed_id} className={`flex flex-col rounded-2xl border p-4 ${b.student_id ? "border-line bg-white" : "border-dashed border-brand-300 bg-brand-50/40"}`}>
                  <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                    <BedDouble className="size-3.5" /> Bed {b.bed_no}
                  </p>
                  {b.student_id ? (
                    <>
                      <Link href={`/admin/students/${b.student_id}`} className="mt-3 flex items-center gap-3 hover:opacity-80">
                        <Avatar name={b.full_name!} size="lg" />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-body">{b.full_name}</p>
                          <p className="truncate text-xs text-muted">
                            {b.reg_no} · {b.course}
                          </p>
                        </div>
                      </Link>
                      <p className="mt-3 text-xs text-muted">Since {formatDate(b.start_date)}</p>
                      {may.edit && (
                        <div className="mt-auto pt-3">
                          <ReleaseButton studentId={b.student_id} />
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="mt-3 flex flex-1 flex-col">
                      <p className="mb-3 text-sm font-semibold text-brand-700">Free</p>
                      <div className="mt-auto">{room.status !== "active" ? <p className="text-xs text-muted">Unavailable</p> : may.edit ? <BedAllocateForm bedId={b.bed_id} students={waiting} /> : null}</div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title="Past residents" description="Students who previously stayed in this room" />
            {history.length === 0 ? (
              <p className="px-5 py-6 text-sm text-muted">Nobody has moved out of this room yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {history.map((h) => (
                  <li key={h.id} className="flex items-center gap-3 px-5 py-3">
                    <Avatar name={h.full_name} size="sm" />
                    <Link href={`/admin/students/${h.student_id}`} className="min-w-0 flex-1 truncate text-sm font-semibold text-body hover:underline">
                      {h.full_name}
                    </Link>
                    <span className="hidden text-xs text-muted sm:block">Bed {h.bed_no}</span>
                    <span className="text-xs text-muted">
                      {formatDate(h.start_date, { day: "numeric", month: "short" })} – {formatDate(h.end_date, { day: "numeric", month: "short", year: "2-digit" })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="h-fit">
            <CardHeader title="Room settings" description="Capacity can't go above 3 or below the beds in use." />
            <div className="p-5">
              <ReadOnly when={!may.edit}>
                <RoomSettingsForm room={room} />
              </ReadOnly>
            </div>
          </Card>
          <RoomAssets roomId={room.id} linkable />
        </div>
      </div>
    </>
  );
}
