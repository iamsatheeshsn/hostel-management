import type { Metadata } from "next";
import { HardHat, Mail, Phone, Trash2 } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { query } from "@/lib/db";
import { masterLabels, masterOptions } from "@/lib/masters";
import { paginateArray } from "@/lib/paging";
import { cn } from "@/lib/utils";
import { categoryStyle } from "@/components/complaints/meta";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/misc";
import { ConfirmButton } from "@/components/ui/confirm";
import { Pagination } from "@/components/ui/pagination";
import { deleteTechnicianAction } from "@/app/complaint-actions";
import { TechnicianButton, type TechRow } from "./technician-forms";
import { perms } from "@/lib/rbac";

export const metadata: Metadata = { title: "Technicians" };

export default async function TechniciansPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requirePage("complaints");
  const may = await perms("complaints");
  const [rows, trades, labels] = await Promise.all([
    query<TechRow & { open: number; total: number }>(
      `SELECT t.id, t.name, t.trade, t.email, t.phone, t.is_active,
              (SELECT COUNT(*) FROM complaints c WHERE c.technician_id = t.id AND c.status IN ('assigned','in_progress')) AS open,
              (SELECT COUNT(*) FROM complaints c WHERE c.technician_id = t.id) AS total
         FROM technicians t ORDER BY t.is_active DESC, t.name`
    ),
    masterOptions("complaint_category"),
    masterLabels("complaint_category"),
  ]);
  const tradeOptions = trades.map((t) => ({ value: t.value, label: t.label }));
  const paged = paginateArray(rows, (await searchParams).page, 25);

  return (
    <>
      <PageHeader
        title="Technicians"
        description="Electricians, plumbers and others that wardens forward complaints to. Trades come from the complaint categories in Masters."
        crumbs={[{ label: "Complaints", href: "/admin/complaints" }, { label: "Technicians" }]}
        actions={may.add && <TechnicianButton trades={tradeOptions} />}
      />
      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState icon={<HardHat className="size-6" />} title="No technicians yet" description="Add the people who fix things, with their email. Wardens pick one when forwarding a complaint." action={<TechnicianButton trades={tradeOptions} />} />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Name</Th>
                <Th>Trade</Th>
                <Th>Contact</Th>
                <Th>Open jobs</Th>
                <Th>All jobs</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {paged.rows.map((t) => {
                const { icon: Icon, cls } = categoryStyle(t.trade);
                return (
                  <tr key={t.id} className={t.is_active ? "" : "opacity-60"}>
                    <Td className="font-semibold text-ink-900">
                      {t.name} {!t.is_active && <Badge>Switched off</Badge>}
                    </Td>
                    <Td>
                      <span className="inline-flex items-center gap-2 text-sm">
                        <span className={cn("grid size-7 place-items-center rounded-lg", cls)}>
                          <Icon className="size-3.5" />
                        </span>
                        {labels[t.trade] ?? t.trade}
                      </span>
                    </Td>
                    <Td className="text-sm">
                      <a href={`mailto:${t.email}`} className="flex items-center gap-1.5 text-body hover:text-brand-700">
                        <Mail className="size-3.5 text-muted" /> {t.email}
                      </a>
                      {t.phone && (
                        <a href={`tel:${t.phone}`} className="mt-0.5 flex items-center gap-1.5 text-muted hover:text-brand-700">
                          <Phone className="size-3.5" /> {t.phone}
                        </a>
                      )}
                    </Td>
                    <Td className="num font-semibold">{t.open > 0 ? <Badge tone="amber">{t.open}</Badge> : "0"}</Td>
                    <Td className="num text-muted">{t.total}</Td>
                    <Td className="text-right">
                      <span className="inline-flex items-center gap-1">
                        {may.edit && <TechnicianButton tech={t} trades={tradeOptions} />}
                        {may.delete && <ConfirmButton
                          action={deleteTechnicianAction}
                          fields={{ id: t.id }}
                          title={`Remove ${t.name}?`}
                          message={t.total > 0 ? "They have complaints in the history, so they'll be switched off instead of deleted." : "They'll be removed from the list."}
                          confirmLabel={t.total > 0 ? "Switch off" : "Remove"}
                          label={`Remove ${t.name}`}
                          className="grid size-8 place-items-center rounded-lg text-muted transition hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="size-4" />
                        </ConfirmButton>}
                      </span>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
        <Pagination {...paged} path="/admin/complaints/technicians" noun={["technician", "technicians"]} />
      </Card>
    </>
  );
}
