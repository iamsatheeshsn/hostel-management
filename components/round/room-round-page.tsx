import { notFound } from "next/navigation";
import type { Session } from "@/lib/session";
import { getMeals, roundInfo } from "@/lib/meals";
import { roomRoundData, roundBlockIds, roundRooms } from "@/lib/round";
import { formatDate } from "@/lib/utils";
import { PageHeader } from "@/components/ui/misc";
import { RoomRoundForm } from "./room-round-form";
import { can } from "@/lib/rbac";

export async function RoomRoundPage({ session, roomId, basePath }: { session: Session; roomId: number; basePath: string }) {
  const info = await roundInfo();
  const [data, meals, blockIds] = await Promise.all([roomRoundData(roomId, info.night, info.mealDate), getMeals(), roundBlockIds(session.uid, session.role)]);
  if (!data || !blockIds.includes(data.room.block_id)) notFound();

  const rooms = await roundRooms(blockIds, info.night);
  const idx = rooms.findIndex((r) => r.id === roomId);
  const next = [...rooms.slice(idx + 1), ...rooms.slice(0, Math.max(0, idx))].find((r) => r.marked < r.occupants);
  // Read-only when the round is locked (wardens) or the role can't mark rooms
  const locked = (info.locked && session.role !== "admin") || !(await can("headcount", "edit"));

  return (
    <div>
      <PageHeader
        title={`Room ${data.room.room_number}`}
        description={`${data.room.block_name} · ${data.room.floor_name} · meals for ${formatDate(info.mealDate, { weekday: "short", day: "numeric", month: "short" })}`}
        crumbs={[{ label: "Night round", href: basePath }, { label: `Room ${data.room.room_number}` }]}
      />
      <RoomRoundForm
        key={roomId}
        roomId={roomId}
        students={data.students}
        meals={meals.map((m) => ({ code: m.code, name: m.name }))}
        locked={locked}
        nextHref={next ? `${basePath}/${next.id}` : null}
        doneHref={basePath}
      />
    </div>
  );
}
