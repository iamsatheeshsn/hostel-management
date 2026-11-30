import Link from "next/link";
import { Building2, Wrench } from "lucide-react";
import { query } from "@/lib/db";
import { cn, initials } from "@/lib/utils";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";

type Room = { id: number; block_id: number; floor_id: number; room_number: string; room_type: string; capacity: number; status: string };
type Occupant = { room_id: number; bed_no: number; full_name: string; student_id: number };

const FILTERS = [
  { key: "all", label: "All rooms" },
  { key: "vacant", label: "Has free beds" },
  { key: "full", label: "Full" },
  { key: "unavailable", label: "Unavailable" },
];

/** Colour-coded room board. Admins can edit; hostel staff get a read-only view. */
export async function RoomBoard({ sp, base, editable }: { sp: { block?: string; view?: string }; base: string; editable: boolean }) {
  const blocks = await query<{ id: number; name: string; code: string; gender: string }>("SELECT id, name, code, gender FROM blocks WHERE is_active = 1 ORDER BY code");
  if (!blocks.length) {
    return (
      <>
        <PageHeader title="Rooms & Allocation" />
        <Card>
          <EmptyState icon={<Building2 className="size-6" />} title="No hostel blocks yet" description="Create a block and add rooms first." action={editable ? <LinkButton href="/admin/hostel">Go to Hostel setup</LinkButton> : undefined} />
        </Card>
      </>
    );
  }
  const blockId = blocks.some((b) => b.id === Number(sp.block)) ? Number(sp.block) : blocks[0].id;
  const view = FILTERS.some((f) => f.key === sp.view) ? sp.view! : "all";
  const block = blocks.find((b) => b.id === blockId)!;

  const [floors, rooms, occupants] = await Promise.all([
    query<{ id: number; name: string; level: number }>("SELECT id, name, level FROM floors WHERE block_id = ? ORDER BY level", [blockId]),
    query<Room>("SELECT id, block_id, floor_id, room_number, room_type, capacity, status FROM rooms WHERE block_id = ? ORDER BY room_number", [blockId]),
    query<Occupant>(
      `SELECT ra.room_id, bd.bed_no, s.full_name, s.id AS student_id
         FROM room_allocations ra JOIN beds bd ON bd.id = ra.bed_id JOIN students s ON s.id = ra.student_id JOIN rooms r ON r.id = ra.room_id
        WHERE ra.end_date IS NULL AND r.block_id = ?`,
      [blockId]
    ),
  ]);

  const byRoom = new Map<number, Occupant[]>();
  occupants.forEach((o) => byRoom.set(o.room_id, [...(byRoom.get(o.room_id) ?? []), o]));
  const stateOf = (r: Room) => {
    const n = byRoom.get(r.id)?.length ?? 0;
    if (r.status !== "active") return "unavailable";
    if (n >= r.capacity) return "full";
    return n === 0 ? "empty" : "partial";
  };
  const visible = (r: Room) => {
    const s = stateOf(r);
    if (view === "vacant") return s === "empty" || s === "partial";
    if (view === "full") return s === "full";
    if (view === "unavailable") return s === "unavailable";
    return true;
  };
  const counts = rooms.reduce(
    (acc, r) => {
      acc[stateOf(r)]++;
      return acc;
    },
    { empty: 0, partial: 0, full: 0, unavailable: 0 } as Record<string, number>
  );
  const usable = rooms.filter((r) => r.status === "active").reduce((a, r) => a + r.capacity, 0);
  const link = (o: Record<string, string | number>) => `${base}?${new URLSearchParams({ block: String(blockId), view, ...Object.fromEntries(Object.entries(o).map(([k, v]) => [k, String(v)])) })}`;

  return (
    <>
      <PageHeader
        title={editable ? "Rooms & Allocation" : "Rooms"}
        description={editable ? "Tap a room to see who lives there, allocate free beds or change its status." : "Tap a room to see who lives there."}
        actions={editable ? <LinkButton href={`/admin/hostel/${blockId}`} variant="secondary">Add rooms</LinkButton> : undefined}
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        {blocks.map((b) => (
          <Link
            key={b.id}
            href={`${base}?block=${b.id}&view=${view}`}
            className={cn(
              "flex items-center gap-2.5 rounded-2xl border px-3.5 py-2 transition",
              b.id === blockId ? "border-ink-900 bg-ink-900 text-white shadow-pop" : "border-line bg-white text-body hover:border-line-strong"
            )}
          >
            <span className={cn("grid size-7 place-items-center rounded-lg font-display text-sm font-semibold", b.id === blockId ? "bg-saffron-400 text-ink-900" : "bg-canvas")}>{b.code}</span>
            <span className="text-sm font-semibold">{b.name}</span>
          </Link>
        ))}
      </div>

      <Card className="mb-6 flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="no-scrollbar flex gap-1 overflow-x-auto rounded-xl bg-canvas p-1">
          {FILTERS.map((f) => (
            <Link
              key={f.key}
              href={link({ view: f.key })}
              className={cn("whitespace-nowrap rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition", view === f.key ? "bg-white text-body shadow-card" : "text-muted hover:text-body")}
            >
              {f.label}
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-muted">
          <Legend className="border-brand-200 bg-white" label={`Empty · ${counts.empty}`} />
          <Legend className="border-brand-300 bg-brand-50" label={`Partly filled · ${counts.partial}`} />
          <Legend className="border-ink-700 bg-ink-800" label={`Full · ${counts.full}`} />
          <Legend className="stripes border-saffron-300 bg-saffron-50" label={`Unavailable · ${counts.unavailable}`} />
          <span className="text-body">
            <b className="num text-base">{occupants.length}</b>/{usable} beds filled
          </span>
        </div>
      </Card>

      <div className="space-y-8">
        {floors.map((f) => {
          const list = rooms.filter((r) => r.floor_id === f.id && visible(r));
          if (!list.length) return null;
          return (
            <section key={f.id}>
              <div className="mb-3 flex items-center gap-3">
                <h2 className="font-display text-lg font-semibold text-ink-900">{f.name}</h2>
                <span className="h-px flex-1 bg-line" />
                <span className="text-xs font-semibold text-muted">{list.length} rooms</span>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(180px,1fr))]">
                {list.map((r) => {
                  const occ = byRoom.get(r.id) ?? [];
                  const state = stateOf(r);
                  return (
                    <Link
                      key={r.id}
                      href={`${base}/${r.id}`}
                      className={cn(
                        "group relative rounded-2xl border p-3.5 transition hover:-translate-y-0.5 hover:shadow-pop",
                        state === "empty" && "border-brand-200 bg-white",
                        state === "partial" && "border-brand-300 bg-brand-50",
                        state === "full" && "border-ink-700 bg-ink-800 text-white",
                        state === "unavailable" && "stripes border-saffron-300 bg-saffron-50"
                      )}
                    >
                      <div className="flex items-start justify-between">
                        <p className={cn("num text-xl font-semibold", state === "full" ? "text-saffron-300" : "text-ink-900")}>{r.room_number}</p>
                        <span className={cn("rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider", state === "full" ? "bg-white/10 text-ink-300" : "bg-black/5 text-muted")}>
                          {r.room_type === "ac" ? "AC" : "Non-AC"}
                        </span>
                      </div>
                      {state === "unavailable" ? (
                        <p className="mt-4 flex items-center gap-1.5 text-xs font-semibold capitalize text-saffron-700">
                          <Wrench className="size-3.5" /> {r.status}
                        </p>
                      ) : (
                        <div className="mt-4 flex gap-1.5">
                          {Array.from({ length: r.capacity }, (_, i) => {
                            const o = occ.find((x) => x.bed_no === i + 1);
                            return (
                              <span
                                key={i}
                                title={o ? o.full_name : `Bed ${i + 1} free`}
                                className={cn(
                                  "grid h-8 flex-1 place-items-center rounded-lg text-[10px] font-bold",
                                  o
                                    ? state === "full"
                                      ? "bg-saffron-400 text-ink-900"
                                      : "bg-brand-600 text-white"
                                    : state === "full"
                                      ? "border border-dashed border-white/20"
                                      : "border border-dashed border-brand-300 text-brand-400"
                                )}
                              >
                                {o ? initials(o.full_name) : "+"}
                              </span>
                            );
                          })}
                        </div>
                      )}
                      <p className={cn("mt-2.5 text-[11px] font-medium", state === "full" ? "text-ink-300" : "text-muted")}>
                        {state === "unavailable" ? "Not allocatable" : `${occ.length} of ${r.capacity} beds`}
                      </p>
                    </Link>
                  );
                })}
              </div>
            </section>
          );
        })}
        {rooms.filter(visible).length === 0 && (
          <Card>
            <EmptyState title="No rooms match this filter" description={`Block ${block.code} has no rooms in this view.`} />
          </Card>
        )}
      </div>
    </>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cn("size-3.5 rounded-[5px] border", className)} />
      {label}
    </span>
  );
}
