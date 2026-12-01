import type { Metadata } from "next";
import { requirePage } from "@/lib/rbac";
import { RoomRoundPage } from "@/components/round/room-round-page";

export const metadata: Metadata = { title: "Room round" };

export default async function Page({ params }: { params: Promise<{ roomId: string }> }) {
  const { session } = await requirePage("headcount");
  const { roomId } = await params;
  return <RoomRoundPage session={session} roomId={Number(roomId)} basePath="/admin/headcount" />;
}
