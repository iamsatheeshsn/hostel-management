import Link from "next/link";
import { CheckCircle2, Clock, ImageIcon, Inbox, MapPin, MessageSquareWarning, Search, Siren, Wrench } from "lucide-react";
import type { Session } from "@/lib/session";
import { query, queryOne } from "@/lib/db";
import { paginate } from "@/lib/paging";
import { masterLabels, masterOptions } from "@/lib/masters";
import { COMPLAINT_SELECT, COMPLAINT_STATUS, OPEN_STATUSES, WARDEN_SCOPE, type ComplaintRow } from "@/lib/complaints";
import { cn } from "@/lib/utils";
import { ago, categoryStyle } from "./meta";
import { StepBar } from "./steps";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { Pagination } from "@/components/ui/pagination";
import { StudentPhoto } from "@/components/student-photo";
import { LinkButton } from "@/components/ui/button";

const TABS = [
  { key: "new", label: "New", where: "c.status = 'submitted'" },
  { key: "active", label: "In progress", where: "c.status IN ('in_review','assigned','in_progress')" },
  { key: "done", label: "Waiting for student", where: "c.status = 'resolved'" },
  { key: "closed", label: "Closed", where: "c.status IN ('closed','rejected','cancelled')" },
  { key: "all", label: "All", where: "1=1" },
] as const;

type SP = { tab?: string; q?: string; category?: string; block?: string; urgent?: string; page?: string };

