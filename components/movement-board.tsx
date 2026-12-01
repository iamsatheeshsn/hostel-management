import Link from "next/link";
import { AlertTriangle, ArrowRight, Clock, DoorOpen, Home, MessageSquareText, Phone, Timer, type LucideIcon } from "lucide-react";
import { dueOut, nowSql, outNow, type LeaveRow, type OutRow } from "@/lib/leave";
import { query, queryOne } from "@/lib/db";
import { cn, formatDate } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/pagination";
import { StudentPhoto } from "@/components/student-photo";
import { paginateArray } from "@/lib/paging";
import { CheckInButton, CheckOutButton } from "./movement-forms";
import { MovementSummary } from "./movement-summary";
import { can } from "@/lib/rbac";

type Person = { id: number; photo_v: number | null; parent_mobile: string | null; parent_relation: string | null };
type Tone = "rose" | "amber" | "brand" | "slate";

const ms = (d: string) => new Date(d.replace(" ", "T")).getTime();
const minsBetween = (from: string, to: string) => (ms(to) - ms(from)) / 60000;

/** "25 min", "3 h", "2 days 4 h" */
function dur(mins: number) {
  const m = Math.max(1, Math.round(mins));
  if (m < 60) return `${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h`;
  const d = Math.floor(h / 24);
  const rh = h % 24;
  return `${d} day${d === 1 ? "" : "s"}${rh && d < 3 ? ` ${rh} h` : ""}`;
}

/** Time indicator for a student who has approved leave but hasn't left. */
function leavingClock(l: LeaveRow, now: string): { text: string; tone: Tone; icon: LucideIcon } {
  const toStart = minsBetween(now, l.from_at);
  if (toStart > 0) return { text: `Leaves in ${dur(toStart)}`, tone: "brand", icon: Clock };
  const toEnd = minsBetween(now, l.to_at);
  if (toEnd <= 0) return { text: `Leave ended ${dur(-toEnd)} ago`, tone: "slate", icon: Clock };
  return { text: toStart > -60 ? "Can leave now" : `Could leave ${dur(-toStart)} ago`, tone: "amber", icon: DoorOpen };
}

/** Time indicator for a student who is outside. */
function outsideClock(o: OutRow, now: string): { text: string; tone: Tone; icon: LucideIcon } {
  if (Number(o.overdue)) return { text: `Late by ${dur(minsBetween(o.to_at!, now))}`, tone: "rose", icon: AlertTriangle };
  if (!o.to_at) return { text: `Out for ${dur(minsBetween(o.out_since, now))}`, tone: "amber", icon: Timer };
  const left = minsBetween(now, o.to_at);
  if (left <= 0) return { text: "Due back now", tone: "amber", icon: Timer };
  return { text: `Due back in ${dur(left)}`, tone: "brand", icon: Timer };
}

const CLOCK: Record<Tone, string> = {
  rose: "bg-rose-600 text-white shadow-sm shadow-rose-600/30",
  amber: "bg-amber-50 text-amber-800 ring-1 ring-amber-200",
  brand: "bg-brand-50 text-brand-800 ring-1 ring-brand-100",
  slate: "bg-stone-100 text-stone-600 ring-1 ring-stone-200",
};

function ClockPill({ clock }: { clock: { text: string; tone: Tone; icon: LucideIcon } }) {
  return (
    <span className={cn("inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold", CLOCK[clock.tone])}>
      <clock.icon className="size-3.5 shrink-0" />
      <span className="truncate">{clock.text}</span>
    </span>
  );
}

/** One end of the leave window: big day, month, weekday and time. */
function DateCell({ label, at, tone }: { label: string; at: string | null; tone?: "rose" | "dim" }) {
  return (
    <div className={cn("min-w-0 flex-1 rounded-xl px-3 py-2 ring-1", tone === "rose" ? "bg-rose-50 ring-rose-200" : "bg-white ring-line/70")}>
      <p className={cn("text-[10px] font-bold uppercase tracking-[0.12em]", tone === "rose" ? "text-rose-600" : "text-muted")}>{label}</p>
      {at ? (
        <>
          <p className="mt-0.5 flex items-baseline gap-1">
            <span className={cn("num font-display text-xl font-semibold leading-none", tone === "dim" ? "text-ink-600" : tone === "rose" ? "text-rose-700" : "text-ink-900")}>
              {formatDate(at, { day: "numeric" })}
            </span>
            <span className="text-xs font-semibold text-body">{formatDate(at, { month: "short" })}</span>
          </p>
          <p className="mt-0.5 truncate text-[11.5px] text-muted">
            {formatDate(at, { weekday: "short" })} · {formatDate(at, { hour: "numeric", minute: "2-digit" }).split(", ").pop()}
          </p>
        </>
      ) : (
        <p className="mt-1 text-xs font-medium text-muted">No return time</p>
      )}
    </div>
  );
}

