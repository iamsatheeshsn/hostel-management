import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BedDouble, Building2, CheckCircle2, ChevronRight, DoorOpen, Fan, Layers, Plus, Snowflake, UserRound, Users, Wrench } from "lucide-react";
import { query, queryOne } from "@/lib/db";
import { cn, pct } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/misc";
import { ROOM_STATUS } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { UserPhoto } from "@/components/student-photo";
import { USER_PHOTO_V } from "@/lib/user-photo";
import { AddRoomsForm, BlockSettingsForm } from "../block-forms";
import { addFloorAction } from "../actions";
import { requirePage } from "@/lib/rbac";
import { perms } from "@/lib/rbac";
import { ReadOnly } from "@/components/ui/read-only";

export const metadata: Metadata = { title: "Block" };

type Room = { id: number; floor_id: number; room_number: string; room_type: string; capacity: number; status: string };
type Occupant = { room_id: number; bed_no: number; full_name: string; out_since: string | null };

/** Beds in a set of rooms: occupied, free (in active rooms) and out of service (in rooms under maintenance / blocked). */
function bedCounts(rooms: Room[], byRoom: Map<number, Occupant[]>) {
  let beds = 0;
  let occupied = 0;
  let free = 0;
  let off = 0;
  for (const r of rooms) {
    const n = Math.min(byRoom.get(r.id)?.length ?? 0, r.capacity);
    beds += r.capacity;
    occupied += n;
    if (r.status === "active") free += r.capacity - n;
    else off += r.capacity - n;
  }
  return { beds, occupied, free, off };
}