/** The complaints inbox for admins (all) and wardens (their blocks and common areas). */
export async function ComplaintList({ session, base, sp }: { session: Session; base: string; sp: SP }) {
  const tab = TABS.find((t) => t.key === sp.tab) ?? TABS[0];
  const q = (sp.q ?? "").trim();
  const scope: string[] = [];
  const scopeParams: (string | number)[] = [];
  if (session.role === "warden") {
    scope.push(WARDEN_SCOPE);
    scopeParams.push(session.uid);
  }
  const filters: string[] = [];
  const params: (string | number)[] = [];
  if (sp.category) filters.push("c.category = ?"), params.push(sp.category);
  if (Number(sp.block)) filters.push("r.block_id = ?"), params.push(Number(sp.block));
  if (sp.urgent === "1") filters.push("c.priority = 'urgent'");
  if (q) {
    filters.push("(c.ticket_no LIKE ? OR c.title LIKE ? OR s.full_name LIKE ? OR s.reg_no LIKE ? OR r.room_number LIKE ?)");
    const like = `%${q}%`;
    params.push(like, like, like, like, like);
  }
  const base_where = [...scope, ...filters];
  const whereSql = (extra: string) => `WHERE ${[extra, ...base_where].join(" AND ")}`;

  const counts = await queryOne<Record<string, number>>(
    `SELECT ${TABS.map((t) => `SUM(${t.where}) AS \`${t.key}\``).join(", ")}, SUM(c.status NOT IN ('closed','rejected','cancelled','resolved') AND c.priority = 'urgent') AS urgent_open
       FROM complaints c JOIN students s ON s.id = c.student_id LEFT JOIN rooms r ON r.id = c.room_id LEFT JOIN blocks b ON b.id = r.block_id
      ${whereSql("1=1")}`,
    [...scopeParams, ...params]
  );
  const [paged, cats, categories, blocks, oldest] = await Promise.all([
    paginate<ComplaintRow & { photo_v: number | null; photos: number }>(
      `${COMPLAINT_SELECT.replace(
        "SELECT c.id,",
        "SELECT IF(s.photo_path IS NULL, NULL, UNIX_TIMESTAMP(s.updated_at)) AS photo_v, (SELECT COUNT(*) FROM complaint_files f WHERE f.complaint_id = c.id AND f.kind = 'report') AS photos, c.id,"
      )} ${whereSql(tab.where)}
       ORDER BY ${tab.key === "closed" ? "c.updated_at DESC" : "c.priority = 'urgent' DESC, c.created_at"}, c.id DESC`,
      [...scopeParams, ...params],
      sp.page,
      20
    ),
    masterLabels("complaint_category"),
    masterOptions("complaint_category"),
    session.role === "admin"
      ? query<{ id: number; name: string }>("SELECT id, name FROM blocks ORDER BY name")
      : query<{ id: number; name: string }>("SELECT id, name FROM blocks WHERE warden_user_id = ? OR warden_user_id IS NULL ORDER BY name", [session.uid]),
    queryOne<{ created_at: string | null }>(
      `SELECT MIN(c.created_at) AS created_at FROM complaints c JOIN students s ON s.id = c.student_id LEFT JOIN rooms r ON r.id = c.room_id LEFT JOIN blocks b ON b.id = r.block_id
        ${whereSql("c.status IN ('submitted','in_review','assigned','in_progress')")}`,
      [...scopeParams, ...params]
    ),
  ]);
  const n = (k: string) => Number(counts?.[k] ?? 0);
  const keep: Record<string, string> = Object.fromEntries(Object.entries({ q, category: sp.category, block: sp.block, urgent: sp.urgent }).filter(([, v]) => v)) as Record<string, string>;
  const link = (o: Record<string, string | undefined>) => {
    const p = new URLSearchParams({ ...keep, tab: tab.key });
    Object.entries(o).forEach(([k, v]) => (v ? p.set(k, v) : p.delete(k)));
    return `${base}?${p}`;
  };
  const urgentOnly = sp.urgent === "1";

  // The summary strip: each number opens its tab (urgent toggles the "Urgent only" filter)
  const summary = [
    { key: "new", label: "New", value: n("new"), sub: "Not looked at yet", icon: Inbox, cls: "bg-sky-50 text-sky-700 ring-sky-100", href: link({ tab: "new", page: undefined }), on: tab.key === "new" },
    {
      key: "active",
      label: "In progress",
      value: n("active"),
      sub: oldest?.created_at ? `Oldest open: ${ago(oldest.created_at)}` : "Nothing open",
      icon: Clock,
      cls: "bg-amber-50 text-amber-700 ring-amber-100",
      href: link({ tab: "active", page: undefined }),
      on: tab.key === "active",
    },
    {
      key: "urgent",
      label: "Urgent & open",
      value: n("urgent_open"),
      sub: urgentOnly ? "Showing urgent only" : "Shown first in the list",
      icon: Siren,
      cls: "bg-rose-50 text-rose-600 ring-rose-100",
      href: link({ urgent: urgentOnly ? undefined : "1", page: undefined }),
      on: urgentOnly,
    },
    { key: "done", label: "Waiting for student", value: n("done"), sub: "Done, to be confirmed", icon: CheckCircle2, cls: "bg-emerald-50 text-emerald-700 ring-emerald-100", href: link({ tab: "done", page: undefined }), on: tab.key === "done" },
  ];

  return (
    <>
      <PageHeader
        title="Complaints"
        description={session.role === "warden" ? "Problems reported by students in your blocks. Forward each one to a technician and follow it to the end." : "Problems reported by students. Forward each one to a technician and follow it to the end."}
        actions={
          session.role === "admin" ? (
            <LinkButton href="/admin/complaints/technicians" variant="secondary">
              <Wrench className="size-4" /> Technicians
            </LinkButton>
          ) : undefined
        }
      />

      {/* Summary strip */}
      <Card className="mb-6 overflow-hidden">
        <div className="grid grid-cols-2 gap-px bg-line/80 md:grid-cols-4">
          {summary.map((s) => (
            <Link
              key={s.key}
              href={s.href}
              aria-current={s.on ? "true" : undefined}
              className={cn("group relative flex min-w-0 items-center gap-3 px-4 py-3.5 transition", s.on ? "bg-brand-50/50" : "bg-white hover:bg-canvas/60")}
            >
              <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl ring-1", s.cls)}>
                <s.icon className="size-[18px]" />
              </span>
              <span className="min-w-0">
                <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className={cn("num text-2xl font-semibold leading-none", s.key === "urgent" && s.value > 0 ? "text-rose-600" : "text-ink-900")}>{s.value}</span>
                  <span className="text-[12.5px] font-semibold leading-tight text-body">{s.label}</span>
                </span>
                <span className="mt-1 block truncate text-[11.5px] text-muted">{s.sub}</span>
              </span>
              {s.on && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-brand-500" aria-hidden />}
            </Link>
          ))}
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 2xl:flex-row 2xl:items-center 2xl:justify-between [&>form]:2xl:max-w-[60%]">
          <div className="no-scrollbar flex gap-1 overflow-x-auto rounded-xl bg-canvas p-1">
            {TABS.map((t) => (
              <Link
                key={t.key}
                href={link({ tab: t.key, page: undefined })}
                className={cn("flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition", tab.key === t.key ? "bg-white text-body shadow-card" : "text-muted hover:text-body")}
              >
                {t.label}
                {t.key !== "all" && t.key !== "closed" && n(t.key) > 0 && (
                  <span className={cn("rounded-full px-1.5 text-[11px]", t.key === "new" ? "bg-sky-100 text-sky-700" : "bg-canvas text-muted ring-1 ring-line")}>{n(t.key)}</span>
                )}
              </Link>
            ))}
          </div>
          <form action={base} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="tab" value={tab.key} />
            <label className="relative min-w-[12rem] flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
              <input
                name="q"
                defaultValue={q}
                aria-label="Search complaints"
                placeholder="Ticket, student, room…"
                className="h-10 w-full rounded-xl border border-line-strong bg-white pl-10 pr-3 text-sm placeholder:text-ink-300 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100"
              />
            </label>
            <select name="category" defaultValue={sp.category ?? ""} aria-label="Category" className="h-10 min-w-36 flex-1 rounded-xl border border-line-strong bg-white px-3 text-sm sm:flex-none">
              <option value="">All kinds</option>
              {categories.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
            <select name="block" defaultValue={sp.block ?? ""} aria-label="Block" className="h-10 min-w-36 flex-1 rounded-xl border border-line-strong bg-white px-3 text-sm sm:flex-none">
              <option value="">All blocks</option>
              {blocks.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <label className="flex h-10 items-center gap-2 rounded-xl border border-line-strong bg-white px-3 text-sm">
              <input type="checkbox" name="urgent" value="1" defaultChecked={sp.urgent === "1"} className="accent-rose-600" /> Urgent only
            </label>
            <button className="h-10 rounded-xl bg-ink-900 px-4 text-sm font-semibold text-white">Filter</button>
          </form>
        </div>

        {paged.rows.length === 0 ? (
          <EmptyState
            icon={<MessageSquareWarning className="size-6" />}
            title={q || sp.category || sp.block || sp.urgent ? "No complaints match" : tab.key === "new" ? "No new complaints" : "Nothing here"}
            description={tab.key === "new" ? "Students raise complaints from the student app. New ones show up here and you get an alert." : undefined}
          />
        ) : (
          <ul className="divide-y divide-line">
            {paged.rows.map((c) => (
              <ComplaintItem key={c.id} c={c} href={`${base}/${c.id}`} cat={cats[c.category] ?? c.category} />
            ))}
          </ul>
        )}
        <Pagination {...paged} path={base} params={{ ...keep, tab: tab.key }} noun={["complaint", "complaints"]} />
      </Card>
    </>
  );
}

/** One complaint in the inbox: what and where, who raised it, who is fixing it, and how far along it is. */
function ComplaintItem({ c, href, cat }: { c: ComplaintRow & { photo_v: number | null; photos: number }; href: string; cat: string }) {
  const st = COMPLAINT_STATUS[c.status];
  const { icon: Icon, cls } = categoryStyle(c.category);
  const open = OPEN_STATUSES.includes(c.status);
  const urgentOpen = open && c.priority === "urgent";
  const finished = c.status === "closed" || c.status === "rejected" || c.status === "cancelled";
  const raised = ago(c.created_at);
  const updated = ago(c.updated_at);
  return (
    <li className="relative">
      {urgentOpen && <span className="absolute inset-y-0 left-0 w-1 bg-rose-500" aria-hidden />}
      <Link
        href={href}
        className={cn(
          "group grid items-center gap-x-6 gap-y-3 px-4 py-4 transition hover:bg-canvas/50 sm:grid-cols-[minmax(0,1fr)_12rem] sm:px-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_12rem]",
          finished && "bg-stone-50/40"
        )}
      >
        {/* What */}
        <div className="flex min-w-0 items-start gap-3 sm:col-start-1 sm:row-start-1">
          <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", finished ? "bg-stone-100 text-stone-500" : cls)}>
            <Icon className="size-[18px]" />
          </span>
          <div className="min-w-0 flex-1">
            <p className={cn("break-words font-semibold leading-snug group-hover:text-brand-700", finished ? "text-body" : "text-ink-900")}>{c.title}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
              <span className="font-mono font-semibold text-body/80">{c.ticket_no}</span>
              <span aria-hidden>·</span>
              <span>{cat}</span>
              {c.photos > 0 && (
                <span className="inline-flex items-center gap-0.5">
                  <span aria-hidden>·</span>
                  <ImageIcon className="size-3" /> {c.photos}
                  <span className="sr-only"> photo{c.photos > 1 ? "s" : ""}</span>
                </span>
              )}
            </p>
            {(c.priority === "urgent" || c.reopen_count > 0) && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {c.priority === "urgent" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-600 ring-1 ring-rose-100">
                    <Siren className="size-3" /> Urgent
                  </span>
                )}
                {c.reopen_count > 0 && (
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700 ring-1 ring-amber-100">Reopened{c.reopen_count > 1 ? ` ${c.reopen_count}×` : ""}</span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Who and where */}
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 pl-[3.25rem] sm:col-start-1 sm:row-start-2 lg:col-start-2 lg:row-start-1 lg:pl-0">
          <span className="flex min-w-0 max-w-full items-center gap-2.5">
            <StudentPhoto id={c.student_id} name={c.student} v={c.photo_v} size="sm" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-body">{c.student}</span>
              <span className="block truncate text-xs text-muted">{c.reg_no}</span>
            </span>
          </span>
          <span className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
            <span className="flex min-w-0 items-center gap-1.5 text-body">
              <MapPin className="size-3.5 shrink-0 text-muted" />
              <span className="truncate">
                {c.room_number ? (
                  <>
                    <span className="font-semibold">Room {c.room_number}</span>
                    {c.block_name ? ` · ${c.block_name}` : ""}
                  </>
                ) : (
                  (c.location_note ?? "Common area")
                )}
              </span>
            </span>
            <span className={cn("flex min-w-0 items-center gap-1.5", c.technician ? "text-body" : "text-muted")}>
              <Wrench className={cn("size-3.5 shrink-0", c.technician ? "text-amber-600" : "text-ink-300")} />
              <span className="truncate">{c.technician ?? "No technician yet"}</span>
            </span>
          </span>
        </div>

        {/* Status and progress */}
        <div className="min-w-0 pl-[3.25rem] sm:col-start-2 sm:row-span-2 sm:row-start-1 sm:pl-0 lg:col-start-3 lg:row-span-1">
          <Badge tone={st.tone} dot className="max-w-full">
            <span className="min-w-0 truncate">{st.label}</span>
          </Badge>
          <StepBar status={c.status} className="mt-2.5" />
          <p className="mt-1.5 flex items-center gap-1 text-[11.5px] text-muted">
            <Clock className="size-3 shrink-0" />
            <span className="truncate">
              {raised === "just now" ? "Raised just now" : `Raised ${raised} ago`}
              {updated !== raised && <> · updated {updated === "just now" ? "just now" : `${updated} ago`}</>}
            </span>
          </p>
        </div>
      </Link>
    </li>
  );
}
