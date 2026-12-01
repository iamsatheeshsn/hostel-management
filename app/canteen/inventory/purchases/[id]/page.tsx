import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AlertTriangle, CheckCircle2, Download, FileText, ShieldCheck, Trash2 } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { query, queryOne } from "@/lib/db";
import { money, qty } from "@/lib/inventory";
import { formatDate } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { DefinitionList, PageHeader, Table, Td, Th } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClass } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm";
import { deletePurchaseAction, verifyPurchaseAction } from "../../actions";
import { perms } from "@/lib/rbac";

export const metadata: Metadata = { title: "Purchase" };

const PAY: Record<string, string> = { cash: "Cash", upi: "UPI", bank: "Bank transfer", credit: "On credit" };

export default async function PurchasePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }> }) {
  const { session } = await requirePage("inventory");
  const may = await perms("inventory");
  const id = Number((await params).id);
  const { created } = await searchParams;
  const p = await queryOne<{
    id: number;
    purchase_date: string;
    supplier: string | null;
    supplier_phone: string | null;
    bill_no: string | null;
    payment_mode: string;
    total_amount: number;
    no_bill_reason: string | null;
    notes: string | null;
    status: string;
    created_by_id: number | null;
    created_by: string | null;
    created_at: string;
    verified_by: string | null;
    verified_at: string | null;
  }>(
    `SELECT p.id, p.purchase_date, s.name AS supplier, s.phone AS supplier_phone, p.bill_no, p.payment_mode, p.total_amount, p.no_bill_reason, p.notes,
            p.status, p.created_by AS created_by_id, u.name AS created_by, p.created_at, v.name AS verified_by, p.verified_at
       FROM purchases p LEFT JOIN suppliers s ON s.id = p.supplier_id LEFT JOIN users u ON u.id = p.created_by LEFT JOIN users v ON v.id = p.verified_by
      WHERE p.id = ?`,
    [id]
  );
  if (!p) notFound();
  const [lines, bills] = await Promise.all([
    query<{ id: number; name: string; unit: string; quantity: number; rate: number; amount: number }>(
      "SELECT pi.id, i.name, i.unit, pi.quantity, pi.rate, pi.amount FROM purchase_items pi JOIN inventory_items i ON i.id = pi.item_id WHERE pi.purchase_id = ? ORDER BY pi.id",
      [id]
    ),
    query<{ id: number; original_name: string; mime: string; size_bytes: number }>("SELECT id, original_name, mime, size_bytes FROM purchase_bills WHERE purchase_id = ? ORDER BY id", [id]),
  ]);
  const canDelete = may.delete && p.status === "pending" && (session.role === "admin" || p.created_by_id === session.uid);

  return (
    <>
      <PageHeader
        title={`Purchase #${p.id}`}
        description={`${formatDate(p.purchase_date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · ${p.supplier ?? "Local market"}`}
        crumbs={[{ label: "Purchases", href: "/canteen/inventory/purchases" }, { label: `#${p.id}` }]}
        actions={
          <>
            {canDelete && (
              <ConfirmButton
                action={deletePurchaseAction}
                fields={{ id: p.id }}
                title={`Delete purchase #${p.id}?`}
                message="The purchase, its stock entries and the attached bills will be removed. This can't be undone."
                confirmLabel="Delete purchase"
                className={buttonClass("ghost", "md", "text-rose-600 hover:bg-rose-50")}
              >
                <Trash2 className="size-4" /> Delete
              </ConfirmButton>
            )}
            {session.role === "admin" && may.edit && p.status === "pending" && (
              <form action={verifyPurchaseAction}>
                <input type="hidden" name="id" value={p.id} />
                <Button>
                  <ShieldCheck className="size-4" /> Mark as verified
                </Button>
              </form>
            )}
            <Badge tone={p.status === "verified" ? "green" : "amber"} dot>
              {p.status === "verified" ? "Verified" : "Awaiting admin check"}
            </Badge>
          </>
        }
      />
      {created && (
        <div className="mb-5 flex items-center gap-2.5 rounded-2xl bg-brand-50 px-4 py-3 text-sm font-medium text-brand-800 ring-1 ring-brand-200">
          <CheckCircle2 className="size-5 text-brand-600" /> Purchase saved. Stock has been updated.
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Card className="overflow-hidden">
            <CardHeader title="Items" description={`${lines.length} item${lines.length > 1 ? "s" : ""}`} action={<p className="num text-2xl font-semibold text-ink-900">{money(p.total_amount)}</p>} />
            <Table>
              <thead>
                <tr>
                  <Th>Item</Th>
                  <Th className="text-right">Quantity</Th>
                  <Th className="text-right">Rate</Th>
                  <Th className="text-right">Amount</Th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l) => (
                  <tr key={l.id}>
                    <Td className="font-semibold">{l.name}</Td>
                    <Td className="text-right tabular-nums">{qty(l.quantity, l.unit)}</Td>
                    <Td className="text-right tabular-nums text-muted">
                      {money(l.rate, 2)} / {l.unit}
                    </Td>
                    <Td className="text-right font-semibold tabular-nums">{money(l.amount)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>

          <Card>
            <CardHeader title="Bill" description={bills.length ? `${bills.length} file${bills.length > 1 ? "s" : ""}. Open to view full size.` : "No bill uploaded"} />
            {bills.length === 0 ? (
              <div className="m-5 flex items-start gap-3 rounded-2xl bg-rose-50 p-4 text-sm text-rose-800 ring-1 ring-rose-200">
                <AlertTriangle className="mt-0.5 size-5 shrink-0" />
                <div>
                  <p className="font-semibold">Bought without a bill</p>
                  <p className="mt-0.5">Reason given: {p.no_bill_reason}</p>
                </div>
              </div>
            ) : (
              <div className="grid gap-4 p-5 sm:grid-cols-2">
                {bills.map((b) => (
                  <div key={b.id} className="overflow-hidden rounded-2xl border border-line">
                    <a href={`/api/files/bill/${b.id}`} target="_blank" rel="noreferrer" className="block bg-canvas">
                      {b.mime.startsWith("image/") ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={`/api/files/bill/${b.id}`} alt={b.original_name} className="h-56 w-full object-contain" />
                      ) : (
                        <div className="grid h-56 place-items-center text-ink-400">
                          <FileText className="size-12" />
                        </div>
                      )}
                    </a>
                    <div className="flex items-center gap-2 px-3 py-2.5">
                      <p className="min-w-0 flex-1 truncate text-xs font-medium text-body">{b.original_name}</p>
                      <span className="text-[11px] text-muted">{Math.ceil(b.size_bytes / 1024)} KB</span>
                      <a href={`/api/files/bill/${b.id}?download=1`} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-canvas hover:text-body" aria-label="Download">
                        <Download className="size-4" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <Card className="h-fit p-5">
          <DefinitionList
            items={[
              ["Supplier", p.supplier ?? "Local market"],
              ["Supplier phone", p.supplier_phone],
              ["Bill number", p.bill_no],
              ["Paid by", PAY[p.payment_mode]],
              ["Entered by", `${p.created_by ?? "—"}, ${formatDate(p.created_at, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`],
              ["Verified by", p.verified_by ? `${p.verified_by}, ${formatDate(p.verified_at, { day: "numeric", month: "short" })}` : "Not yet"],
              ["Notes", p.notes],
            ]}
          />
        </Card>
      </div>
    </>
  );
}
