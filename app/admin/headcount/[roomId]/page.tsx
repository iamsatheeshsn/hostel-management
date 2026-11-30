import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { RoomRoundPage } from "@/components/round/room-round-page";

export const metadata: Metadata = { title: "Room round" };

export default async function Page({ params }: { params: Promise<{ roomId: string }> }) {
  const session = await requireRole("admin");
  const { roomId } = await params;
  return <RoomRoundPage session={session} roomId={Number(roomId)} basePath="/admin/headcount" />;
}
