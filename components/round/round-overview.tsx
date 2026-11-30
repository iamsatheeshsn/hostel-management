import Link from "next/link";
import { CheckCircle2, ChevronRight, Clock, Lock, MoonStar, UserX } from "lucide-react";
import { cn, formatDate, pct } from "@/lib/utils";
import { formatTime } from "@/lib/meals";
import type { RoundRoom } from "@/lib/round";


/** Header card with round progress + floor-grouped room list. Used by warden and admin. */
export function RoundOverview({
  rooms,
  night,
  mealDate,
  cutoff,
  locked,
  basePath,
  admin,
}: {
  rooms: RoundRoom[];
  night: string;
  mealDate: string;
  cutoff: string;
  locked: boolean;
  basePath: string;
  admin?: boolean;
}) {
  const done = rooms.filter((r) => r.marked >= r.occupants).length;
  const absent = rooms.reduce((a, r) => a + Number(r.absent ?? 0), 0);
  const p = pct(done, rooms.length);
  const firstPending = rooms.find((r) => r.marked < r.occupants);
  const groups = new Map<string, RoundRoom[]>();
  rooms.forEach((r) => {
    const k = `${r.block_name} · ${r.floor_name}`;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  });

  return (
    <div className="space-y-6">
      <section className="hero-mesh isolate relative animate-fade-up overflow-clip rounded-[28px] p-6 text-white sm:p-8 shadow-[0_24px_50px_-24px] shadow-brand-900/50"><div className="mesh-grid pointer-events-none absolute inset-0 -z-10" aria-hidden /><div className="pointer-events-none absolute -right-10 -top-16 -z-10 size-56 rounded-full bg-white/10 blur-3xl" aria-hidden />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="flex items-center gap-2 text-sm font-medium text-ink-300">
              <MoonStar className="size-4 text-saffron-300" /> Night of {formatDate(night, { weekday: "long", day: "numeric", month: "short" })}
            </p>
            <h1 className="mt-2 font-display text-3xl font-medium tracking-tight sm:text-4xl">
              <span className="num text-saffron-300">{done}</span>
              <span className="text-ink-300"> / {rooms.length}</span> rooms done
            </h1>
            <p className="mt-2 text-sm text-ink-300">Meals are being booked for {formatDate(mealDate, { weekday: "long", day: "numeric", month: "short" })}.</p>
          </div>
          <div className={cn("flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-bold", locked ? "bg-rose-500/15 text-rose-200" : "bg-white/10 text-saffron-200")}>
            {locked ? <Lock className="size-3.5" /> : <Clock className="size-3.5" />}
            {locked ? `Closed at ${formatTime(cutoff)}` : `Closes at ${formatTime(cutoff)}`}
          </div>
        </div>
        <div className="mt-6 h-2.5 overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-gradient-to-r from-brand-400 to-saffron-400 transition-all" style={{ width: `${p}%` }} />
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {firstPending && (!locked || admin) && (
            <Link href={`${basePath}/${firstPending.id}`} className="inline-flex h-11 items-center gap-2 rounded-xl bg-saffron-400 px-5 text-sm font-bold text-ink-900 transition hover:bg-saffron-300">
              {done === 0 ? "Start round" : "Continue round"} · Room {firstPending.room_number} <ChevronRight className="size-4" />
            </Link>
          )}
          {!firstPending && rooms.length > 0 && (
            <span className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold text-white">
              <CheckCircle2 className="size-4" /> All rooms done for tonight
            </span>
          )}
          {absent > 0 && (
            <span className="inline-flex items-center gap-2 rounded-xl bg-rose-500/15 px-4 py-2.5 text-sm font-semibold text-rose-200">
              <UserX className="size-4" /> {absent} absent from room
            </span>
          )}
        </div>
      </section>

      {[...groups.entries()].map(([label, list]) => (
        <section key={label}>
          <div className="mb-3 flex items-center gap-3">
            <h2 className="font-display text-lg font-semibold text-ink-900">{label}</h2>
            <span className="h-px flex-1 bg-line" />
            <span className="text-xs font-semibold text-muted">
              {list.filter((r) => r.marked >= r.occupants).length}/{list.length}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(180px,1fr))]">
            {list.map((r) => {
              const isDone = r.marked >= r.occupants;
              const partial = r.marked > 0 && !isDone;
              return (
                <Link
                  key={r.id}
                  href={`${basePath}/${r.id}`}
                  className={cn(
                    "relative overflow-clip rounded-[20px] border p-4 pl-5 shadow-[0_1px_2px_rgb(16_24_40/0.04),0_8px_20px_-12px_rgb(16_24_40/0.18)] transition hover:-translate-y-0.5 hover:shadow-pop",
                    isDone ? "border-emerald-200 bg-gradient-to-br from-emerald-50 to-white" : partial ? "border-amber-200 bg-gradient-to-br from-amber-50 to-white" : "border-line/80 bg-white"
                  )}
                >
                  <span
                    className={cn(
                      "absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b",
                      Number(r.absent) > 0 ? "from-rose-400 to-pink-600" : isDone ? "from-emerald-400 to-teal-600" : partial ? "from-amber-300 to-orange-500" : "from-brand-300 to-brand-500"
                    )}
                    aria-hidden
                  />
                  <div className="flex items-start justify-between">
                    <p className="num text-xl font-semibold text-ink-900">{r.room_number}</p>
                    {isDone ? (
                      <span className="grid size-7 place-items-center rounded-full bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-md shadow-emerald-500/30">
                        <CheckCircle2 className="size-4" />
                      </span>
                    ) : (
                      <span className={cn("mt-1 size-2.5 rounded-full", partial ? "bg-amber-400" : "bg-brand-400")} />
                    )}
                  </div>
                  <p className="mt-3 text-xs font-medium text-muted">
                    {isDone ? "Done" : partial ? `${r.marked}/${r.occupants} marked` : "Pending"} · {r.occupants} student{r.occupants > 1 ? "s" : ""}
                  </p>
                  {Number(r.absent) > 0 && <p className="mt-1 text-xs font-semibold text-rose-600">{r.absent} absent</p>}
                </Link>
              );
            })}
          </div>
        </section>
      ))}
      {rooms.length === 0 && <p className="rounded-2xl border border-dashed border-line-strong bg-white p-8 text-center text-sm text-muted">No occupied rooms to visit.</p>}
    </div>
  );
}
