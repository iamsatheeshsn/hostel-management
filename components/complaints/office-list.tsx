import Link from "next/link";
import { CheckCircle2, Clock, Inbox, MessageSquareWarning, Search, Siren, Wrench } from "lucide-react";
import type { Session } from "@/lib/session";
import { query, queryOne } from "@/lib/db";
import { paginate } from "@/lib/paging";
import { masterLabels, masterOptions } from "@/lib/masters";
import { COMPLAINT_SELECT, COMPLAINT_STATUS, WARDEN_SCOPE, type ComplaintRow } from "@/lib/complaints";
import { cn } from "@/lib/utils";
import { ago, categoryStyle } from "./meta";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState, PageHeader, StatCard, Table, Td, Th } from "@/components/ui/misc";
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

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="New" value={n("new")} sub="Not looked at yet" icon={<Inbox />} accent="sky" />
        <StatCard label="In progress" value={n("active")} sub={oldest?.created_at ? `Oldest open: ${ago(oldest.created_at)}` : "Nothing open"} icon={<Clock />} accent="amber" />
        <StatCard label="Urgent & open" value={n("urgent_open")} sub="Shown first in the list" icon={<Siren />} accent="rose" />
        <StatCard label="Waiting for student" value={n("done")} sub="Done, to be confirmed" icon={<CheckCircle2 />} accent="emerald" />
      </div>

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
            <select name="category" defaultValue={sp.category ?? ""} aria-label="Category" className="h-10 min-w-36 rounded-xl border border-line-strong bg-white px-3 text-sm">
              <option value="">All kinds</option>
              {categories.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
            <select name="block" defaultValue={sp.block ?? ""} aria-label="Block" className="h-10 min-w-36 rounded-xl border border-line-strong bg-white px-3 text-sm">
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
          <Table>
            <thead>
              <tr>
                <Th>Complaint</Th>
                <Th>Student</Th>
                <Th>Where</Th>
                <Th>Technician</Th>
                <Th>Status</Th>
                <Th>Raised</Th>
              </tr>
            </thead>
            <tbody>
              {paged.rows.map((c) => {
                const st = COMPLAINT_STATUS[c.status];
                const { icon: Icon, cls } = categoryStyle(c.category);
                return (
                  <tr key={c.id} className="transition hover:bg-canvas/60">
                    <Td>
                      <Link href={`${base}/${c.id}`} className="flex items-center gap-3">
                        <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", cls)}>
                          <Icon className="size-[18px]" />
                        </span>
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5">
                            <span className="max-w-[18rem] truncate font-semibold text-ink-900 hover:text-brand-700">{c.title}</span>
                            {c.priority === "urgent" && <Badge tone="rose">Urgent</Badge>}
                            {c.reopen_count > 0 && <Badge tone="amber">Reopened</Badge>}
                          </span>
                          <span className="block text-xs text-muted">
                            <span className="font-mono">{c.ticket_no}</span> · {cats[c.category] ?? c.category}
                            {c.photos > 0 ? ` · ${c.photos} photo${c.photos > 1 ? "s" : ""}` : ""}
                          </span>
                        </span>
                      </Link>
                    </Td>
                    <Td>
                      <span className="flex items-center gap-2.5">
                        <StudentPhoto id={c.student_id} name={c.student} v={c.photo_v} size="sm" />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-body">{c.student}</span>
                          <span className="block text-xs text-muted">{c.reg_no}</span>
                        </span>
                      </span>
                    </Td>
                    <Td className="text-sm">
                      {c.room_number ? (
                        <>
                          <span className="font-semibold text-body">Room {c.room_number}</span>
                          <span className="block text-xs text-muted">{c.block_name}</span>
                        </>
                      ) : (
                        <span className="text-muted">{c.location_note ?? "Common area"}</span>
                      )}
                    </Td>
                    <Td className="text-sm text-muted">{c.technician ?? "—"}</Td>
                    <Td>
                      <Badge tone={st.tone}>{st.label}</Badge>
                    </Td>
                    <Td className="whitespace-nowrap text-sm text-muted">{ago(c.created_at)} ago</Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
        <Pagination {...paged} path={base} params={{ ...keep, tab: tab.key }} noun={["complaint", "complaints"]} />
      </Card>
    </>
  );
}
