import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BedDouble } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { query, queryOne } from "@/lib/db";
import { formatDate } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { Avatar, PageHeader } from "@/components/ui/misc";
import { Badge, ROOM_STATUS } from "@/components/ui/badge";
import { RoomAssets } from "@/components/assets/room-assets";

export const metadata: Metadata = { title: "Room" };

export default async function StaffRoom({ params }: { params: Promise<{ id: string }> }) {
  await requirePage("rooms");
  const id = Number((await params).id);
  const room = await queryOne<{ id: number; room_number: string; room_type: string; capacity: number; status: string; block_id: number; block_name: string; floor_name: string }>(
    `SELECT r.id, r.room_number, r.room_type, r.capacity, r.status, b.id AS block_id, b.name AS block_name, f.name AS floor_name
       FROM rooms r JOIN blocks b ON b.id = r.block_id JOIN floors f ON f.id = r.floor_id WHERE r.id = ?`,
    [id]
  );
  if (!room) notFound();
  const beds = await query<{ bed_no: number; student_id: number | null; full_name: string | null; reg_no: string | null; mobile: string | null; start_date: string | null; out_since: string | null }>(
    `SELECT bd.bed_no, s.id AS student_id, s.full_name, s.reg_no, s.mobile, ra.start_date, s.out_since
       FROM beds bd LEFT JOIN room_allocations ra ON ra.bed_id = bd.id AND ra.end_date IS NULL LEFT JOIN students s ON s.id = ra.student_id
      WHERE bd.room_id = ? AND bd.bed_no <= ? ORDER BY bd.bed_no`,
    [id, room.capacity]
  );
  const st = ROOM_STATUS[room.status];
  return (
    <>
      <PageHeader
        title={`Room ${room.room_number}`}
        description={`${room.block_name} · ${room.floor_name} · ${room.room_type === "ac" ? "AC" : "Non-AC"}`}
        crumbs={[{ label: "Rooms", href: `/staff/rooms?block=${room.block_id}` }, { label: `Room ${room.room_number}` }]}
        actions={<Badge tone={st.tone} dot>{st.label}</Badge>}
      />
      <Card>
        <CardHeader title="Beds" description={`${beds.filter((b) => b.student_id).length} of ${room.capacity} filled`} />
        <div className="grid gap-4 p-5 md:grid-cols-3">
          {beds.map((b) => (
            <div key={b.bed_no} className={`rounded-2xl border p-4 ${b.student_id ? "border-line bg-white" : "border-dashed border-line-strong bg-canvas/50"}`}>
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                <BedDouble className="size-3.5" /> Bed {b.bed_no}
              </p>
              {b.student_id ? (
                <Link href={`/staff/students/${b.student_id}`} className="mt-3 flex items-center gap-3 hover:opacity-80">
                  <Avatar name={b.full_name!} size="lg" />
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-body">{b.full_name}</p>
                    <p className="text-xs text-muted">{b.reg_no} · {b.mobile}</p>
                    <p className="mt-1 text-xs">{b.out_since ? <Badge tone="violet">Outside</Badge> : <span className="text-muted">Since {formatDate(b.start_date)}</span>}</p>
                  </div>
                </Link>
              ) : (
                <p className="mt-3 text-sm text-muted">Free</p>
              )}
            </div>
          ))}
        </div>
      </Card>
      <div className="mt-6">
        <RoomAssets roomId={room.id} />
      </div>
    </>
  );
}
