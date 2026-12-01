import type { Metadata } from "next";
import { requirePage } from "@/lib/rbac";
import { roundInfo } from "@/lib/meals";
import { roundBlockIds, roundRooms } from "@/lib/round";
import { RoundOverview } from "@/components/round/round-overview";

export const metadata: Metadata = { title: "Night round" };

export default async function WardenHome() {
  const { session } = await requirePage("headcount");
  const info = await roundInfo();
  const rooms = await roundRooms(await roundBlockIds(session.uid, session.role), info.night);
  return <RoundOverview rooms={rooms} night={info.night} mealDate={info.mealDate} cutoff={info.cutoff} locked={info.locked} basePath="/warden/round" />;
}
