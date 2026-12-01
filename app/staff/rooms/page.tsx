import type { Metadata } from "next";
import { requirePage } from "@/lib/rbac";
import { RoomBoard } from "@/components/room-board";

export const metadata: Metadata = { title: "Rooms" };

export default async function StaffRooms({ searchParams }: { searchParams: Promise<{ block?: string; view?: string }> }) {
  await requirePage("rooms");
  return <RoomBoard sp={await searchParams} base="/staff/rooms" editable={false} />;
}
