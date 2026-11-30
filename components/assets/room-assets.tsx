import Link from "next/link";
import { Boxes } from "lucide-react";
import { ASSET_STATUS, roomAssets } from "@/lib/assets";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

/** "Assets in this room" card for the room pages. Links to the Asset Desk when `linkable`. */
export async function RoomAssets({ roomId, linkable }: { roomId: number; linkable?: boolean }) {
  const items = await roomAssets(roomId);
  const byType = new Map<string, typeof items>();
  items.forEach((i) => byType.set(i.type, [...(byType.get(i.type) ?? []), i]));
  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Assets in this room"
        description={items.length ? `${items.length} item${items.length === 1 ? "" : "s"}, each with its own number` : "Nothing recorded yet"}
        action={
          linkable ? (
            <Link href={`/asset/locations/room-${roomId}`} className="text-xs font-semibold text-brand-700 hover:underline">
              Manage →
            </Link>
          ) : undefined
        }
      />
      {items.length === 0 ? (
        <p className="flex items-center gap-2 px-5 py-4 text-sm text-muted">
          <Boxes className="size-4" /> No assets have been assigned to this room.
        </p>
      ) : (
        <ul className="divide-y divide-line">
          {[...byType.entries()].map(([type, list]) => (
            <li key={type} className="flex flex-wrap items-center gap-2 px-5 py-3">
              <span className="min-w-32 flex-1 text-sm font-semibold text-ink-900">
                {type} <span className="font-normal text-muted">×{list.length}</span>
              </span>
              <span className="flex flex-wrap gap-1.5">
                {list.map((a) => {
                  const bad = a.status === "damaged" || a.status === "repair";
                  const chip = `rounded-lg px-2 py-0.5 font-mono text-[11px] font-semibold ${bad ? "bg-rose-50 text-rose-700 ring-1 ring-rose-200" : "bg-ink-900 text-saffron-300"}`;
                  return linkable ? (
                    <Link key={a.id} href={`/asset/items/${a.id}`} className={chip} title={ASSET_STATUS[a.status]?.label}>
                      {a.asset_no}
                    </Link>
                  ) : (
                    <span key={a.id} className={chip} title={ASSET_STATUS[a.status]?.label}>
                      {a.asset_no}
                    </span>
                  );
                })}
              </span>
              {list.some((a) => a.status === "damaged" || a.status === "repair") && <Badge tone="rose">Needs attention</Badge>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
