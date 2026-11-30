import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { roundInfo } from "@/lib/meals";
import { roundBlockIds, roundRooms } from "@/lib/round";
import { RoundOverview } from "@/components/round/round-overview";

export const metadata: Metadata = { title: "Night headcount" };

export default async function AdminHeadcount() {
  const session = await requireRole("admin");
  const info = await roundInfo();
  const rooms = await roundRooms(await roundBlockIds(session.uid, session.role), info.night);
  return <RoundOverview rooms={rooms} night={info.night} mealDate={info.mealDate} cutoff={info.cutoff} locked={info.locked} basePath="/admin/headcount" admin />;
}
