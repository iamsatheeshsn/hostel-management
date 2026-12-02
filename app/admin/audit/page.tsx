import type { Metadata } from "next";
import Link from "next/link";
import { Activity, Cpu, Filter, History, LogIn, Monitor, Smartphone, Trophy } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { query } from "@/lib/db";
import { addDays, formatTime, localDate } from "@/lib/meals";
import { USER_PHOTO_V } from "@/lib/user-photo";
import { parseUserAgent } from "@/lib/user-agent";
import { cn, formatDate } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/misc";
import { Badge, ROLE_LABEL, type Tone } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { UserPhoto } from "@/components/student-photo";
import { paginate } from "@/lib/paging";
import { Pagination } from "@/components/ui/pagination";

export const metadata: Metadata = { title: "Activity log" };

const PAGE = 50;

const ENTITY: Record<string, { label: string; link?: (id: string) => string }> = {
  student: { label: "Student", link: (id) => `/admin/students/${id}` },
  students: { label: "Students" },
  room: { label: "Room", link: (id) => `/admin/rooms/${id}` },
  rooms: { label: "Rooms", link: (id) => `/admin/hostel/${id}` },
  block: { label: "Block", link: (id) => `/admin/hostel/${id}` },
  floor: { label: "Floor" },
  user: { label: "Account" },
  role: { label: "Role", link: (id) => `/admin/users?tab=roles&role=${id}` },
  leave: { label: "Leave" },
  purchase: { label: "Purchase", link: (id) => `/canteen/inventory/purchases/${id}` },
  inventory_item: { label: "Item", link: (id) => `/canteen/inventory/items/${id}` },
  supplier: { label: "Supplier" },
  stock: { label: "Stock" },
  food_production: { label: "Food waste" },
  weekly_menu: { label: "Weekly menu", link: () => "/canteen/menu" },
  complaint: { label: "Complaint", link: (id) => `/admin/complaints/${id}` },
  technician: { label: "Technician", link: () => "/admin/complaints/technicians" },
  asset: { label: "Asset", link: (id) => `/asset/items/${id}` },
  asset_type: { label: "Asset type", link: () => "/asset/setup" },
  place: { label: "Place", link: (id) => `/asset/locations/place-${id}` },
  // entity_id is "type:id" (or "type:new"); the list page is /admin/masters/{type}
  master: { label: "List value", link: (id) => `/admin/masters/${encodeURIComponent(id.split(":")[0])}` },
  master_category: { label: "List", link: (id) => `/admin/masters/${encodeURIComponent(id)}` },
  settings: { label: "Settings", link: () => "/admin/settings" },
  report: { label: "Report", link: (id) => `/admin/reports/${id}` },
  backup: { label: "Backup" },
};

const isDay = (s: string | undefined): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

const ACTION_TONE: Record<string, Tone> = {
  create: "green",
  import: "green",
  allocate: "green",
  approve: "green",
  verify: "green",
  readmit: "green",
  resolve: "green",
  check_in: "green",
  update: "sky",
  transfer: "sky",
  headcount: "sky",
  move: "sky",
  save: "sky",
  status: "sky",
  forward: "sky",
  photo: "sky",
  set_permissions: "sky",
  change_role: "sky",
  delete: "rose",
  vacate: "rose",
  reject: "rose",
  failed: "rose",
  deactivate: "rose",
  release: "amber",
  late_headcount: "amber",
  reset_password: "amber",
  reset_device: "amber",
  check_out: "amber",
  toggle_status: "amber",
  photo_removed: "amber",
  set_own_password: "amber",
  adjust: "sky",
  issue: "sky",
  acknowledge: "sky",
  request_extension: "amber",
  approve_extension: "green",
  reject_extension: "rose",
  cancel: "rose",
  export: "violet",
  download: "violet",
};

/** Solid dot colour on the timeline, matching the action badge. */
const DOT: Record<Tone, string> = {
  green: "bg-emerald-500",
  sky: "bg-sky-500",
  rose: "bg-rose-500",
  amber: "bg-amber-500",
  violet: "bg-violet-500",
  slate: "bg-stone-400",
  ink: "bg-ink-900",
};

const words = (s: string) => s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

