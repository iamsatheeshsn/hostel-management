import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight, Clock, DoorClosed, Lock, MoonStar } from "lucide-react";
import type { Session } from "@/lib/session";
import { query } from "@/lib/db";
import { formatTime, getMeals, roundInfo } from "@/lib/meals";
import { roomRoundData, roundBlockIds, roundRooms } from "@/lib/round";
import { cn, formatDate, pct } from "@/lib/utils";
import { MEAL_COLORS } from "@/components/meal-stats";
import { RoomRoundForm } from "./room-round-form";
import { can } from "@/lib/rbac";

export async function RoomRoundPage({ session, roomId, basePath }: { session: Session; roomId: number; basePath: string }) {
  const info = await roundInfo();
  const [data, meals, blockIds] = await Promise.all([roomRoundData(roomId, info.night, info.mealDate), getMeals(), roundBlockIds(session.uid, session.role)]);
  if (!data || !blockIds.includes(data.room.block_id)) notFound();

  const ids = data.students.map((s) => s.id);
  const [rooms, photoRows] = await Promise.all([
    roundRooms(blockIds, info.night),
    ids.length
      ? query<{ id: number; photo_v: number | null }>(
          `SELECT id, IF(photo_path IS NULL, NULL, UNIX_TIMESTAMP(updated_at)) AS photo_v FROM students WHERE id IN (${ids.map(() => "?").join(",")})`,
          ids
        )
      : Promise.resolve([]),
  ]);
  const idx = rooms.findIndex((r) => r.id === roomId);
  const next = [...rooms.slice(idx + 1), ...rooms.slice(0, Math.max(0, idx))].find((r) => r.marked < r.occupants);
  // Read-only when the round is locked (wardens) or the role can't mark rooms
  const locked = (info.locked && session.role !== "admin") || !(await can("headcount", "edit"));

  // Header: where this room sits on the round, and the rooms either side of it
  const prevRoom = idx > 0 ? rooms[idx - 1] : null;
  const nextRoom = idx >= 0 && idx < rooms.length - 1 ? rooms[idx + 1] : null;
  const done = rooms.filter((r) => r.marked >= r.occupants).length;
  const p = pct(done, rooms.length);
  const onLeave = data.students.filter((s) => s.status === "on_leave").length;
  const markedHere = data.students.filter((s) => s.presence).length;
  const photos = Object.fromEntries(photoRows.map((r) => [r.id, r.photo_v]));

  const navBtn = "inline-flex h-10 min-w-0 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold ring-1 transition";

  return (
    <div>
      {/* Breadcrumb */}
      <nav className="mb-3 flex flex-wrap items-center gap-1 text-xs font-semibold text-muted">
        <Link href={basePath} className="rounded-full bg-white px-2.5 py-1 text-brand-700 shadow-sm ring-1 ring-line transition hover:ring-brand-200">
          Night round
        </Link>
        <ChevronRight className="size-3" />
        <span className="px-1 text-body">Room {data.room.room_number}</span>
      </nav>

      {/* Header */}
      <section className="hero-mesh relative isolate mb-5 animate-fade-up overflow-clip rounded-[28px] text-white shadow-[0_24px_50px_-24px] shadow-brand-900/50">
        <div className="mesh-grid pointer-events-none absolute inset-0 -z-10" aria-hidden />
        <div className="pointer-events-none absolute -right-16 -top-20 -z-10 size-72 rounded-full border border-white/[0.07]" aria-hidden />
        <div className="px-5 pb-5 pt-5 sm:px-7 sm:pt-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/85 ring-1 ring-white/15">
              <MoonStar className="size-3.5 text-saffron-300" /> Night of {formatDate(info.night, { weekday: "short", day: "numeric", month: "short" })}
            </span>
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold",
                info.locked ? "bg-rose-500/20 text-rose-100 ring-1 ring-rose-300/30" : "bg-saffron-400 text-ink-900"
              )}
            >
              {info.locked ? <Lock className="size-3.5" /> : <Clock className="size-3.5" />}
              {info.locked ? `Closed at ${formatTime(info.cutoff)}` : `Closes at ${formatTime(info.cutoff)}`}
            </span>
          </div>

          <div className="mt-4 flex items-center gap-4">
            <span className="grid size-16 shrink-0 place-items-center rounded-3xl bg-white/12 ring-1 ring-white/20 backdrop-blur sm:size-[72px]">
              <DoorClosed className="size-7 text-saffron-300 sm:size-8" />
            </span>
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-3xl font-medium tracking-tight sm:text-[38px]">
                Room <span className="num text-saffron-300">{data.room.room_number}</span>
              </h1>
              <p className="mt-0.5 text-sm text-white/70">
                {data.room.block_name} · {data.room.floor_name}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
            <span className="rounded-full bg-black/15 px-3 py-1 ring-1 ring-white/10">
              {data.students.length} student{data.students.length === 1 ? "" : "s"}
            </span>
            {onLeave > 0 && <span className="rounded-full bg-amber-400/20 px-3 py-1 text-amber-100 ring-1 ring-amber-300/30">{onLeave} on leave</span>}
            {data.students.length > 0 && (
              <span className={cn("rounded-full px-3 py-1 ring-1", markedHere >= data.students.length ? "bg-emerald-400/20 text-emerald-100 ring-emerald-300/30" : "bg-black/15 ring-white/10")}>
                {markedHere >= data.students.length ? "Marked tonight" : markedHere ? `${markedHere}/${data.students.length} marked` : "Not marked yet"}
              </span>
            )}
            <span className="rounded-full bg-black/15 px-3 py-1 ring-1 ring-white/10">Meals for {formatDate(info.mealDate, { weekday: "short", day: "numeric", month: "short" })}</span>
          </div>
        </div>

        {/* Round progress and room-to-room navigation */}
        {rooms.length > 0 && (
          <div className="flex flex-col gap-3 border-t border-white/10 bg-black/15 px-5 py-4 sm:flex-row sm:items-center sm:gap-5 sm:px-7">
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3 text-xs">
                <span className="font-semibold text-white/85">{idx >= 0 ? `Room ${idx + 1} of ${rooms.length} on this round` : `${rooms.length} rooms on this round`}</span>
                <span className="shrink-0 text-white/60">
                  {done}/{rooms.length} done
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/15">
                <div className="h-full rounded-full bg-gradient-to-r from-saffron-300 to-saffron-400" style={{ width: `${p}%` }} />
              </div>
            </div>
            <div className="grid shrink-0 grid-cols-2 gap-2">
              {prevRoom ? (
                <Link href={`${basePath}/${prevRoom.id}`} className={cn(navBtn, "bg-white/10 text-white ring-white/15 hover:bg-white/20")} aria-label={`Previous room, ${prevRoom.room_number}`}>
                  <ChevronLeft className="size-4 shrink-0" /> <span className="truncate">{prevRoom.room_number}</span>
                </Link>
              ) : (
                <span className={cn(navBtn, "cursor-default bg-white/5 text-white/35 ring-white/10")}>
                  <ChevronLeft className="size-4 shrink-0" /> First
                </span>
              )}
              {nextRoom ? (
                <Link href={`${basePath}/${nextRoom.id}`} className={cn(navBtn, "justify-end bg-white/10 text-white ring-white/15 hover:bg-white/20")} aria-label={`Next room, ${nextRoom.room_number}`}>
                  <span className="truncate">{nextRoom.room_number}</span> <ChevronRight className="size-4 shrink-0" />
                </Link>
              ) : (
                <span className={cn(navBtn, "cursor-default justify-end bg-white/5 text-white/35 ring-white/10")}>
                  Last <ChevronRight className="size-4 shrink-0" />
                </span>
              )}
            </div>
          </div>
        )}
      </section>

      <RoomRoundForm
        key={roomId}
        roomId={roomId}
        students={data.students}
        photos={photos}
        meals={meals.map((m) => {
          const c = MEAL_COLORS[m.code] ?? MEAL_COLORS.lunch;
          return { code: m.code, name: m.name, tone: { tile: c.tile, soft: c.soft, text: c.text, ring: c.ring } };
        })}
        locked={locked}
        lateEdit={info.locked && !locked}
        cutoff={formatTime(info.cutoff)}
        nextHref={next ? `${basePath}/${next.id}` : null}
        doneHref={basePath}
      />
    </div>
  );
}
