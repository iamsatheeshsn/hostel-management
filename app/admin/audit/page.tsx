import type { Metadata } from "next";
import Link from "next/link";
import { History } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { query } from "@/lib/db";
import { cn, formatDate } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Avatar, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/misc";
import { Badge, type Tone } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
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
  user: { label: "Staff account" },
  leave: { label: "Leave" },
  purchase: { label: "Purchase", link: (id) => `/canteen/inventory/purchases/${id}` },
  inventory_item: { label: "Item", link: (id) => `/canteen/inventory/items/${id}` },
  supplier: { label: "Supplier" },
  stock: { label: "Stock" },
  food_production: { label: "Food waste" },
  weekly_menu: { label: "Weekly menu", link: () => "/canteen/menu" },
  settings: { label: "Settings", link: () => "/admin/settings" },
  report: { label: "Report", link: (id) => `/admin/reports/${id}` },
  backup: { label: "Backup" },
};

const ACTION_TONE: Record<string, Tone> = {
  create: "green",
  import: "green",
  allocate: "green",
  approve: "green",
  verify: "green",
  update: "sky",
  transfer: "sky",
  headcount: "sky",
  delete: "rose",
  vacate: "rose",
  reject: "rose",
  release: "amber",
  late_headcount: "amber",
  reset_password: "amber",
  reset_device: "amber",
  export: "violet",
};

const words = (s: string) => s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

function detailText(raw: string | null) {
  if (!raw) return "";
  try {
    const d = JSON.parse(raw) as Record<string, unknown>;
    return Object.entries(d)
      .filter(([, v]) => v !== null && v !== undefined && typeof v !== "object")
      .map(([k, v]) => `${words(k)}: ${v}`)
      .join(" · ")
      .slice(0, 160);
  } catch {
    return raw.slice(0, 160);
  }
}

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ entity?: string; user?: string; page?: string }> }) {
  await requireRole("admin");
  const sp = await searchParams;
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (sp.entity && ENTITY[sp.entity]) {
    where.push("a.entity = ?");
    params.push(sp.entity);
  }
  if (Number(sp.user)) {
    where.push("a.user_id = ?");
    params.push(Number(sp.user));
  }
  const w = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const [paged, users, entities] = await Promise.all([
    paginate<{ id: number; action: string; entity: string; entity_id: string | null; details: string | null; created_at: string; user: string | null; role: string | null }>(
      `SELECT a.id, a.action, a.entity, a.entity_id, a.details, a.created_at, u.name AS user, u.role
         FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id ${w} ORDER BY a.id DESC`,
      params,
      sp.page,
      PAGE
    ),
    query<{ id: number; name: string }>("SELECT DISTINCT u.id, u.name FROM audit_logs a JOIN users u ON u.id = a.user_id WHERE u.role <> 'student' ORDER BY u.name"),
    query<{ entity: string }>("SELECT DISTINCT entity FROM audit_logs ORDER BY entity"),
  ]);
  const rows = paged.rows;

  return (
    <>
      <PageHeader title="Activity log" description="Every change made in the system: who did it and when. Records can't be edited or deleted from here." />
      <Card className="overflow-hidden">
        <form className="flex flex-wrap items-end gap-3 border-b border-line p-4" action="/admin/audit">
          <label className="text-[13px] font-semibold text-body">
            What
            <select name="entity" defaultValue={sp.entity ?? ""} className="mt-1 block h-10 rounded-xl border border-line-strong bg-white px-3 text-sm">
              <option value="">Everything</option>
              {entities.map((e) => (
                <option key={e.entity} value={e.entity}>
                  {ENTITY[e.entity]?.label ?? words(e.entity)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-[13px] font-semibold text-body">
            Who
            <select name="user" defaultValue={sp.user ?? ""} className="mt-1 block h-10 rounded-xl border border-line-strong bg-white px-3 text-sm">
              <option value="">Anyone</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
          <button className={buttonClass("dark")}>Filter</button>
          {(sp.entity || sp.user) && (
            <Link href="/admin/audit" className={buttonClass("ghost")}>
              Clear
            </Link>
          )}
          <span className="ml-auto text-sm text-muted">{paged.total.toLocaleString("en-IN")} entries</span>
        </form>
        {rows.length === 0 ? (
          <EmptyState icon={<History className="size-6" />} title="No activity found" />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>When</Th>
                <Th>Who</Th>
                <Th>Did</Th>
                <Th>On</Th>
                <Th>Details</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const ent = ENTITY[r.entity];
                return (
                  <tr key={r.id} className="hover:bg-canvas/60">
                    <Td className="whitespace-nowrap text-xs text-muted">{formatDate(r.created_at, { day: "numeric", month: "short", year: "2-digit", hour: "numeric", minute: "2-digit" })}</Td>
                    <Td>
                      <span className="flex items-center gap-2 whitespace-nowrap">
                        <Avatar name={r.user ?? "System"} size="sm" />
                        <span className="text-sm font-medium text-body">{r.user ?? "System"}</span>
                      </span>
                    </Td>
                    <Td>
                      <Badge tone={ACTION_TONE[r.action] ?? "slate"}>{words(r.action)}</Badge>
                    </Td>
                    <Td className="whitespace-nowrap text-sm">
                      {ent?.link && r.entity_id ? (
                        <Link href={ent.link(r.entity_id)} className="font-medium text-brand-700 hover:underline">
                          {ent.label} #{r.entity_id}
                        </Link>
                      ) : (
                        <span className="text-body">
                          {ent?.label ?? words(r.entity)}
                          {r.entity_id && !r.entity_id.includes(":") ? ` #${r.entity_id}` : r.entity_id ? ` ${r.entity_id}` : ""}
                        </span>
                      )}
                    </Td>
                    <Td className={cn("max-w-md text-xs text-muted")}>{detailText(r.details)}</Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
        <Pagination {...paged} path="/admin/audit" params={{ entity: sp.entity, user: sp.user }} noun={["change", "changes"]} />
      </Card>
    </>
  );
}