/** The details JSON as label/value pairs (or one plain line when it isn't JSON). Nothing is cut off. */
function detailPairs(raw: string | null): { pairs: [string, string][]; text: string } {
  if (!raw) return { pairs: [], text: "" };
  try {
    const d = JSON.parse(raw) as unknown;
    if (!d || typeof d !== "object" || Array.isArray(d)) return { pairs: [], text: String(raw) };
    const pairs: [string, string][] = [];
    for (const [k, v] of Object.entries(d as Record<string, unknown>)) {
      if (v === null || v === undefined || v === "") continue;
      if (Array.isArray(v)) {
        if (v.length && v.every((x) => typeof x !== "object")) pairs.push([words(k), v.join(", ")]);
        continue;
      }
      if (typeof v === "object") continue;
      pairs.push([words(k), typeof v === "boolean" ? (v ? "Yes" : "No") : String(v)]);
    }
    return { pairs, text: "" };
  } catch {
    return { pairs: [], text: raw };
  }
}

type Entry = {
  id: number;
  action: string;
  entity: string;
  entity_id: string | null;
  details: string | null;
  created_at: string;
  user_id: number | null;
  user: string | null;
  role: string | null;
  photo_v: number | null;
};

type Search = { tab?: string; entity?: string; user?: string; from?: string; to?: string; result?: string; page?: string };

const selectClass = "mt-1 block h-10 w-full rounded-xl border border-line-strong bg-white px-3 text-sm font-normal focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100 sm:w-48";
const dateClass = "mt-1 block h-10 w-full rounded-xl border border-line-strong bg-white px-3 text-sm font-normal focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100 sm:w-40";

/** The from–to filter as SQL on `col` (a 'YYYY-MM-DD hh:mm:ss' column). Plain string comparison, so it works on MySQL and the SQLite snapshot. */
function dateRange(sp: Search, col: string, where: string[], params: (string | number)[]) {
  let from = isDay(sp.from) ? sp.from : undefined;
  let to = isDay(sp.to) ? sp.to : undefined;
  if (from && to && from > to) [from, to] = [to, from];
  if (from) {
    where.push(`${col} >= ?`);
    params.push(`${from} 00:00:00`);
  }
  if (to) {
    where.push(`${col} < ?`);
    params.push(`${addDays(to, 1)} 00:00:00`);
  }
  return { from, to };
}

function DateInputs({ from, to }: { from?: string; to?: string }) {
  return (
    <>
      <label className="w-full text-[13px] font-semibold text-body sm:w-auto">
        From
        <input type="date" name="from" defaultValue={from ?? ""} max={localDate()} className={dateClass} />
      </label>
      <label className="w-full text-[13px] font-semibold text-body sm:w-auto">
        To
        <input type="date" name="to" defaultValue={to ?? ""} max={localDate()} className={dateClass} />
      </label>
    </>
  );
}

function TabLink({ href, active, icon, children }: { href: string; active: boolean; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition",
        active ? "bg-gradient-to-r from-brand-500 to-brand-600 text-white shadow-md shadow-brand-600/25" : "text-muted hover:bg-canvas hover:text-body"
      )}
    >
      {icon}
      {children}
    </Link>
  );
}

export default async function AuditPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requirePage("audit");
  const sp = await searchParams;
  const signins = sp.tab === "signins";
  return (
    <>
      <PageHeader
        title="Activity log"
        description={
          signins
            ? "Every sign-in attempt to any portal or app: who, when, from where and on what device."
            : "Every change made in the system: who did it and when. Records can't be edited or deleted from here."
        }
      />
      <div className="mb-6 inline-flex gap-1 rounded-2xl bg-white/80 p-1 shadow-sm ring-1 ring-line">
        <TabLink href="/admin/audit" active={!signins} icon={<History className="size-4" />}>
          Changes
        </TabLink>
        <TabLink href="/admin/audit?tab=signins" active={signins} icon={<LogIn className="size-4" />}>
          Sign-ins
        </TabLink>
      </div>
      {signins ? <SignInsTab sp={sp} /> : <ChangesTab sp={sp} />}
    </>
  );
}

type SignIn = {
  id: number;
  user_id: number | null;
  identifier: string;
  success: number;
  ip: string | null;
  user_agent: string | null;
  created_at: string;
  name: string | null;
  role: string | null;
  photo_v: number | null;
};