/** Stacked bar: occupied, then out-of-service beds (striped), the rest free. */
function OccupancyBar({ occupied, off, beds, dark, className }: { occupied: number; off: number; beds: number; dark?: boolean; className?: string }) {
  return (
    <div className={cn("flex h-2.5 overflow-hidden rounded-full", dark ? "bg-white/15" : "bg-canvas ring-1 ring-inset ring-line", className)}>
      <span className={cn("h-full", dark ? "bg-gradient-to-r from-saffron-300 to-saffron-400" : "bg-gradient-to-r from-brand-400 to-brand-600")} style={{ width: `${pct(occupied, beds)}%` }} />
      <span className={cn("stripes h-full", dark ? "bg-saffron-200/40" : "bg-saffron-100")} style={{ width: `${pct(off, beds)}%` }} />
    </div>
  );
}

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
  const [floors, rooms, occupants, wardens, warden] = await Promise.all([
    query<{ id: number; name: string; level: number }>("SELECT id, name, level FROM floors WHERE block_id = ? ORDER BY level", [block.id]),
    query<Room>("SELECT r.id, r.floor_id, r.room_number, r.room_type, r.capacity, r.status FROM rooms r WHERE r.block_id = ? ORDER BY r.room_number", [block.id]),
    query<Occupant>(
      `SELECT ra.room_id, bd.bed_no, s.full_name, s.out_since
         FROM room_allocations ra JOIN beds bd ON bd.id = ra.bed_id JOIN students s ON s.id = ra.student_id JOIN rooms r ON r.id = ra.room_id
        WHERE ra.end_date IS NULL AND r.block_id = ?`,
      [block.id]
    ),
    query<{ id: number; name: string }>("SELECT id, name FROM users WHERE role = 'warden' AND status = 'active' ORDER BY name"),
    block.warden_user_id
      ? queryOne<{ id: number; name: string; mobile: string | null; photo_v: number | null }>(`SELECT u.id, u.name, u.mobile, ${USER_PHOTO_V("u")} AS photo_v FROM users u WHERE u.id = ?`, [block.warden_user_id])
      : Promise.resolve(null),
  ]);

  const byRoom = new Map<number, Occupant[]>();
  occupants.forEach((o) => byRoom.set(o.room_id, [...(byRoom.get(o.room_id) ?? []), o]));
  const total = bedCounts(rooms, byRoom);
  const occPct = pct(total.occupied, total.beds);
  const acRooms = rooms.filter((r) => r.room_type === "ac").length;
  const offRooms = rooms.filter((r) => r.status !== "active").length;

  const figures = [
    { label: "Floors", value: floors.length, icon: Layers },
    { label: "Rooms", value: rooms.length, icon: DoorOpen },
    { label: "Beds", value: total.beds, icon: BedDouble },
    { label: "Occupied", value: total.occupied, icon: Users },
    { label: "Vacant", value: total.free, icon: CheckCircle2 },
  ];

  return (
    <>
      <nav className="mb-4 flex flex-wrap items-center gap-1 text-xs font-semibold text-muted">
        <Link href="/admin/hostel" className="rounded-full bg-white px-2.5 py-1 text-brand-700 shadow-sm ring-1 ring-line transition hover:ring-brand-200">
          Hostel setup
        </Link>
        <ChevronRight className="size-3" />
        <span className="px-1 text-body">{block.name}</span>
      </nav>
      {created && (
        <div className="mb-5 flex items-center gap-2.5 rounded-2xl bg-brand-50 px-4 py-3 text-sm font-medium text-brand-800 ring-1 ring-brand-200">
          <CheckCircle2 className="size-5 text-brand-600" /> Block created with {floors.length} floors. Now add rooms using the form on the right.
        </div>
      )}

      {/* Block overview */}
      <section className="hero-mesh relative isolate mb-6 animate-fade-up overflow-clip rounded-[28px] p-5 text-white shadow-[0_24px_50px_-24px] shadow-brand-900/50 sm:p-7">
        <div className="mesh-grid pointer-events-none absolute inset-0 -z-10" aria-hidden />
        <Building2 className="pointer-events-none absolute -bottom-10 -right-6 -z-10 size-56 text-white/[0.05]" aria-hidden />
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-4 sm:gap-5">
            <div className="grid size-16 shrink-0 place-items-center rounded-3xl bg-white/12 ring-1 ring-white/20 backdrop-blur sm:size-20">
              <span className="num font-display text-3xl font-semibold text-saffron-300 sm:text-4xl">{block.code}</span>
            </div>
            <div className="min-w-0">
              <h1 className="truncate font-display text-2xl font-medium tracking-tight sm:text-[34px]">{block.name}</h1>
              <p className="mt-0.5 line-clamp-2 text-sm text-white/70">
                Block {block.code}
                {block.description ? ` · ${block.description}` : ""}
              </p>
              <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
                <HeroChip>
                  <UserRound className="size-3.5" /> <span className="capitalize">{block.gender}</span>
                </HeroChip>
                {rooms.length > 0 && (
                  <HeroChip>
                    <Snowflake className="size-3.5" /> {acRooms} AC · {rooms.length - acRooms} non-AC
                  </HeroChip>
                )}
                {offRooms > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron-400 px-2.5 py-1 text-ink-900">
                    <Wrench className="size-3.5" /> {offRooms} room{offRooms === 1 ? "" : "s"} unavailable
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-center lg:flex-col lg:items-stretch">
          <div className="flex min-w-0 items-center gap-3 rounded-2xl bg-white/[0.07] px-3.5 py-3 ring-1 ring-white/10 sm:flex-1 lg:w-64 lg:flex-none">
            {warden ? (
              <>
                <UserPhoto id={warden.id} name={warden.name} v={warden.photo_v} size="md" className="ring-2 ring-white/20" />
                <div className="min-w-0">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-white/55">Warden</p>
                  <p className="truncate font-semibold">{warden.name}</p>
                  {warden.mobile && <p className="truncate text-xs text-white/65">{warden.mobile}</p>}
                </div>
              </>
            ) : (
              <>
                <span className="grid size-11 shrink-0 place-items-center rounded-full border border-dashed border-white/30 text-white/50">
                  <UserRound className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-white/55">Warden</p>
                  <p className="truncate text-sm text-white/75">Not assigned</p>
                </div>
              </>
            )}
          </div>
          <LinkButton href={`/admin/rooms?block=${block.id}`} variant="secondary">Open room board</LinkButton>
          </div>
        </div>

        <div className="mt-6 rounded-[22px] bg-black/15 p-4 ring-1 ring-white/10 sm:p-5">
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {figures.map((f) => (
              <div key={f.label} className="min-w-0 rounded-2xl bg-white/[0.07] px-3 py-2 ring-1 ring-white/10">
                <p className="flex items-center gap-1.5 text-[10.5px] font-semibold text-white/60">
                  <f.icon className="size-3.5 shrink-0 text-saffron-300" />
                  <span className="truncate">{f.label}</span>
                </p>
                <p className="num text-xl font-semibold leading-tight">{f.value}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-baseline justify-between gap-3 text-xs font-semibold text-white/65">
            <span>
              <span className="num text-base text-saffron-300">{occPct}%</span> occupied
            </span>
            <span className="text-right">
              {total.occupied}/{total.beds} beds{total.off ? ` · ${total.off} out of service` : ""}
            </span>
          </div>
          <OccupancyBar occupied={total.occupied} off={total.off} beds={total.beds} dark className="mt-2" />
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-5">
          {rooms.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-1 text-xs font-medium text-muted">
              <Legend className="bg-brand-600" label="Occupied bed" />
              <Legend className="bg-sky-400" label="Resident outside" />
              <Legend className="border border-dashed border-brand-300 bg-white" label="Free bed" />
              <Legend className="stripes border border-saffron-300 bg-saffron-50" label="Maintenance / blocked" />
            </div>
          )}

          {floors.map((f) => {
            const list = rooms.filter((r) => r.floor_id === f.id);
            const c = bedCounts(list, byRoom);
            return (
              <Card key={f.id} className="overflow-hidden">
                <div className="flex flex-col gap-3 border-b border-line/80 bg-gradient-to-r from-brand-50/80 via-white to-saffron-50/50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-ink-900 font-display text-sm font-semibold text-saffron-300">{f.level === 0 ? "G" : f.level}</span>
                    <div className="min-w-0">
                      <h3 className="truncate text-[15px] font-semibold text-ink-900">{f.name}</h3>
                      <p className="text-[13px] text-muted">
                        {list.length} room{list.length === 1 ? "" : "s"} · {c.beds} bed{c.beds === 1 ? "" : "s"}
                      </p>
                    </div>
                  </div>
                  {list.length > 0 && (
                    <div className="w-full sm:w-56">
                      <div className="flex justify-between gap-2 text-[11px] font-semibold text-muted">
                        <span>{c.free ? `${c.free} free` : c.off ? "No free beds" : "Full"}</span>
                        <span className="num text-body">
                          {c.occupied} / {c.beds}
                        </span>
                      </div>
                      <OccupancyBar occupied={c.occupied} off={c.off} beds={c.beds} className="mt-1 h-2" />
                    </div>
                  )}
                </div>
                {list.length === 0 ? (
                  <p className="px-5 py-5 text-sm text-muted">No rooms on this floor yet.</p>
                ) : (
                  <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] sm:p-5">
                    {list.map((r) => (
                      <RoomTile key={r.id} room={r} occupants={byRoom.get(r.id) ?? []} />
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

        <div className="min-w-0 space-y-6">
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

function RoomTile({ room: r, occupants }: { room: Room; occupants: Occupant[] }) {
  const active = r.status === "active";
  const n = Math.min(occupants.length, r.capacity);
  const full = active && n >= r.capacity;
  const st = ROOM_STATUS[r.status] ?? { label: r.status, tone: "amber" };
  const TypeIcon = r.room_type === "ac" ? Snowflake : Fan;
  return (
    <Link
      href={`/admin/rooms/${r.id}`}
      className={cn(
        "group flex min-w-0 flex-col rounded-2xl border p-3 transition hover:-translate-y-0.5 hover:border-brand-400 hover:shadow-pop",
        active ? (full ? "border-brand-200 bg-brand-50/60" : "border-line bg-white") : "stripes border-saffron-300 bg-saffron-50"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="num truncate text-lg font-semibold leading-tight text-ink-900">{r.room_number}</p>
        <span
          className={cn(
            "inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider",
            r.room_type === "ac" ? "bg-sky-50 text-sky-700" : "bg-black/5 text-muted"
          )}
        >
          <TypeIcon className="size-3" /> {r.room_type === "ac" ? "AC" : "Non-AC"}
        </span>
      </div>
      <p className="text-[11px] font-medium text-muted">{r.capacity === 1 ? "Single room" : `${r.capacity}-sharing`}</p>
      <div className="mt-3 flex gap-1">
        {Array.from({ length: r.capacity }, (_, i) => {
          const o = occupants.find((x) => x.bed_no === i + 1);
          return (
            <span
              key={i}
              title={o ? `Bed ${i + 1}: ${o.full_name}${o.out_since ? " (outside)" : ""}` : `Bed ${i + 1}: ${active ? "free" : st.label.toLowerCase()}`}
              className={cn(
                "h-2.5 flex-1 rounded-full",
                o ? (o.out_since ? "bg-sky-400" : "bg-brand-600") : active ? "border border-dashed border-brand-300 bg-white" : "border border-saffron-300 bg-saffron-200/70"
              )}
            />
          );
        })}
      </div>
      <p className="mt-2 flex items-center justify-between gap-2 text-[11px] font-semibold">
        {active ? (
          <>
            <span className="text-muted">
              {n}/{r.capacity} beds
            </span>
            <span className={full ? "text-brand-700" : n === 0 ? "text-emerald-700" : "text-body"}>{full ? "Full" : n === 0 ? "Empty" : `${r.capacity - n} free`}</span>
          </>
        ) : (
          <span className="flex items-center gap-1 text-saffron-800">
            <Wrench className="size-3" /> {st.label}
            {n > 0 ? ` · ${n} in` : ""}
          </span>
        )}
      </p>
    </Link>
  );
}

function HeroChip({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-white/85 ring-1 ring-white/15">{children}</span>;
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cn("h-2.5 w-5 rounded-full", className)} />
      {label}
    </span>
  );
}
