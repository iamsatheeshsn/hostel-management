import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AlertTriangle, CalendarDays, CheckCircle2, Clock, Download, FileText, Hash, Paperclip, Phone, Receipt, ShieldCheck, StickyNote, Trash2, UserRound, Wallet } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { query, queryOne } from "@/lib/db";
import { money, qty } from "@/lib/inventory";
import { cn, formatDate } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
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
    query<{ id: number; name: string; unit: string; category: string | null; quantity: number; rate: number; amount: number }>(
      `SELECT pi.id, i.name, i.unit, c.name AS category, pi.quantity, pi.rate, pi.amount
         FROM purchase_items pi JOIN inventory_items i ON i.id = pi.item_id LEFT JOIN item_categories c ON c.id = i.category_id
        WHERE pi.purchase_id = ? ORDER BY pi.id`,
      [id]
    ),
    query<{ id: number; original_name: string; mime: string; size_bytes: number }>("SELECT id, original_name, mime, size_bytes FROM purchase_bills WHERE purchase_id = ? ORDER BY id", [id]),
  ]);
  const canDelete = may.delete && p.status === "pending" && (session.role === "admin" || p.created_by_id === session.uid);
  const canVerify = session.role === "admin" && may.edit && p.status === "pending";
  const verified = p.status === "verified";
  const lineSum = lines.reduce((a, l) => a + Number(l.amount), 0);
  const supplier = p.supplier ?? "Local market";

  return (
    <>
      <PageHeader
        title={`Purchase #${p.id}`}
        description={`${formatDate(p.purchase_date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · ${supplier}`}
        crumbs={[{ label: "Purchases", href: "/canteen/inventory/purchases" }, { label: `#${p.id}` }]}
        actions={
          canDelete && (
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
          )
        }
      />
      {created && (
        <div className="mb-5 flex items-center gap-2.5 rounded-2xl bg-brand-50 px-4 py-3 text-sm font-medium text-brand-800 ring-1 ring-brand-200">
          <CheckCircle2 className="size-5 text-brand-600" /> Purchase saved. Stock has been updated.
        </div>
      )}

      {/* Receipt header */}
      <Card className="mb-6 overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4 p-5">
          <div className="flex min-w-0 items-start gap-3.5">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-400 to-brand-600 text-white shadow-lg shadow-brand-500/30">
              <Receipt className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="truncate font-display text-xl font-semibold text-ink-900">{supplier}</p>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="size-3.5" /> {formatDate(p.purchase_date, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Hash className="size-3.5" /> {p.bill_no ? `Bill ${p.bill_no}` : "No bill number"}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Wallet className="size-3.5" /> {PAY[p.payment_mode] ?? p.payment_mode}
                </span>
                {bills.length ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-brand-700">
                    <Paperclip className="size-3.5" /> {bills.length} file{bills.length > 1 ? "s" : ""}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-semibold text-rose-600">
                    <AlertTriangle className="size-3.5" /> No bill
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="text-right">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">Total</p>
            <p className="num text-3xl font-semibold leading-tight text-ink-900">{money(p.total_amount)}</p>
            <p className="text-xs text-muted">
              {lines.length} item{lines.length === 1 ? "" : "s"}
            </p>
          </div>
        </div>
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3",
            verified ? "border-emerald-100 bg-emerald-50/70" : "border-amber-100 bg-amber-50/70"
          )}
        >
          <p className={cn("flex items-center gap-2 text-sm font-semibold", verified ? "text-emerald-800" : "text-amber-800")}>
            {verified ? <ShieldCheck className="size-4 text-emerald-600" /> : <Clock className="size-4 text-amber-600" />}
            {verified ? (
              <>
                Verified{p.verified_by ? ` by ${p.verified_by}` : ""}
                <span className="font-normal text-emerald-700/80">· {formatDate(p.verified_at, { day: "numeric", month: "short", year: "numeric" })}</span>
              </>
            ) : (
              "Awaiting admin check"
            )}
          </p>
          {canVerify && (
            <form action={verifyPurchaseAction}>
              <input type="hidden" name="id" value={p.id} />
              <Button size="sm">
                <ShieldCheck className="size-4" /> Mark as verified
              </Button>
            </form>
          )}
        </div>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          {/* Item lines */}
          <Card className="overflow-hidden">
            <CardHeader title="Items" description={`${lines.length} item${lines.length === 1 ? "" : "s"} bought`} />
            <div className="hidden grid-cols-[minmax(0,1fr)_7rem_8rem_7rem] gap-3 border-b border-line bg-canvas/60 px-5 py-2 text-[11px] font-bold uppercase tracking-wider text-muted sm:grid">
              <span>Item</span>
              <span className="text-right">Quantity</span>
              <span className="text-right">Rate</span>
              <span className="text-right">Amount</span>
            </div>
            <ul className="divide-y divide-dashed divide-line">
              {lines.map((l) => (
                <li key={l.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-0.5 px-5 py-3 sm:grid-cols-[minmax(0,1fr)_7rem_8rem_7rem] sm:items-center">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-body">{l.name}</p>
                    {l.category && <p className="truncate text-xs text-muted">{l.category}</p>}
                  </div>
                  <p className="text-right text-sm font-semibold tabular-nums text-ink-900 sm:order-last">{money(l.amount)}</p>
                  {/* Phones: qty × rate on one line under the name */}
                  <p className="col-span-2 text-xs tabular-nums text-muted sm:hidden">
                    {qty(l.quantity, l.unit)} × {money(l.rate, 2)} / {l.unit}
                  </p>
                  <p className="hidden text-right text-sm tabular-nums text-body sm:block">{qty(l.quantity, l.unit)}</p>
                  <p className="hidden text-right text-sm tabular-nums text-muted sm:block">
                    {money(l.rate, 2)} / {l.unit}
                  </p>
                </li>
              ))}
            </ul>
            <div className="border-t-2 border-dashed border-line bg-canvas/40 px-5 py-3.5">
              {Math.abs(lineSum - Number(p.total_amount)) >= 0.01 && (
                <div className="mb-1 flex justify-between text-sm text-muted">
                  <span>Sum of lines</span>
                  <span className="tabular-nums">{money(lineSum, 2)}</span>
                </div>
              )}
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm font-semibold text-body">
                  Total · {lines.length} item{lines.length === 1 ? "" : "s"}
                </span>
                <span className="num text-2xl font-semibold text-ink-900">{money(p.total_amount, 2)}</span>
              </div>
              <p className="mt-0.5 text-right text-xs text-muted">Paid by {(PAY[p.payment_mode] ?? p.payment_mode).toLowerCase()}</p>
            </div>
          </Card>

          {/* Bill files */}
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

        {/* Details + check trail */}
        <div className="space-y-6">
          <Card className="overflow-hidden">
            <CardHeader title="Admin check" />
            <ol className="space-y-0 p-5">
              <li className="relative flex gap-3 pb-5">
                <span className="absolute left-[15px] top-8 h-[calc(100%-2rem)] w-px bg-line" aria-hidden />
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-700 ring-1 ring-brand-100">
                  <UserRound className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-body">Entered by {p.created_by ?? "—"}</p>
                  <p className="text-xs text-muted">{formatDate(p.created_at, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</p>
                </div>
              </li>
              <li className="flex gap-3">
                <span
                  className={cn(
                    "grid size-8 shrink-0 place-items-center rounded-full ring-1",
                    verified ? "bg-emerald-50 text-emerald-600 ring-emerald-100" : "bg-amber-50 text-amber-600 ring-amber-100"
                  )}
                >
                  {verified ? <ShieldCheck className="size-4" /> : <Clock className="size-4" />}
                </span>
                <div className="min-w-0">
                  {verified ? (
                    <>
                      <p className="text-sm font-semibold text-emerald-800">Verified by {p.verified_by ?? "—"}</p>
                      <p className="text-xs text-muted">{formatDate(p.verified_at, { day: "numeric", month: "short", year: "numeric" })}</p>
                    </>
                  ) : (
                    <>
                      <p className="text-sm font-semibold text-amber-800">Not verified yet</p>
                      <p className="text-xs text-muted">The hostel office checks each purchase{bills.length ? " against its bill" : ""}.</p>
                    </>
                  )}
                </div>
              </li>
            </ol>
          </Card>

          <Card className="p-5">
            <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-muted">Details</p>
            <dl className="space-y-3 text-sm">
              {(
                [
                  [<Receipt key="i" className="size-4" />, "Supplier", supplier],
                  [<Phone key="i" className="size-4" />, "Supplier phone", p.supplier_phone],
                  [<Hash key="i" className="size-4" />, "Bill number", p.bill_no],
                  [<Wallet key="i" className="size-4" />, "Paid by", PAY[p.payment_mode]],
                  [<StickyNote key="i" className="size-4" />, "Notes", p.notes],
                ] as [React.ReactNode, string, string | null | undefined][]
              ).map(([icon, k, v]) => (
                <div key={k} className="flex items-start gap-3">
                  <span className="mt-0.5 text-ink-400">{icon}</span>
                  <div className="min-w-0">
                    <dt className="text-xs text-muted">{k}</dt>
                    <dd className={cn("break-words font-medium", v ? "text-body" : "text-ink-400")}>{v || "—"}</dd>
                  </div>
                </div>
              ))}
            </dl>
          </Card>
        </div>
      </div>
    </>
  );
}