async function SignInsTab({ sp }: { sp: Search }) {
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (Number(sp.user)) {
    where.push("l.user_id = ?");
    params.push(Number(sp.user));
  }
  const result = sp.result === "success" || sp.result === "failed" ? sp.result : undefined;
  if (result) where.push(result === "success" ? "l.success = 1" : "l.success = 0");
  const { from, to } = dateRange(sp, "l.created_at", where, params);
  const w = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const [paged, users, counts] = await Promise.all([
    paginate<SignIn>(
      `SELECT l.id, l.user_id, l.identifier, l.success, l.ip, l.user_agent, l.created_at, u.name, u.role, ${USER_PHOTO_V("u")} AS photo_v
         FROM login_history l LEFT JOIN users u ON u.id = l.user_id ${w} ORDER BY l.id DESC`,
      params,
      sp.page,
      PAGE
    ),
    query<{ id: number; name: string; role: string }>("SELECT DISTINCT u.id, u.name, u.role FROM login_history l JOIN users u ON u.id = l.user_id ORDER BY u.name"),
    // Today at a glance (whole history, not the filters)
    query<{ success: number; n: number }>("SELECT success, COUNT(*) AS n FROM login_history WHERE created_at >= ? GROUP BY success", [`${localDate()} 00:00:00`]),
  ]);
  const okToday = Number(counts.find((c) => Number(c.success) === 1)?.n ?? 0);
  const failedToday = Number(counts.find((c) => Number(c.success) === 0)?.n ?? 0);
  const filtered = !!(Number(sp.user) || result || from || to);
  const today = localDate();
  const yesterday = addDays(today, -1);

  return (
    <Card className="overflow-hidden">
      <form className="flex flex-wrap items-end gap-3 border-b border-line p-4" action="/admin/audit">
        <input type="hidden" name="tab" value="signins" />
        <label className="w-full text-[13px] font-semibold text-body sm:w-auto">
          Who
          <select name="user" defaultValue={sp.user ?? ""} className={selectClass}>
            <option value="">Anyone</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
                {u.role ? ` (${ROLE_LABEL[u.role]?.label ?? words(u.role)})` : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="w-full text-[13px] font-semibold text-body sm:w-auto">
          Result
          <select name="result" defaultValue={result ?? ""} className={selectClass}>
            <option value="">Success or failed</option>
            <option value="success">Success</option>
            <option value="failed">Failed</option>
          </select>
        </label>
        <DateInputs from={from} to={to} />
        <button className={buttonClass("dark")}>
          <Filter className="size-4" /> Filter
        </button>
        {filtered && (
          <Link href="/admin/audit?tab=signins" className={buttonClass("ghost")}>
            Clear
          </Link>
        )}
        <span className="ml-auto self-center text-right text-sm text-muted">
          <span className="num font-semibold text-body">{paged.total.toLocaleString("en-IN")}</span> {filtered ? "matching sign-ins" : "sign-ins"}
          <span className="block text-xs">
            Today: <span className="num font-semibold text-emerald-700">{okToday}</span> ok · <span className="num font-semibold text-rose-700">{failedToday}</span> failed
          </span>
        </span>
      </form>

      {paged.rows.length === 0 ? (
        <EmptyState icon={<LogIn className="size-6" />} title="No sign-ins found" description={filtered ? "Nothing matches these filters." : undefined} />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>When</Th>
              <Th>Who</Th>
              <Th>Result</Th>
              <Th>Device</Th>
              <Th>IP address</Th>
            </tr>
          </thead>
          <tbody>
            {paged.rows.map((r) => {
              const at = String(r.created_at);
              const day = at.slice(0, 10);
              const dev = parseUserAgent(r.user_agent);
              const ok = Number(r.success) === 1;
              return (
                <tr key={r.id} className="transition hover:bg-canvas/50">
                  <Td className="whitespace-nowrap">
                    <time dateTime={at.replace(" ", "T")} className="block">
                      <span className="block font-medium text-body">
                        {day === today ? "Today" : day === yesterday ? "Yesterday" : formatDate(day, { day: "numeric", month: "short", ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }) })}
                      </span>
                      <span className="num block text-xs text-muted">{formatTime(at.slice(11, 16))}</span>
                    </time>
                  </Td>
                  <Td>
                    {r.user_id && r.name ? (
                      <Link href={`/admin/audit?tab=signins&user=${r.user_id}`} className="group flex min-w-0 items-center gap-3">
                        <UserPhoto id={r.user_id} name={r.name} v={r.photo_v} size="sm" />
                        <span className="min-w-0">
                          <span className="block truncate font-semibold text-body group-hover:text-brand-700">{r.name}</span>
                          <span className="block truncate text-xs text-muted">
                            {r.role ? (ROLE_LABEL[r.role]?.label ?? words(r.role)) : ""}
                            {r.identifier ? `${r.role ? " · " : ""}${r.identifier}` : ""}
                          </span>
                        </span>
                      </Link>
                    ) : (
                      <span className="flex min-w-0 items-center gap-3">
                        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-stone-100 text-stone-500" aria-hidden>
                          <LogIn className="size-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-body [overflow-wrap:anywhere]">{r.identifier || "(blank)"}</span>
                          <span className="block text-xs text-muted">No matching account</span>
                        </span>
                      </span>
                    )}
                  </Td>
                  <Td>
                    <Badge tone={ok ? "green" : "rose"}>{ok ? "Success" : "Failed"}</Badge>
                  </Td>
                  <Td>
                    <span className="flex items-center gap-2 text-body" title={r.user_agent ?? undefined}>
                      {dev.mobile ? <Smartphone className="size-4 shrink-0 text-muted" /> : <Monitor className="size-4 shrink-0 text-muted" />}
                      <span className="whitespace-nowrap">{dev.label}</span>
                    </span>
                  </Td>
                  <Td className="num whitespace-nowrap text-xs text-muted">{r.ip || "—"}</Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
      <Pagination
        {...paged}
        path="/admin/audit"
        params={{ tab: "signins", user: sp.user, result, from, to }}
        noun={["sign-in", "sign-ins"]}
      />
    </Card>
  );
}

async function ChangesTab({ sp }: { sp: Search }) {
  const where: string[] = [];
  const params: (string | number)[] = [];
  // Any record type filters, including one ENTITY doesn't list yet (it is then shown with a plain label)
  if (sp.entity && /^[a-z_]{1,40}$/.test(sp.entity)) {
    where.push("a.entity = ?");
    params.push(sp.entity);
  }
  if (Number(sp.user)) {
    where.push("a.user_id = ?");
    params.push(Number(sp.user));
  }
  const { from, to } = dateRange(sp, "a.created_at", where, params);
  const w = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const [paged, users, entities, perDay, top] = await Promise.all([
    paginate<Entry>(
      `SELECT a.id, a.action, a.entity, a.entity_id, a.details, a.created_at, a.user_id, u.name AS user, u.role, ${USER_PHOTO_V("u")} AS photo_v
         FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id ${w} ORDER BY a.id DESC`,
      params,
      sp.page,
      PAGE
    ),
    query<{ id: number; name: string }>("SELECT DISTINCT u.id, u.name FROM audit_logs a JOIN users u ON u.id = a.user_id WHERE u.role <> 'student' ORDER BY u.name"),
    query<{ entity: string }>("SELECT DISTINCT entity FROM audit_logs ORDER BY entity"),
    // Last seven days, for the summary (whole log, not the filters)
    query<{ d: string; n: number }>("SELECT DATE(created_at) AS d, COUNT(*) AS n FROM audit_logs WHERE created_at >= CURDATE() - INTERVAL 6 DAY GROUP BY DATE(created_at)"),
    query<{ id: number; name: string; role: string; photo_v: number | null; n: number }>(
      `SELECT u.id, u.name, u.role, ${USER_PHOTO_V("u")} AS photo_v, t.n
         FROM (SELECT user_id, COUNT(*) AS n FROM audit_logs
                WHERE created_at >= CURDATE() - INTERVAL 6 DAY AND user_id IN (SELECT id FROM users WHERE role <> 'student')
                GROUP BY user_id ORDER BY n DESC LIMIT 3) t
         JOIN users u ON u.id = t.user_id
        ORDER BY t.n DESC, u.name`
    ),
  ]);
  const rows = paged.rows;
  const filtered = !!(sp.entity || Number(sp.user) || from || to);

  const today = localDate();
  const yesterday = addDays(today, -1);
  const byDay = new Map(perDay.map((p) => [String(p.d).slice(0, 10), Number(p.n)]));
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(today, i - 6);
    return { d, n: byDay.get(d) ?? 0 };
  });
  const weekTotal = week.reduce((a, x) => a + x.n, 0);
  const todayCount = byDay.get(today) ?? 0;
  const peak = Math.max(1, ...week.map((x) => x.n));

  // Entries on this page, grouped by day (newest first, as listed)
  const groups: { day: string; items: Entry[] }[] = [];
  for (const r of rows) {
    const day = String(r.created_at).slice(0, 10);
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.items.push(r);
    else groups.push({ day, items: [r] });
  }
  const dayLabel = (d: string) =>
    d === today ? "Today" : d === yesterday ? "Yesterday" : formatDate(d, { weekday: "long", day: "numeric", month: "long", ...(d.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }) });

  // The current type stays selectable even when no entry of it is left
  const entityOptions = sp.entity && !entities.some((e) => e.entity === sp.entity) ? [...entities, { entity: sp.entity }] : entities;

  return (
    <>
      {/* Summary */}
      <div className="mb-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <Card className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-muted">Today</p>
              <p className="mt-0.5 font-display text-2xl font-semibold text-ink-900">
                <span className="num">{todayCount}</span> {todayCount === 1 ? "change" : "changes"}
                <span className="text-base font-medium text-muted"> · {weekTotal.toLocaleString("en-IN")} in the last 7 days</span>
              </p>
            </div>
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-400 to-brand-600 text-white shadow-lg shadow-brand-500/30">
              <Activity className="size-5" />
            </span>
          </div>
          <div className="mt-4 grid grid-cols-7 gap-1.5 sm:gap-2.5" aria-label="Changes per day, last 7 days">
            {week.map((x) => (
              <div key={x.d} className="flex min-w-0 flex-col items-center gap-1" title={`${formatDate(x.d, { weekday: "short", day: "numeric", month: "short" })}: ${x.n}`}>
                <span className="num text-[11px] font-semibold text-muted">{x.n}</span>
                <div className="flex h-14 w-full items-end overflow-hidden rounded-lg bg-canvas">
                  <div className={cn("w-full rounded-lg", x.d === today ? "bg-gradient-to-t from-brand-600 to-brand-400" : "bg-brand-200")} style={{ height: `${x.n ? Math.max(8, (x.n / peak) * 100) : 0}%` }} />
                </div>
                <span className={cn("text-[11px]", x.d === today ? "font-bold text-brand-700" : "text-muted")}>{x.d === today ? "Today" : formatDate(x.d, { weekday: "short" })}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card className="flex flex-col overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-line/80 bg-gradient-to-r from-saffron-50/70 via-white to-white px-5 py-3.5">
            <p className="flex items-center gap-2 font-semibold text-ink-900">
              <Trophy className="size-4 text-saffron-600" /> Most active
            </p>
            <span className="text-[11px] text-muted">last 7 days</span>
          </div>
          {top.length === 0 ? (
            <div className="flex flex-1 items-center justify-center px-6 py-8 text-center text-sm text-muted">No changes by anyone this week.</div>
          ) : (
            <ul className="flex-1 divide-y divide-line/70">
              {top.map((u) => (
                <li key={u.id}>
                  <Link href={`/admin/audit?user=${u.id}`} className="group flex items-center gap-3 px-5 py-2.5 transition hover:bg-canvas/60">
                    <UserPhoto id={u.id} name={u.name} v={u.photo_v} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-body group-hover:text-brand-700">{u.name}</span>
                      <span className="block truncate text-xs text-muted">{ROLE_LABEL[u.role]?.label ?? words(u.role)}</span>
                    </span>
                    <span className="num shrink-0 rounded-full bg-canvas px-2.5 py-1 text-xs font-bold text-body ring-1 ring-line">{Number(u.n)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="overflow-hidden">
        {/* Filters */}
        <form className="flex flex-wrap items-end gap-3 border-b border-line p-4" action="/admin/audit">
          <label className="w-full text-[13px] font-semibold text-body sm:w-auto">
            What
            <select name="entity" defaultValue={sp.entity ?? ""} className={selectClass}>
              <option value="">Everything</option>
              {entityOptions.map((e) => (
                <option key={e.entity} value={e.entity}>
                  {ENTITY[e.entity]?.label ?? words(e.entity)}
                </option>
              ))}
            </select>
          </label>
          <label className="w-full text-[13px] font-semibold text-body sm:w-auto">
            Who
            <select name="user" defaultValue={sp.user ?? ""} className={selectClass}>
              <option value="">Anyone</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
          <DateInputs from={from} to={to} />
          <button className={buttonClass("dark")}>
            <Filter className="size-4" /> Filter
          </button>
          {filtered && (
            <Link href="/admin/audit" className={buttonClass("ghost")}>
              Clear
            </Link>
          )}
          <span className="ml-auto self-center text-sm text-muted">
            <span className="num font-semibold text-body">{paged.total.toLocaleString("en-IN")}</span> {filtered ? "matching entries" : "entries"}
          </span>
        </form>

        {rows.length === 0 ? (
          <EmptyState icon={<History className="size-6" />} title="No activity found" description={filtered ? "Nothing matches these filters." : undefined} />
        ) : (
          <div>
            {groups.map((g) => (
              <section key={g.day} className="border-t border-line first:border-t-0">
                <h2 className="flex items-center justify-between gap-3 border-b border-line bg-canvas/70 px-4 py-2 sm:px-5">
                  <span className="text-[13px] font-bold text-ink-900">{dayLabel(g.day)}</span>
                  <span className="text-[11px] font-semibold text-muted">
                    {g.day === today || g.day === yesterday ? `${formatDate(g.day, { day: "numeric", month: "short" })} · ` : ""}
                    {g.items.length} {g.items.length === 1 ? "entry" : "entries"}
                  </span>
                </h2>
                <ol>
                  {g.items.map((r, i) => {
                    const ent = ENTITY[r.entity];
                    const tone = ACTION_TONE[r.action] ?? "slate";
                    const { pairs, text } = detailPairs(r.details);
                    const first = i === 0;
                    const last = i === g.items.length - 1;
                    const name = r.user ?? "System";
                    return (
                      <li key={r.id} className="relative flex gap-3 px-4 py-3 transition hover:bg-canvas/50 sm:gap-4 sm:px-5">
                        {/* Timeline line through the avatars */}
                        {!(first && last) && (
                          <span aria-hidden className={cn("absolute left-[33px] w-px bg-line sm:left-[37px]", first ? "bottom-0 top-7" : last ? "top-0 h-7" : "bottom-0 top-0")} />
                        )}
                        <span className="relative z-[1] shrink-0">
                          {r.user_id && r.user ? (
                            <UserPhoto id={r.user_id} name={r.user} v={r.photo_v} size="sm" className="ring-4 ring-white" />
                          ) : (
                            <span className="grid size-9 place-items-center rounded-full bg-stone-100 text-stone-500 ring-4 ring-white" title="System">
                              <Cpu className="size-4" />
                            </span>
                          )}
                          <span className={cn("absolute -bottom-0.5 -right-0.5 size-3 rounded-full ring-2 ring-white", DOT[tone])} aria-hidden />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="font-semibold text-body">{name}</span>
                            {r.role && <span className="hidden text-xs text-muted sm:inline">{ROLE_LABEL[r.role]?.label ?? words(r.role)}</span>}
                            <time dateTime={String(r.created_at).replace(" ", "T")} className="num ml-auto shrink-0 text-xs font-medium text-muted">
                              {formatTime(String(r.created_at).slice(11, 16))}
                            </time>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                            <Badge tone={tone}>{words(r.action)}</Badge>
                            {ent?.link && r.entity_id ? (
                              <Link href={ent.link(r.entity_id)} className="break-all font-medium text-brand-700 hover:underline">
                                {ent.label} #{r.entity_id}
                              </Link>
                            ) : (
                              <span className="break-all text-body">
                                {ent?.label ?? words(r.entity)}
                                {r.entity_id && !r.entity_id.includes(":") ? ` #${r.entity_id}` : r.entity_id ? ` ${r.entity_id}` : ""}
                              </span>
                            )}
                          </div>
                          {pairs.length > 0 && (
                            <dl className="mt-2 flex flex-wrap gap-1.5">
                              {pairs.map(([k, v], j) => (
                                <div key={j} className="min-w-0 max-w-full rounded-lg bg-canvas px-2 py-1 text-xs ring-1 ring-line/70">
                                  <dt className="inline font-semibold text-muted">{k}: </dt>
                                  <dd className="inline break-words text-body [overflow-wrap:anywhere]">{v}</dd>
                                </div>
                              ))}
                            </dl>
                          )}
                          {text && <p className="mt-2 text-xs text-muted [overflow-wrap:anywhere]">{text}</p>}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))}
          </div>
        )}
        <Pagination {...paged} path="/admin/audit" params={{ entity: sp.entity, user: sp.user, from, to }} noun={["change", "changes"]} />
      </Card>
    </>
  );
}
