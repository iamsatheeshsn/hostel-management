import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FileSpreadsheet } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { reportByKey, reportColumns, totals, validRange, type ColType } from "@/lib/reports";
import { addDays, localDate } from "@/lib/meals";
import { cn, formatDate } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { buttonClass } from "@/components/ui/button";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Report" };

function fmt(v: unknown, type?: ColType) {
  if (v === null || v === undefined || v === "") return "—";
  const n = Number(v);
  switch (type) {
    case "int":
      return n.toLocaleString("en-IN");
    case "num":
      return n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
    case "kg":
      return `${n.toFixed(1)} kg`;
    case "money":
      return n.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
    case "pct":
      return `${Math.round(n * 100)}%`;
    case "date":
      return formatDate(String(v), { day: "numeric", month: "short", year: "numeric" });
    case "datetime":
      return formatDate(String(v), { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
    default:
      return String(v);
  }
}

const numeric = (t?: ColType) => !!t && !["text", "date", "datetime"].includes(t);

export default async function ReportPage({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<{ from?: string; to?: string }> }) {
  await requirePage("reports");
  const def = reportByKey((await params).key);
  if (!def) notFound();
  const sp = await searchParams;
  const { from, to } = validRange(sp.from, sp.to);
  const [rows, settings] = await Promise.all([def.run(from, to), getSettings()]);
  const cols = await reportColumns(def);
  const t = totals({ ...def, columns: cols }, rows);
  const today = localDate();
  const monthStart = today.slice(0, 8) + "01";
  const lastMonthEnd = addDays(monthStart, -1);
  const presets = [
    { label: "Last 7 days", from: addDays(today, -6), to: today },
    { label: "This month", from: monthStart, to: today },
    { label: "Last month", from: lastMonthEnd.slice(0, 8) + "01", to: lastMonthEnd },
  ];
  const qs = new URLSearchParams({ from, to }).toString();

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title={def.title}
          description={def.description}
          crumbs={[{ label: "Reports", href: "/admin/reports" }, { label: def.title }]}
          actions={
            <>
              <PrintButton />
              <a href={`/api/reports/${def.key}?${qs}`} className={buttonClass("primary")}>
                <FileSpreadsheet className="size-4" /> Download Excel
              </a>
            </>
          }
        />
        {def.range && (
          <Card className="mb-5 flex flex-col gap-3 p-4 lg:flex-row lg:items-end lg:justify-between">
            <form className="flex flex-wrap items-end gap-3" action={`/admin/reports/${def.key}`}>
              <label className="text-[13px] font-semibold text-body">
                From
                <input type="date" name="from" defaultValue={from} max={today} className="mt-1 block h-10 rounded-xl border border-line-strong px-3 text-sm" />
              </label>
              <label className="text-[13px] font-semibold text-body">
                To
                <input type="date" name="to" defaultValue={to} max={today} className="mt-1 block h-10 rounded-xl border border-line-strong px-3 text-sm" />
              </label>
              <button className={buttonClass("dark")}>Show</button>
            </form>
            <div className="flex flex-wrap gap-1.5">
              {presets.map((p) => (
                <Link
                  key={p.label}
                  href={`/admin/reports/${def.key}?from=${p.from}&to=${p.to}`}
                  className={cn("rounded-full px-3 py-1.5 text-xs font-semibold ring-1", from === p.from && to === p.to ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-muted ring-line hover:text-body")}
                >
                  {p.label}
                </Link>
              ))}
            </div>
          </Card>
        )}
      </div>

      {/* Print header */}
      <div className="mb-4 hidden print:block">
        <p className="text-lg font-bold">
          {settings.college_name} · {def.title}
        </p>
        <p className="text-xs">
          {def.range ? `${formatDate(from)} to ${formatDate(to)}` : `As of ${formatDate(today)}`} · {rows.length} rows
        </p>
      </div>

      <Card className="overflow-hidden print:rounded-none print:border-0 print:shadow-none">
        <div className="flex items-center justify-between border-b border-line px-5 py-3 text-sm text-muted print:hidden">
          <span>
            {rows.length} row{rows.length === 1 ? "" : "s"}
            {def.range ? ` · ${formatDate(from)} – ${formatDate(to)}` : ""}
          </span>
        </div>
        {rows.length === 0 ? (
          <EmptyState title="Nothing in this period" description="Try a wider date range." />
        ) : (
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full text-left text-[13px] print:text-[10px]">
              <thead>
                <tr>
                  {cols.map((c) => (
                    <th key={c.key} className={cn("whitespace-nowrap border-b border-line bg-canvas/60 px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-muted print:px-1.5 print:py-1", numeric(c.type) && "text-right")}>
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className="even:bg-canvas/40 print:break-inside-avoid">
                    {cols.map((c) => (
                      <td key={c.key} className={cn("border-b border-line px-4 py-2 align-top print:px-1.5 print:py-0.5", numeric(c.type) ? "whitespace-nowrap text-right tabular-nums" : c.type === "date" || c.type === "datetime" ? "whitespace-nowrap" : "")}>
                        {fmt(r[c.key], c.type)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              {Object.keys(t).length > 0 && (
                <tfoot>
                  <tr className="font-bold">
                    {cols.map((c, i) => (
                      <td key={c.key} className={cn("border-t-2 border-ink-900 px-4 py-2.5 print:px-1.5", numeric(c.type) && "text-right tabular-nums")}>
                        {c.total ? fmt(t[c.key], c.type) : i === 0 ? "Total" : ""}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
