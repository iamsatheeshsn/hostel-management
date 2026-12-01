import Link from "next/link";
import { CheckCircle2, ChevronRight, Clock, DoorOpen, Lock, MoonStar, UserCheck, Users, UserX } from "lucide-react";
import { cn, formatDate, pct } from "@/lib/utils";
import { formatTime } from "@/lib/meals";
import type { RoundRoom } from "@/lib/round";
import type { MealStat } from "@/lib/serving";
import { MEAL_COLORS } from "@/components/meal-stats";
import { MEAL_ICON } from "@/components/student/ui";

const FILTERS = [
  { key: "all", label: "All rooms" },
  { key: "todo", label: "To do" },
  { key: "done", label: "Done" },
  { key: "absent", label: "Absent" },
] as const;

/** Minutes until the cut-off time today ("22:30"), or null once it has passed. */
function minutesLeft(cutoff: string) {
  const [h, m] = cutoff.split(":").map(Number);
  const now = new Date();
  const end = new Date(now);
  end.setHours(h, m, 0, 0);
  const mins = Math.round((end.getTime() - now.getTime()) / 60000);
  return mins > 0 ? mins : null;
}
const inWords = (mins: number) => (mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60 ? `${mins % 60} min` : ""}`.trim() : `${mins} min`);

/** Night round: progress, tomorrow's meal count and the rooms by floor. Used by the warden and the office. */
export function RoundOverview({
  rooms,
  night,
  mealDate,
  cutoff,
  locked,
  basePath,
  listPath,
  show = "all",
  tomorrow,
  admin,
}: {
  rooms: RoundRoom[];
  night: string;
  mealDate: string;
  cutoff: string;
  locked: boolean;
  /** Where a room opens, e.g. /warden/round */
  basePath: string;
  /** This page, for the filter links */
  listPath: string;
  show?: string;
  /** Meals booked so far for tomorrow */
  tomorrow?: MealStat[];
  admin?: boolean;
}) {
  const isDone = (r: RoundRoom) => r.marked >= r.occupants;
  const done = rooms.filter(isDone).length;
  const students = rooms.reduce((a, r) => a + Number(r.occupants), 0);
  const marked = rooms.reduce((a, r) => a + Number(r.marked), 0);
  const present = rooms.reduce((a, r) => a + Number(r.present ?? 0), 0);
  const absent = rooms.reduce((a, r) => a + Number(r.absent ?? 0), 0);
  const outside = rooms.reduce((a, r) => a + Number(r.outside ?? 0), 0);
  const p = pct(done, rooms.length);
  const firstPending = rooms.find((r) => !isDone(r));
  const left = locked ? null : minutesLeft(cutoff);

  const filter = FILTERS.some((f) => f.key === show) ? show : "all";
  const visible = rooms.filter((r) => (filter === "todo" ? !isDone(r) : filter === "done" ? isDone(r) : filter === "absent" ? Number(r.absent) > 0 : true));
  const count = { all: rooms.length, todo: rooms.length - done, done, absent: rooms.filter((r) => Number(r.absent) > 0).length };
  const groups = new Map<string, RoundRoom[]>();
  visible.forEach((r) => {
    const k = `${r.block_name} · ${r.floor_name}`;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  });

  const r = 46;
  const c = 2 * Math.PI * r;

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="hero-mesh relative isolate animate-fade-up overflow-clip rounded-[28px] text-white shadow-[0_24px_50px_-24px] shadow-brand-900/50">
        <div className="mesh-grid pointer-events-none absolute inset-0 -z-10" aria-hidden />
        <div className="pointer-events-none absolute -right-16 -top-20 -z-10 size-72 rounded-full border border-white/[0.07]" aria-hidden />
        <div className="flex flex-col gap-6 px-6 pb-6 pt-6 sm:px-8 sm:pt-7 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/85 ring-1 ring-white/15">
                <MoonStar className="size-3.5 text-saffron-300" /> Night of {formatDate(night, { weekday: "long", day: "numeric", month: "short" })}
              </span>
              <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold", locked ? "bg-rose-500/20 text-rose-100 ring-1 ring-rose-300/30" : "bg-saffron-400 text-ink-900")}>
                {locked ? <Lock className="size-3.5" /> : <Clock className="size-3.5" />}
                {locked ? `Closed at ${formatTime(cutoff)}` : left ? `Closes in ${inWords(left)} · ${formatTime(cutoff)}` : `Closes at ${formatTime(cutoff)}`}
              </span>
            </div>
            <h1 className="mt-3 font-display text-3xl font-medium tracking-tight sm:text-[40px]">
              <span className="num text-saffron-300">{done}</span>
              <span className="text-white/50"> / {rooms.length}</span> rooms done
            </h1>
            <p className="mt-1.5 text-sm text-white/70">Meals are being booked for {formatDate(mealDate, { weekday: "long", day: "numeric", month: "short" })}.</p>
            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              {firstPending && (!locked || admin) && (
                <Link href={`${basePath}/${firstPending.id}`} className="inline-flex h-11 items-center gap-2 rounded-xl bg-saffron-400 px-5 text-sm font-bold text-ink-900 shadow-lg shadow-black/20 transition hover:bg-saffron-300">
                  {done === 0 ? "Start round" : "Continue round"} · Room {firstPending.room_number} <ChevronRight className="size-4" />
                </Link>
              )}
              {!firstPending && rooms.length > 0 && (
                <span className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-400/20 px-4 text-sm font-semibold text-emerald-100 ring-1 ring-emerald-300/30">
                  <CheckCircle2 className="size-4" /> All rooms done for tonight
                </span>
              )}
            </div>
          </div>

          {/* Progress ring */}
          <div className="relative mx-auto size-36 shrink-0 lg:mx-0">
            <svg viewBox="0 0 110 110" className="size-36 -rotate-90">
              <circle cx="55" cy="55" r={r} className="fill-none stroke-white/15" strokeWidth="10" />
              <circle cx="55" cy="55" r={r} className="fill-none stroke-saffron-300 transition-all" strokeWidth="10" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - p / 100)} />
            </svg>
            <div className="absolute inset-0 grid place-items-center text-center">
              <div>
                <p className="num font-display text-3xl font-semibold leading-none">{p}%</p>
                <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.14em] text-white/60">of rooms</p>
              </div>
            </div>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 border-t border-white/10 bg-black/15 sm:grid-cols-4">
          {[
            { label: "Checked", value: `${marked}/${students}`, sub: "students marked", icon: Users, cls: "text-white" },
            { label: "Present", value: present, sub: "in their room", icon: UserCheck, cls: "text-emerald-200" },
            { label: "Absent", value: absent, sub: absent ? "parents are told" : "nobody missing", icon: UserX, cls: absent ? "text-rose-200" : "text-white" },
            { label: "Outside", value: outside, sub: "out at the gate", icon: DoorOpen, cls: "text-saffron-200" },
          ].map((s, i) => (
            <div key={s.label} className={cn("flex items-center gap-3 border-white/10 px-5 py-4", i % 2 === 1 && "border-l", i >= 2 && "border-t sm:border-t-0", i === 2 && "sm:border-l")}>
              <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-white/10 ring-1 ring-white/10">
                <s.icon className={cn("size-[18px]", s.cls)} />
              </span>
              <span className="min-w-0">
                <span className="block text-[10.5px] font-bold uppercase tracking-[0.12em] text-white/55">{s.label}</span>
                <span className={cn("num block text-lg font-semibold leading-tight", s.cls)}>{s.value}</span>
                <span className="block truncate text-[11px] text-white/55">{s.sub}</span>
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Tomorrow's meals so far */}
      {tomorrow && tomorrow.length > 0 && (
        <section>
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold text-ink-900">Tomorrow&apos;s meals so far</h2>
              <p className="text-sm text-muted">Booked for {formatDate(mealDate, { weekday: "long", day: "numeric", month: "short" })}. The count grows as rooms are marked.</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {tomorrow.map((m) => {
              const col = MEAL_COLORS[m.code] ?? MEAL_COLORS.lunch;
              const Icon = MEAL_ICON[m.code];
              return (
                <div key={m.code} className={cn("flex items-center gap-3 rounded-2xl bg-white px-4 py-3.5 shadow-card ring-1", col.ring)}>
                  <span className={cn("grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-md", col.tile)}>
                    {Icon && <Icon className="size-5" />}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-muted">{m.name}</p>
                    <p className="num text-2xl font-semibold leading-tight text-ink-900">{m.booked}</p>
                    <p className="truncate text-[11px] text-muted">
                      {m.veg} veg · {m.nonVeg} non-veg
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Filters */}
      {rooms.length > 0 && (
        <nav className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {FILTERS.map((f) => (
            <Link
              key={f.key}
              href={f.key === "all" ? listPath : `${listPath}?show=${f.key}`}
              className={cn(
                "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold transition",
                filter === f.key ? "bg-ink-900 text-white shadow" : "bg-white text-muted ring-1 ring-line hover:text-body"
              )}
            >
              {f.label} <span className="opacity-60">{count[f.key]}</span>
            </Link>
          ))}
        </nav>
      )}

      {[...groups.entries()].map(([label, list]) => {
        const all = rooms.filter((x) => `${x.block_name} · ${x.floor_name}` === label);
        const fd = all.filter(isDone).length;
        return (
          <section key={label}>
            <div className="mb-3 flex items-center gap-3">
              <h2 className="font-display text-lg font-semibold text-ink-900">{label}</h2>
              <span className="h-1.5 max-w-40 flex-1 overflow-hidden rounded-full bg-line">
                <span className="block h-full rounded-full bg-gradient-to-r from-brand-400 to-emerald-500" style={{ width: `${pct(fd, all.length)}%` }} />
              </span>
              <span className="ml-auto text-xs font-semibold text-muted">
                {fd}/{all.length} done
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(180px,1fr))]">
              {list.map((room) => {
                const finished = isDone(room);
                const partial = room.marked > 0 && !finished;
                const nAbsent = Number(room.absent ?? 0);
                const nPresent = Number(room.present ?? 0);
                const dots = [
                  ...Array.from({ length: nPresent }, () => "bg-emerald-500"),
                  ...Array.from({ length: nAbsent }, () => "bg-rose-500"),
                  ...Array.from({ length: Math.max(0, room.occupants - nPresent - nAbsent) }, () => "bg-line-strong"),
                ];
                return (
                  <Link
                    key={room.id}
                    href={`${basePath}/${room.id}`}
                    className={cn(
                      "group relative overflow-clip rounded-[20px] border p-4 pl-5 shadow-[0_1px_2px_rgb(16_24_40/0.04),0_8px_20px_-12px_rgb(16_24_40/0.18)] transition hover:-translate-y-0.5 hover:shadow-pop",
                      nAbsent > 0 ? "border-rose-200 bg-gradient-to-br from-rose-50 to-white" : finished ? "border-emerald-200 bg-gradient-to-br from-emerald-50 to-white" : partial ? "border-amber-200 bg-gradient-to-br from-amber-50 to-white" : "border-line/80 bg-white"
                    )}
                  >
                    <span
                      className={cn("absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b", nAbsent > 0 ? "from-rose-400 to-pink-600" : finished ? "from-emerald-400 to-teal-600" : partial ? "from-amber-300 to-orange-500" : "from-brand-300 to-brand-500")}
                      aria-hidden
                    />
                    <div className="flex items-start justify-between gap-2">
                      <p className="num text-xl font-semibold text-ink-900">{room.room_number}</p>
                      {finished ? (
                        <span className="grid size-7 place-items-center rounded-full bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-md shadow-emerald-500/30">
                          <CheckCircle2 className="size-4" />
                        </span>
                      ) : (
                        <ChevronRight className="size-4 text-ink-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600" />
                      )}
                    </div>
                    <div className="mt-3 flex gap-1" aria-hidden>
                      {dots.map((d, i) => (
                        <span key={i} className={cn("h-1.5 flex-1 rounded-full", d)} />
                      ))}
                    </div>
                    <p className="mt-2 text-xs font-medium text-muted">
                      {finished ? "Done" : partial ? `${room.marked}/${room.occupants} marked` : "Not visited"} · {room.occupants} student{room.occupants > 1 ? "s" : ""}
                    </p>
                    {(nAbsent > 0 || Number(room.outside) > 0) && (
                      <p className="mt-1 flex flex-wrap gap-x-2 text-xs font-semibold">
                        {nAbsent > 0 && <span className="text-rose-600">{nAbsent} absent</span>}
                        {Number(room.outside) > 0 && <span className="text-amber-700">{room.outside} outside</span>}
                      </p>
                    )}
                  </Link>
                );
              })}
            </div>
          </section>
        );
      })}
      {rooms.length === 0 && <p className="rounded-2xl border border-dashed border-line-strong bg-white p-8 text-center text-sm text-muted">No occupied rooms to visit.</p>}
      {rooms.length > 0 && visible.length === 0 && <p className="rounded-2xl border border-dashed border-line-strong bg-white p-8 text-center text-sm text-muted">No rooms match this filter.</p>}
    </div>
  );
}
