import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, Briefcase, ClipboardList, HardHat, Mail, Phone, Trash2, Users } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { query } from "@/lib/db";
import { masterLabels, masterOptions } from "@/lib/masters";
import { paginateArray } from "@/lib/paging";
import { cn } from "@/lib/utils";
import { categoryStyle } from "@/components/complaints/meta";
import { Card } from "@/components/ui/card";
import { Avatar, EmptyState, PageHeader } from "@/components/ui/misc";
import { ConfirmButton } from "@/components/ui/confirm";
import { Pagination } from "@/components/ui/pagination";
import { deleteTechnicianAction } from "@/app/complaint-actions";
import { TechnicianButton, type TechRow } from "./technician-forms";
import { perms } from "@/lib/rbac";

export const metadata: Metadata = { title: "Technicians" };

export default async function TechniciansPage({ searchParams }: { searchParams: Promise<{ page?: string; trade?: string }> }) {
  await requirePage("complaints");
  const may = await perms("complaints");
  const sp = await searchParams;
  const [raw, trades, labels] = await Promise.all([
    query<TechRow & { open: number; total: number }>(
      `SELECT t.id, t.name, t.trade, t.email, t.phone, t.is_active,
              (SELECT COUNT(*) FROM complaints c WHERE c.technician_id = t.id AND c.status IN ('assigned','in_progress')) AS open,
              (SELECT COUNT(*) FROM complaints c WHERE c.technician_id = t.id) AS total
         FROM technicians t ORDER BY t.is_active DESC, t.name`
    ),
    masterOptions("complaint_category"),
    masterLabels("complaint_category"),
  ]);
  const rows = raw.map((r) => ({ ...r, open: Number(r.open), total: Number(r.total) }));
  const tradeOptions = trades.map((t) => ({ value: t.value, label: t.label }));
  const tradeLabel = (code: string) => labels[code] ?? code;

  // Summary
  const activeRows = rows.filter((t) => t.is_active);
  const offCount = rows.length - activeRows.length;
  const openJobs = rows.reduce((s, t) => s + t.open, 0);
  const allJobs = rows.reduce((s, t) => s + t.total, 0);
  const byTrade = new Map<string, { people: number; active: number; open: number }>();
  for (const t of rows) {
    const b = byTrade.get(t.trade) ?? { people: 0, active: 0, open: 0 };
    b.people++;
    if (t.is_active) b.active++;
    b.open += t.open;
    byTrade.set(t.trade, b);
  }
  const busiest = [...byTrade.entries()].filter(([, b]) => b.open > 0).sort((a, b) => b[1].open - a[1].open)[0];
  const uncovered = trades.filter((t) => !byTrade.get(t.value)?.active);
  // Trades to filter by: every active complaint category, plus any older trade a technician still has
  const chipTrades = [...trades.map((t) => t.value), ...[...byTrade.keys()].filter((k) => !trades.some((t) => t.value === k))].filter((k) => byTrade.has(k));
  const trade = sp.trade && byTrade.has(sp.trade) ? sp.trade : null;
  const shown = trade ? rows.filter((t) => t.trade === trade) : rows;
  const paged = paginateArray(shown, sp.page, 24);
  const chip = (on: boolean) =>
    cn("inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition", on ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-muted ring-line hover:text-body");

  return (
    <>
      <PageHeader
        title="Technicians"
        description="Electricians, plumbers and others that wardens forward complaints to. Trades come from the complaint categories in Masters."
        crumbs={[{ label: "Complaints", href: "/admin/complaints" }, { label: "Technicians" }]}
        actions={may.add && <TechnicianButton trades={tradeOptions} />}
      />

      {rows.length === 0 ? (
        <Card className="overflow-hidden">
          <EmptyState icon={<HardHat className="size-6" />} title="No technicians yet" description="Add the people who fix things, with their email. Wardens pick one when forwarding a complaint." action={<TechnicianButton trades={tradeOptions} />} />
        </Card>
      ) : (
        <>
          {/* Summary */}
          <Card className="mb-6 grid grid-cols-1 divide-y divide-line overflow-hidden p-0 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="flex items-center gap-3.5 px-5 py-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-400 to-brand-600 text-white shadow-lg shadow-brand-500/30">
                <Users className="size-[18px]" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-muted">Technicians</p>
                <p className="num text-2xl font-semibold leading-tight text-ink-900">{activeRows.length}</p>
                <p className="truncate text-xs text-muted">{offCount > 0 ? `available · ${offCount} switched off` : "all available"}</p>
              </div>
            </div>
            <div className="flex items-center gap-3.5 px-5 py-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-amber-300 to-orange-500 text-white shadow-lg shadow-amber-500/30">
                <ClipboardList className="size-[18px]" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-muted">Open jobs</p>
                <p className="num text-2xl font-semibold leading-tight text-ink-900">{openJobs}</p>
                <p className="truncate text-xs text-muted">
                  of {allJobs} job{allJobs === 1 ? "" : "s"} forwarded in all
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3.5 px-5 py-4">
              {busiest ? (
                (() => {
                  const { icon: Icon, cls } = categoryStyle(busiest[0]);
                  return (
                    <>
                      <span className={cn("grid size-10 shrink-0 place-items-center rounded-2xl", cls)}>
                        <Icon className="size-[18px]" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-muted">Busiest trade</p>
                        <p className="truncate font-display text-xl font-semibold leading-tight text-ink-900">{tradeLabel(busiest[0])}</p>
                        <p className="truncate text-xs text-muted">
                          {busiest[1].open} open · {busiest[1].active} technician{busiest[1].active === 1 ? "" : "s"}
                        </p>
                      </div>
                    </>
                  );
                })()
              ) : (
                <>
                  <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                    <Briefcase className="size-[18px]" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-muted">Busiest trade</p>
                    <p className="font-display text-xl font-semibold leading-tight text-ink-900">All quiet</p>
                    <p className="text-xs text-muted">No jobs open right now</p>
                  </div>
                </>
              )}
            </div>
          </Card>

          <Card className="overflow-hidden">
            {/* Trade filter */}
            <div className="border-b border-line p-4">
              <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
                <Link href="/admin/complaints/technicians" className={chip(!trade)}>
                  All trades <span className={cn("num rounded-full px-1.5 text-[10.5px]", !trade ? "bg-white/15" : "bg-canvas")}>{rows.length}</span>
                </Link>
                {chipTrades.map((code) => {
                  const { icon: Icon } = categoryStyle(code);
                  const on = trade === code;
                  return (
                    <Link key={code} href={`/admin/complaints/technicians?trade=${encodeURIComponent(code)}`} className={chip(on)}>
                      <Icon className="size-3.5" />
                      {tradeLabel(code)}
                      <span className={cn("num rounded-full px-1.5 text-[10.5px]", on ? "bg-white/15" : "bg-canvas")}>{byTrade.get(code)?.people ?? 0}</span>
                    </Link>
                  );
                })}
              </div>
              {uncovered.length > 0 && (
                <p className="mt-3 flex items-start gap-1.5 text-xs font-medium text-amber-700">
                  <AlertTriangle className="mt-px size-3.5 shrink-0" />
                  <span>No available technician for {uncovered.map((t) => t.label).join(", ")}.</span>
                </p>
              )}
            </div>

            {/* Technicians */}
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-3 bg-canvas/40 p-4">
              {paged.rows.map((t) => {
                const { icon: Icon, cls } = categoryStyle(t.trade);
                const off = !t.is_active;
                return (
                  <li key={t.id} className={cn("flex min-w-0 flex-col rounded-2xl border border-line/80 bg-white p-4 shadow-sm transition hover:shadow-card", off && "bg-stone-50/80")}>
                    <div className={cn("flex items-start gap-3", off && "opacity-60")}>
                      <span className="relative shrink-0">
                        <Avatar name={t.name} size="lg" />
                        <span className={cn("absolute -bottom-1 -right-1 grid size-6 place-items-center rounded-lg ring-2 ring-white", cls)} title={tradeLabel(t.trade)}>
                          <Icon className="size-3.5" />
                        </span>
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-ink-900" title={t.name}>
                          {t.name}
                        </p>
                        <p className="truncate text-xs font-medium text-muted">{tradeLabel(t.trade)}</p>
                        <p className={cn("mt-1 inline-flex items-center gap-1.5 text-[11px] font-semibold", off ? "text-stone-500" : "text-emerald-700")}>
                          <span className={cn("size-1.5 rounded-full", off ? "bg-stone-400" : "bg-emerald-500")} />
                          {off ? "Switched off" : "Available"}
                        </p>
                      </div>
                    </div>

                    <div className={cn("mt-3 space-y-1 text-sm", off && "opacity-60")}>
                      <a href={`mailto:${t.email}`} className="flex min-w-0 items-center gap-2 text-body hover:text-brand-700">
                        <Mail className="size-3.5 shrink-0 text-muted" />
                        <span className="truncate">{t.email}</span>
                      </a>
                      {t.phone ? (
                        <a href={`tel:${t.phone}`} className="flex items-center gap-2 text-muted hover:text-brand-700">
                          <Phone className="size-3.5 shrink-0" /> <span className="num">{t.phone}</span>
                        </a>
                      ) : (
                        <p className="flex items-center gap-2 text-ink-300">
                          <Phone className="size-3.5 shrink-0" /> No mobile
                        </p>
                      )}
                    </div>

                    <div className="mt-3 rounded-xl bg-canvas/70 px-3 py-2.5">
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <span className={cn("font-semibold", t.open > 0 ? "text-amber-700" : "text-muted")}>
                          <span className="num text-base">{t.open}</span> open
                        </span>
                        <span className="text-muted">
                          <span className="num font-semibold text-body">{t.total}</span> job{t.total === 1 ? "" : "s"} in all
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white ring-1 ring-inset ring-line">
                        {t.total > 0 && (
                          <div className="flex h-full">
                            <span className="h-full bg-gradient-to-r from-amber-300 to-orange-500" style={{ width: `${(t.open / t.total) * 100}%` }} />
                            <span className="h-full flex-1 bg-brand-200" />
                          </div>
                        )}
                      </div>
                    </div>

                    {(may.edit || may.delete) && (
                      <div className="mt-3 flex items-center justify-end gap-1 border-t border-line pt-3">
                        {may.edit && <TechnicianButton tech={t} trades={tradeOptions} />}
                        {may.delete && (
                          <ConfirmButton
                            action={deleteTechnicianAction}
                            fields={{ id: t.id }}
                            title={`Remove ${t.name}?`}
                            message={t.total > 0 ? "They have complaints in the history, so they'll be switched off instead of deleted." : "They'll be removed from the list."}
                            confirmLabel={t.total > 0 ? "Switch off" : "Remove"}
                            label={`Remove ${t.name}`}
                            className="grid size-8 place-items-center rounded-lg text-muted transition hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="size-4" />
                          </ConfirmButton>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            <Pagination {...paged} path="/admin/complaints/technicians" params={{ trade: trade ?? undefined }} noun={["technician", "technicians"]} />
          </Card>
        </>
      )}
    </>
  );
}
