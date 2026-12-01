import type { Metadata } from "next";
import { can, requirePage } from "@/lib/rbac";
import { roundBlockIds } from "@/lib/round";
import { PageHeader } from "@/components/ui/misc";
import { MovementBoard } from "@/components/movement-board";
import { UnplannedExit } from "@/components/movement-forms";
import { searchResidentsAction } from "@/app/leave-actions";

export const metadata: Metadata = { title: "Check-out / check-in" };

export default async function WardenMovement({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { session } = await requirePage("leave");
  const canGate = await can("leave", "add");
  const blockIds = await roundBlockIds(session.uid, session.role);
  return (
    <>
      <PageHeader
        title="Check-out / check-in"
        description="Record when students actually leave and come back. Parents get a message each time."
        actions={canGate && <UnplannedExit search={searchResidentsAction} />}
      />
      <MovementBoard blockIds={blockIds} path="/warden/movement" params={await searchParams} summary />
    </>
  );
}