function Window({ from, to }: { from: React.ReactNode; to: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-1.5 rounded-2xl bg-canvas/80 p-1.5 ring-1 ring-line/60 sm:max-w-md">
      {from}
      <ArrowRight className="size-3.5 shrink-0 text-ink-300" aria-hidden />
      {to}
    </div>
  );
}

/** Call link to the student's parent. */
function ParentCall({ p, name }: { p: Person | undefined; name: string }) {
  if (!p?.parent_mobile) return null;
  return (
    <a
      href={`tel:${p.parent_mobile}`}
      title={`Call ${name.split(" ")[0]}'s ${p.parent_relation ?? "parent"}`}
      className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-3.5 text-sm font-semibold text-body ring-1 ring-line-strong transition hover:text-brand-700 hover:ring-brand-300 sm:h-9 sm:px-3 sm:text-xs"
    >
      <Phone className="size-4 text-brand-600 sm:size-3.5" />
      <span className="hidden capitalize text-muted sm:inline">{p.parent_relation ?? "Parent"}</span>
      <span className="num">{p.parent_mobile}</span>
    </a>
  );
}

/** A student card: photo, who they are, when, and the gate action. */
function StudentCard({
  id,
  name,
  regNo,
  room,
  person,
  nameNode,
  chips,
  clock,
  note,
  dates,
  action,
  accent,
}: {
  id: number;
  name: string;
  regNo: string;
  room: string | null;
  person: Person | undefined;
  nameNode: React.ReactNode;
  chips: React.ReactNode;
  clock: { text: string; tone: Tone; icon: LucideIcon };
  note: string | null;
  dates: React.ReactNode;
  action: React.ReactNode;
  accent: "rose" | "sky" | "brand" | "amber";
}) {
  const late = accent === "rose";
  return (
    <li
      className={cn(
        "relative overflow-clip rounded-[20px] border p-4 pl-5 shadow-[0_1px_2px_rgb(16_24_40/0.04),0_8px_20px_-12px_rgb(16_24_40/0.18)] sm:p-5 sm:pl-6",
        late ? "border-rose-200 bg-gradient-to-br from-rose-50 to-white" : "border-line/80 bg-white"
      )}
    >
      <span
        className={cn(
          "absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b",
          accent === "rose" ? "from-rose-400 to-pink-600" : accent === "amber" ? "from-amber-300 to-orange-500" : accent === "sky" ? "from-sky-400 to-blue-600" : "from-brand-300 to-brand-500"
        )}
        aria-hidden
      />
      <div className="flex items-start gap-3.5">
        <StudentPhoto id={id} name={name} v={person?.photo_v} size="lg" square className={late ? "ring-2 ring-rose-300" : "ring-1 ring-line"} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="min-w-0 truncate text-[15px] font-semibold text-ink-900">{nameNode}</p>
            {chips}
          </div>
          <p className="mt-0.5 truncate text-xs text-muted">
            <span className="num">{regNo}</span>
            {room ? ` · Room ${room}` : " · No room"}
          </p>
          <div className="mt-2">
            <ClockPill clock={clock} />
          </div>
        </div>
      </div>
      {note && (
        <p className="mt-3 flex items-start gap-2 text-[13px] text-muted">
          <MessageSquareText className="mt-0.5 size-3.5 shrink-0" />
          <span className="line-clamp-2 min-w-0">{note}</span>
        </p>
      )}
      <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        {dates}
        {(person?.parent_mobile || action) && (
          <div className="flex items-start gap-2 sm:flex-col sm:items-stretch">
            <ParentCall p={person} name={name} />
            {action && <div className="min-w-0 flex-1 sm:flex-none">{action}</div>}
          </div>
        )}
      </div>
    </li>
  );
}

