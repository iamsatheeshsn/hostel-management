import type { Metadata } from "next";
import Link from "next/link";
import { Building2, ChevronRight, UserRound } from "lucide-react";
import { query } from "@/lib/db";
import { pct } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader, Progress } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { NewBlockButton } from "./block-forms";
import { requirePage } from "@/lib/rbac";
import { perms } from "@/lib/rbac";

export const metadata: Metadata = { title: "Hostel setup" };

export default async function HostelSetupPage() {
  await requirePage("hostel");
  const may = await perms("hostel");
  const [blocks, wardens] = await Promise.all([
    query<{ id: number; name: string; code: string; gender: string; warden: string | null; floors: number; rooms: number; beds: number; occupied: number }>(
      `SELECT b.id, b.name, b.code, b.gender, u.name AS warden,
              (SELECT COUNT(*) FROM floors f WHERE f.block_id = b.id) AS floors,
              (SELECT COUNT(*) FROM rooms r WHERE r.block_id = b.id) AS rooms,
              (SELECT COUNT(*) FROM beds bd JOIN rooms r ON r.id = bd.room_id WHERE r.block_id = b.id AND r.status='active' AND bd.bed_no <= r.capacity) AS beds,
              (SELECT COUNT(*) FROM room_allocations ra JOIN rooms r ON r.id = ra.room_id WHERE r.block_id = b.id AND ra.end_date IS NULL) AS occupied
         FROM blocks b LEFT JOIN users u ON u.id = b.warden_user_id ORDER BY b.code`
    ),
    query<{ id: number; name: string }>("SELECT id, name FROM users WHERE role = 'warden' AND status = 'active' ORDER BY name"),
  ]);

  return (
    <>
      <PageHeader
        title="Hostel setup"
        description="Blocks, floors and rooms. Each room holds up to 3 students."
        actions={may.add && <NewBlockButton wardens={wardens} />}
      />
      {blocks.length === 0 ? (
        <Card>
          <EmptyState icon={<Building2 className="size-6" />} title="No blocks yet" description="Start by creating your first hostel block." action={may.add && <NewBlockButton wardens={wardens} />} />
        </Card>
      ) : (
        <div className="grid gap-5 md:grid-cols-[repeat(auto-fit,minmax(380px,1fr))]">
          {blocks.map((b) => {
            const p = pct(b.occupied, b.beds);
            return (
              <Link key={b.id} href={`/admin/hostel/${b.id}`} className="group">
                <Card className="overflow-hidden transition group-hover:-translate-y-0.5 group-hover:shadow-pop">
                  <div className="grain relative flex items-end justify-between bg-ink-900 px-5 pb-5 pt-8 text-white">
                    <div>
                      <Badge tone="ink" className="bg-white/10 capitalize ring-white/10">{b.gender}</Badge>
                      <h2 className="mt-3 font-display text-2xl font-semibold tracking-tight">{b.name}</h2>
                    </div>
                    <span className="num text-6xl font-semibold leading-none text-saffron-300/90">{b.code}</span>
                  </div>
                  <div className="grid grid-cols-3 divide-x divide-line border-b border-line text-center">
                    {[
                      ["Floors", b.floors],
                      ["Rooms", b.rooms],
                      ["Beds", b.beds],
                    ].map(([k, v]) => (
                      <div key={k} className="py-3">
                        <p className="num text-xl font-semibold text-ink-900">{v}</p>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{k}</p>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-3 p-5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-semibold text-body">{p}% occupied</span>
                      <span className="text-muted">
                        {b.occupied}/{b.beds} beds
                      </span>
                    </div>
                    <Progress value={p} />
                    <div className="flex items-center justify-between pt-1 text-sm">
                      <span className="flex items-center gap-2 text-muted">
                        <UserRound className="size-4" /> {b.warden ?? "No warden assigned"}
                      </span>
                      <ChevronRight className="size-4 text-ink-300 transition group-hover:translate-x-0.5 group-hover:text-body" />
                    </div>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
