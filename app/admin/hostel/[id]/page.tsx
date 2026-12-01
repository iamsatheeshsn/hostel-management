import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Plus } from "lucide-react";
import { query, queryOne } from "@/lib/db";
import { cn } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { Badge, ROOM_STATUS } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { AddRoomsForm, BlockSettingsForm } from "../block-forms";
import { addFloorAction } from "../actions";
import { requirePage } from "@/lib/rbac";
import { perms } from "@/lib/rbac";
import { ReadOnly } from "@/components/ui/read-only";

export const metadata: Metadata = { title: "Block" };

export default async function BlockPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }> }) {
  await requirePage("hostel");
  const may = await perms("hostel");
  const { id } = await params;
  const { created } = await searchParams;
  const block = await queryOne<{ id: number; name: string; code: string; gender: string; description: string | null; warden_user_id: number | null }>(
    "SELECT id, name, code, gender, description, warden_user_id FROM blocks WHERE id = ?",
    [Number(id)]
  );
  if (!block) notFound();
  const [floors, rooms, wardens] = await Promise.all([
    query<{ id: number; name: string; level: number }>("SELECT id, name, level FROM floors WHERE block_id = ? ORDER BY level", [block.id]),
    query<{ id: number; floor_id: number; room_number: string; room_type: string; capacity: number; status: string; occupied: number }>(
      `SELECT r.id, r.floor_id, r.room_number, r.room_type, r.capacity, r.status,
              (SELECT COUNT(*) FROM room_allocations ra WHERE ra.room_id = r.id AND ra.end_date IS NULL) AS occupied
         FROM rooms r WHERE r.block_id = ? ORDER BY r.room_number`,
      [block.id]
    ),
    query<{ id: number; name: string }>("SELECT id, name FROM users WHERE role = 'warden' AND status = 'active' ORDER BY name"),
  ]);

  return (
    <>
      <PageHeader
        title={block.name}
        description={`Block ${block.code} · ${floors.length} floors · ${rooms.length} rooms`}
        crumbs={[{ label: "Hostel setup", href: "/admin/hostel" }, { label: block.name }]}
        actions={<LinkButton href={`/admin/rooms?block=${block.id}`} variant="secondary">Open room board</LinkButton>}
      />
      {created && (
        <div className="mb-5 flex items-center gap-2.5 rounded-2xl bg-brand-50 px-4 py-3 text-sm font-medium text-brand-800 ring-1 ring-brand-200">
          <CheckCircle2 className="size-5 text-brand-600" /> Block created with {floors.length} floors. Now add rooms using the form on the right.
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          {floors.map((f) => {
            const list = rooms.filter((r) => r.floor_id === f.id);
            return (
              <Card key={f.id}>
                <CardHeader title={f.name} description={`${list.length} rooms · ${list.reduce((a, r) => a + r.capacity, 0)} beds`} />
                {list.length === 0 ? (
                  <p className="px-5 py-5 text-sm text-muted">No rooms on this floor yet.</p>
                ) : (
                  <div className="flex flex-wrap gap-2 p-5">
                    {list.map((r) => (
                      <Link
                        key={r.id}
                        href={`/admin/rooms/${r.id}`}
                        className={cn(
                          "flex min-w-[112px] flex-col rounded-xl border px-3 py-2 transition hover:border-brand-400 hover:shadow-card",
                          r.status !== "active" ? "stripes border-saffron-300 bg-saffron-50" : "border-line bg-white"
                        )}
                      >
                        <span className="text-sm font-bold text-body">{r.room_number}</span>
                        <span className="text-[11px] text-muted">
                          {r.occupied}/{r.capacity} · {r.room_type === "ac" ? "AC" : "Non-AC"}
                        </span>
                        {r.status !== "active" && (
                          <Badge tone={ROOM_STATUS[r.status].tone} className="mt-1 w-fit">
                            {ROOM_STATUS[r.status].label}
                          </Badge>
                        )}
                      </Link>
                    ))}
                  </div>
                )}
              </Card>
            );
          })}
          {floors.length === 0 && (
            <Card>
              <EmptyState title="No floors" description="Add a floor to start adding rooms." />
            </Card>
          )}
          {may.add && (
            <form action={addFloorAction}>
              <input type="hidden" name="block_id" value={block.id} />
              <Button variant="secondary" className="w-full border-dashed">
                <Plus className="size-4" /> Add another floor
              </Button>
            </form>
          )}
        </div>

        <div className="space-y-6">
          {may.add && (
            <Card>
              <CardHeader title="Add rooms" description="Create several rooms on a floor at once" />
              <div className="p-5">{floors.length ? <AddRoomsForm blockId={block.id} blockCode={block.code} floors={floors} /> : <p className="text-sm text-muted">Add a floor first.</p>}</div>
            </Card>
          )}
          <Card>
            <CardHeader title="Block settings" />
            <div className="p-5">
              <ReadOnly when={!may.edit}>
                <BlockSettingsForm block={block} wardens={wardens} />
              </ReadOnly>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
