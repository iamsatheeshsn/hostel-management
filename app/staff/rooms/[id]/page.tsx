import type { Metadata } from "next";
import { requirePage } from "@/lib/rbac";
import { RoomDetail } from "@/components/room/room-detail";

export const metadata: Metadata = { title: "Room" };

export default async function StaffRoom({ params }: { params: Promise<{ id: string }> }) {
  await requirePage("rooms");
  return <RoomDetail roomId={Number((await params).id)} portal="staff" />;
}
