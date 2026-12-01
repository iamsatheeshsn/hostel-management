import type { Metadata } from "next";
import { requirePage } from "@/lib/rbac";
import { roundInfo } from "@/lib/meals";
import { mealStats } from "@/lib/serving";
import { roundBlockIds, roundRooms } from "@/lib/round";
import { RoundOverview } from "@/components/round/round-overview";

export const metadata: Metadata = { title: "Night headcount" };

export default async function AdminHeadcount({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { session } = await requirePage("headcount");
  const info = await roundInfo();
  const [rooms, tomorrow, sp] = await Promise.all([roundRooms(await roundBlockIds(session.uid, session.role), info.night), mealStats(info.mealDate), searchParams]);
  return (
    <RoundOverview
      rooms={rooms}
      night={info.night}
      mealDate={info.mealDate}
      cutoff={info.cutoff}
      locked={info.locked}
      basePath="/admin/headcount"
      listPath="/admin/headcount"
      show={sp.show}
      tomorrow={tomorrow} admin
    />
  );
}