function SectionHead({ id, icon: Icon, title, description, count, extra, tone }: { id: string; icon: LucideIcon; title: string; description: string; count: number; extra?: React.ReactNode; tone: "sky" | "brand" }) {
  return (
    <div id={id} className="mb-3 flex scroll-mt-24 items-start gap-3">
      <span
        className={cn(
          "grid size-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-md",
          tone === "sky" ? "from-sky-400 to-blue-600 shadow-sky-500/30" : "from-brand-400 to-brand-600 shadow-brand-500/30"
        )}
      >
        <Icon className="size-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="flex flex-wrap items-center gap-2 font-display text-lg font-semibold text-ink-900 sm:text-xl">
          {title}
          <span className="num rounded-full bg-white px-2 py-0.5 text-xs font-bold text-body ring-1 ring-line">{count}</span>
          {extra}
        </h2>
        <p className="text-sm text-muted">{description}</p>
      </div>
    </div>
  );
}

const inList = (ids: number[]) => ids.map(() => "?").join(",") || "NULL";

/** Students due to leave today (approved leave) and students currently outside. */
export async function MovementBoard({
  blockIds,
  studentHref,
  path,
  params = {},
  summary,
}: {
  blockIds?: number[];
  studentHref?: string;
  /** Page the board is on, for the page links of each list. */
  path: string;
  params?: Record<string, string | string[] | undefined>;
  /** Show the gate desk banner with today's numbers above the lists. */
  summary?: boolean;
}) {
  // Check-out / check-in buttons need the Add permission on Leave & movement
  const canMove = await can("leave", "add");
  const [due, out] = await Promise.all([dueOut(blockIds), outNow(blockIds)]);
  const now = nowSql();
  const today = now.slice(0, 10);

  // Late first (most late at the top), then by return time, then unplanned exits; late students are never pushed to a later page
  const rank = (o: OutRow) => (Number(o.overdue) ? 0 : o.to_at ? 1 : 2);
  const sortedOut = [...out].sort((a, b) => rank(a) - rank(b) || (a.to_at ?? a.out_since).localeCompare(b.to_at ?? b.out_since));
  const dueP = paginateArray(due, params.due, 10);
  const outP = paginateArray(sortedOut, params.out, 10);
  const late = out.filter((o) => Number(o.overdue)).length;

  // Photos, parent phone, and the leave type of those outside, for the rows on screen
  const ids = [...new Set([...dueP.rows.map((l) => l.student_id), ...outP.rows.map((o) => o.student_id)])];
  const leaveIds = outP.rows.map((o) => o.leave_id).filter((x): x is number => !!x);
  const [people, leaves, moved] = await Promise.all([
    ids.length
      ? query<Person>(
          `SELECT s.id, IF(s.photo_path IS NULL, NULL, UNIX_TIMESTAMP(s.updated_at)) AS photo_v, p.mobile AS parent_mobile, p.relation AS parent_relation
             FROM students s
             LEFT JOIN student_parents sp ON sp.student_id = s.id AND sp.is_primary = 1
             LEFT JOIN parents p ON p.id = sp.parent_id
            WHERE s.id IN (${inList(ids)})`,
          ids
        )
      : Promise.resolve([] as Person[]),
    leaveIds.length
      ? query<{ id: number; label: string }>(
          `SELECT l.id, COALESCE(lt.label, l.leave_type) AS label
             FROM leave_requests l LEFT JOIN master_values lt ON lt.type = 'leave_type' AND lt.code = l.leave_type
            WHERE l.id IN (${inList(leaveIds)})`,
          leaveIds
        )
      : Promise.resolve([] as { id: number; label: string }[]),
    summary
      ? queryOne<{ back: number | null; left_: number | null }>(
          `SELECT COUNT(DISTINCT CASE WHEN m.direction = 'in' THEN m.student_id END) AS back,
                  COUNT(DISTINCT CASE WHEN m.direction = 'out' THEN m.student_id END) AS left_
             FROM movements m
             LEFT JOIN room_allocations ra ON ra.student_id = m.student_id AND ra.end_date IS NULL
             LEFT JOIN rooms r ON r.id = ra.room_id
            WHERE DATE(m.moved_at) = ? ${blockIds ? `AND r.block_id IN (${inList(blockIds)})` : ""}`,
          [today, ...(blockIds ?? [])]
        )
      : Promise.resolve(null),
  ]);
  const person = new Map<number, Person>();
  for (const p of people) if (!person.has(p.id)) person.set(p.id, p);
  const typeOf = new Map(leaves.map((l) => [l.id, l.label]));

  const name = (id: number, n: string) => (studentHref ? <Link href={`${studentHref}/${id}`} className="hover:underline">{n}</Link> : n);

  return (
    <>
      {summary && (
        <MovementSummary
          now={now}
          due={due.length}
          out={out.length}
          late={late}
          unplanned={out.filter((o) => !o.leave_id).length}
          leftToday={Number(moved?.left_ ?? 0)}
          backToday={Number(moved?.back ?? 0)}
          dueBackToday={out.filter((o) => !Number(o.overdue) && o.to_at?.startsWith(today)).length}
        />
      )}
      <div className="grid items-start gap-8 xl:grid-cols-2 xl:gap-6">
        <section className="min-w-0">
          <SectionHead id="leaving" icon={DoorOpen} tone="sky" title="Leaving on approved leave" description="Check them out when they actually leave." count={due.length} />
          {due.length === 0 ? (
            <Card>
              <EmptyState icon={<DoorOpen className="size-6" />} title="Nobody is due to leave" description="Students with approved leave show up here on the day they go." />
            </Card>
          ) : (
            <ul className="space-y-3">
              {dueP.rows.map((l) => {
                const clock = leavingClock(l, now);
                return (
                  <StudentCard
                    key={l.id}
                    id={l.student_id}
                    name={l.full_name}
                    regNo={l.reg_no}
                    room={l.room_number}
                    person={person.get(l.student_id)}
                    nameNode={name(l.student_id, l.full_name)}
                    chips={<Badge tone="sky">{l.leave_type_label}</Badge>}
                    clock={clock}
                    note={[l.reason, l.destination].filter(Boolean).join(" · ") || null}
                    dates={<Window from={<DateCell label="Leaves" at={l.from_at} />} to={<DateCell label="Back by" at={l.to_at} />} />}
                    action={canMove ? <CheckOutButton studentId={l.student_id} leaveId={l.id} name={l.full_name.split(" ")[0]} /> : null}
                    accent={clock.tone === "amber" ? "amber" : "sky"}
                  />
                );
              })}
            </ul>
          )}
          {dueP.pages > 1 && (
            <Card className="mt-3 overflow-hidden [&>nav]:border-t-0">
              <Pagination {...dueP} path={path} params={params} pageKey="due" noun={["student", "students"]} />
            </Card>
          )}
        </section>

        <section className="min-w-0">
          <SectionHead
            id="out-now"
            icon={Home}
            tone="brand"
            title="Outside the hostel now"
            description="Check them in when they return."
            count={out.length}
            extra={
              late > 0 && (
                <Badge tone="rose" dot>
                  {late} late
                </Badge>
              )
            }
          />
          {out.length === 0 ? (
            <Card>
              <EmptyState icon={<Home className="size-6" />} title="Everyone is in" description="Students you check out show up here until they come back." />
            </Card>
          ) : (
            <ul className="space-y-3">
              {outP.rows.map((o) => {
                const isLate = !!Number(o.overdue);
                const type = o.leave_id ? typeOf.get(o.leave_id) : null;
                return (
                  <StudentCard
                    key={o.student_id}
                    id={o.student_id}
                    name={o.full_name}
                    regNo={o.reg_no}
                    room={o.room_number}
                    person={person.get(o.student_id)}
                    nameNode={name(o.student_id, o.full_name)}
                    chips={
                      <>
                        {isLate && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                            <AlertTriangle className="size-3" /> Late
                          </span>
                        )}
                        {!o.leave_id ? (
                          <span className="rounded-md bg-saffron-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-saffron-700">Unplanned</span>
                        ) : (
                          type && <Badge tone="sky">{type}</Badge>
                        )}
                      </>
                    }
                    clock={outsideClock(o, now)}
                    note={o.reason ?? o.note}
                    dates={<Window from={<DateCell label="Left" at={o.out_since} tone="dim" />} to={<DateCell label="Back by" at={o.to_at} tone={isLate ? "rose" : undefined} />} />}
                    action={canMove ? <CheckInButton studentId={o.student_id} name={o.full_name} /> : null}
                    accent={isLate ? "rose" : o.leave_id ? "brand" : "amber"}
                  />
                );
              })}
            </ul>
          )}
          {outP.pages > 1 && (
            <Card className="mt-3 overflow-hidden [&>nav]:border-t-0">
              <Pagination {...outP} path={path} params={params} pageKey="out" noun={["student", "students"]} />
            </Card>
          )}
        </section>
      </div>
    </>
  );
}
