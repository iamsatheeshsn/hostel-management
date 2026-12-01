"use client";

import { shrinkAll } from "@/lib/shrink-image";
import Link from "next/link";
import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Camera, FileText, History, Package, Paperclip, Plus, Trash2, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Field, FormAlert, Input, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmButton } from "@/components/ui/confirm";
import { buttonClass } from "@/components/ui/button";
import { cn, today } from "@/lib/utils";
import { createPurchaseAction } from "../../actions";

type Item = { id: number; name: string; unit: string; category: string; last_rate: number | null; stock?: number | string };
type Line = { key: number; itemId: number | ""; qty: string; rate: string };

const inr = (n: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(n);
const num = (n: number | string) => {
  const v = Number(n);
  return Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/\.?0+$/, "");
};

/** Line grid on md+ screens: item, quantity, rate, amount, remove. */
const COLS = "md:grid-cols-[minmax(0,1fr)_120px_130px_110px_40px]";

function Section({ step, title, description, aside, children, className }: { step: number; title: string; description?: string; aside?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <Card className={cn("overflow-hidden", className)}>
      <div className="flex items-start justify-between gap-4 border-b border-line/80 bg-gradient-to-r from-brand-50/80 via-white to-saffron-50/50 px-5 py-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-400 to-brand-600 text-xs font-bold text-white shadow-md shadow-brand-500/30">{step}</span>
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-ink-900">{title}</h2>
            {description && <p className="text-[13px] text-muted">{description}</p>}
          </div>
        </div>
        {aside && <div className="shrink-0">{aside}</div>}
      </div>
      {children}
    </Card>
  );
}

export function PurchaseForm({ items, suppliers }: { items: Item[]; suppliers: { id: number; name: string }[] }) {
  const [state, action] = useActionState(createPurchaseAction, null);
  const [lines, setLines] = useState<Line[]>([{ key: 1, itemId: "", qty: "", rate: "" }]);
  const [files, setFiles] = useState<File[]>([]);
  const [noBill, setNoBill] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [head, setHead] = useState({ purchase_date: today(), supplier_id: "", bill_no: "", payment_mode: "cash", no_bill_reason: "", notes: "" });
  const bind = (k: keyof typeof head) => ({ value: head[k], onChange: (ev: { target: { value: string } }) => setHead((h) => ({ ...h, [k]: ev.target.value })) });
  const e = state?.errors ?? {};

  const byCategory = useMemo(() => {
    const m = new Map<string, Item[]>();
    items.forEach((i) => m.set(i.category, [...(m.get(i.category) ?? []), i]));
    return [...m.entries()];
  }, [items]);
  const total = lines.reduce((a, l) => a + (Number(l.qty) || 0) * (Number(l.rate) || 0), 0);
  const setLine = (key: number, patch: Partial<Line>) => setLines((all) => all.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const chosen = lines.filter((l) => l.itemId).length;

  // Keep the chosen files on the real <input> so they are submitted with the form
  const syncInput = (list: File[]) => {
    setFiles(list);
    if (fileRef.current) {
      const dt = new DataTransfer();
      list.forEach((f) => dt.items.add(f));
      fileRef.current.files = dt.files;
    }
  };
  // React clears the form after a failed save; put the chosen files back
  useEffect(() => {
    if (state && !state.ok) syncInput(files);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const lineLabel = "mb-1 block text-[12px] font-semibold text-muted md:sr-only";

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="lines" value={JSON.stringify(lines.filter((l) => l.itemId).map((l) => ({ itemId: l.itemId, qty: Number(l.qty), rate: Number(l.rate || 0) })))} />
      <FormAlert state={state} />

      {/* 1. Supplier & bill */}
      <Section step={1} title="Supplier & payment" description="Where it was bought and how it was paid.">
        <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Purchase date" htmlFor="purchase_date" required error={e.purchase_date}>
            <Input id="purchase_date" name="purchase_date" type="date" {...bind("purchase_date")} max={today()} invalid={!!e.purchase_date} />
          </Field>
          <Field label="Supplier" htmlFor="supplier_id">
            <Select id="supplier_id" name="supplier_id" {...bind("supplier_id")}>
              <option value="">Local market / not listed</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Bill number" htmlFor="bill_no">
            <Input id="bill_no" name="bill_no" placeholder="Optional" {...bind("bill_no")} />
          </Field>
          <Field label="Paid by" htmlFor="payment_mode" required error={e.payment_mode}>
            <Select id="payment_mode" name="payment_mode" {...bind("payment_mode")}>
              <option value="cash">Cash</option>
              <option value="upi">UPI</option>
              <option value="bank">Bank transfer</option>
              <option value="credit">On credit</option>
            </Select>
          </Field>
        </div>
      </Section>

      {/* 2. Items */}
      <Section
        step={2}
        title="Items bought"
        description="Quantity in each item's unit, e.g. 10 kg vegetables."
        aside={
          <div className="text-right">
            <p className="num text-xl font-semibold text-ink-900 sm:text-2xl">{inr(total)}</p>
            <p className="text-[11px] text-muted">
              {chosen} item{chosen === 1 ? "" : "s"}
            </p>
          </div>
        }
      >
        {e.lines && (
          <p className="mx-4 mt-4 flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700 ring-1 ring-rose-200 md:mx-5">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {e.lines}
          </p>
        )}
        <div className={cn("hidden gap-3 border-b border-line bg-canvas/60 px-5 py-2 text-[11px] font-bold uppercase tracking-wider text-muted md:grid", COLS)}>
          <span>Item</span>
          <span>Quantity</span>
          <span>Rate (₹)</span>
          <span className="text-right">Amount</span>
          <span />
        </div>
        <ul className="space-y-3 p-4 md:space-y-0 md:divide-y md:divide-line md:p-0">
          {lines.map((l, idx) => {
            const item = items.find((i) => i.id === l.itemId);
            const amount = (Number(l.qty) || 0) * (Number(l.rate) || 0);
            const dup = !!l.itemId && lines.some((o) => o.key !== l.key && o.itemId === l.itemId);
            const last = item?.last_rate != null ? Number(item.last_rate) : null;
            const rate = Number(l.rate);
            const change = last && l.rate !== "" && rate > 0 ? Math.round(((rate - last) / last) * 100) : 0;
            const remove = (
              <ConfirmButton
                onConfirm={() => setLines((all) => (all.length > 1 ? all.filter((x) => x.key !== l.key) : all))}
                disabled={lines.length < 2}
                title="Remove this line?"
                message={item ? `${item.name} will be taken off this purchase.` : "This line will be taken off the purchase."}
                confirmLabel="Remove line"
                className="grid size-9 place-items-center rounded-lg text-muted hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 disabled:hover:bg-transparent"
                label="Remove line"
              >
                <Trash2 className="size-4" />
              </ConfirmButton>
            );
            return (
              <li key={l.key} className="rounded-2xl border border-line bg-canvas/40 p-3.5 md:rounded-none md:border-0 md:bg-transparent md:px-5 md:py-3">
                <div className="mb-2 flex items-center justify-between md:hidden">
                  <span className="text-xs font-bold uppercase tracking-wider text-muted">Item {idx + 1}</span>
                  {remove}
                </div>
                <div className={cn("grid grid-cols-2 gap-3 md:items-start", COLS)}>
                  <div className="col-span-2 min-w-0 md:col-span-1">
                    <label htmlFor={`item-${l.key}`} className={lineLabel}>
                      Item
                    </label>
                    <Select
                      id={`item-${l.key}`}
                      value={l.itemId}
                      invalid={dup}
                      onChange={(ev) => {
                        const id = Number(ev.target.value) || "";
                        const it = items.find((i) => i.id === id);
                        setLine(l.key, { itemId: id, rate: l.rate || (it?.last_rate != null ? String(it.last_rate) : "") });
                      }}
                    >
                      <option value="">Choose item…</option>
                      {byCategory.map(([cat, list]) => (
                        <optgroup key={cat} label={cat}>
                          {list.map((i) => (
                            <option key={i.id} value={i.id}>
                              {i.name} ({i.unit})
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </Select>
                    {item && (
                      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] text-muted">
                        {item.stock != null && (
                          <span className="inline-flex items-center gap-1">
                            <Package className="size-3" /> {num(item.stock)} {item.unit} in stock
                          </span>
                        )}
                        {last != null ? (
                          <span className="inline-flex items-center gap-1">
                            <History className="size-3" /> Last paid {inr(last)}/{item.unit}
                            {Math.abs(change) >= 10 && (
                              <span className={cn("font-semibold", change > 0 ? "text-rose-600" : "text-emerald-600")}>
                                ({change > 0 ? "+" : ""}
                                {change}%)
                              </span>
                            )}
                          </span>
                        ) : (
                          <span>First purchase of this item</span>
                        )}
                      </p>
                    )}
                    {dup && <p className="mt-1 text-[11.5px] font-semibold text-rose-600">Already on another line. Combine them into one.</p>}
                  </div>
                  <div className="min-w-0">
                    <label htmlFor={`qty-${l.key}`} className={lineLabel}>
                      Quantity
                    </label>
                    <div className="relative">
                      <Input id={`qty-${l.key}`} type="number" step="0.001" min="0" inputMode="decimal" value={l.qty} onChange={(ev) => setLine(l.key, { qty: ev.target.value })} className="pr-12" />
                      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted">{item?.unit ?? ""}</span>
                    </div>
                  </div>
                  <div className="min-w-0">
                    <label htmlFor={`rate-${l.key}`} className={lineLabel}>
                      Rate (₹)
                    </label>
                    <Input
                      id={`rate-${l.key}`}
                      type="number"
                      step="0.01"
                      min="0"
                      inputMode="decimal"
                      value={l.rate}
                      onChange={(ev) => setLine(l.key, { rate: ev.target.value })}
                      placeholder={item ? `per ${item.unit}` : ""}
                    />
                  </div>
                  <div className="col-span-2 flex items-center justify-between border-t border-dashed border-line pt-2 md:col-span-1 md:h-11 md:justify-end md:border-0 md:pt-0">
                    <span className="text-xs text-muted md:hidden">Amount</span>
                    <span className={cn("text-sm font-semibold tabular-nums", amount ? "text-ink-900" : "text-ink-300")}>{inr(amount)}</span>
                  </div>
                  <div className="hidden md:flex md:h-11 md:items-center md:justify-end">{remove}</div>
                </div>
              </li>
            );
          })}
        </ul>
        <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 md:px-5">
          <button
            type="button"
            onClick={() => setLines((all) => [...all, { key: Date.now(), itemId: "", qty: "", rate: "" }])}
            className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-brand-700 ring-1 ring-brand-200 transition hover:bg-brand-50"
          >
            <Plus className="size-4" /> Add another item
          </button>
          <p className="text-sm text-muted">
            Total <b className="num ml-1 text-base text-ink-900">{inr(total)}</b>
          </p>
        </div>
      </Section>

      {/* 3. Bill */}
      <Section step={3} title="Bill" description="Take a photo of the bill or attach a PDF (up to 4 files, 5 MB each).">
        <div className="p-5">
          <input
            ref={fileRef}
            type="file"
            name="bills"
            multiple
            accept="image/jpeg,image/png,image/webp,application/pdf"
            className="hidden"
            onChange={async (ev) => syncInput([...files, ...(await shrinkAll(Array.from(ev.target.files ?? [])))].slice(0, 4))}
          />
          <div className="inline-flex rounded-xl bg-canvas p-1 ring-1 ring-line" role="group" aria-label="Is there a bill?">
            <button
              type="button"
              aria-pressed={!noBill}
              onClick={() => setNoBill(false)}
              className={cn("inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition", !noBill ? "bg-white text-body shadow-card" : "text-muted hover:text-body")}
            >
              <Paperclip className="size-3.5" /> I have the bill
            </button>
            <button
              type="button"
              aria-pressed={noBill}
              onClick={() => {
                setNoBill(true);
                syncInput([]);
              }}
              className={cn("inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition", noBill ? "bg-white text-rose-700 shadow-card" : "text-muted hover:text-body")}
            >
              <AlertTriangle className="size-3.5" /> No bill
            </button>
          </div>

          {!noBill && (
            <div className="mt-4 flex flex-wrap gap-3">
              {files.map((f, i) => (
                <div key={i} className="relative flex w-36 flex-col items-center gap-2 rounded-2xl border border-line bg-canvas p-3 text-center sm:w-40">
                  {f.type.startsWith("image/") ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={URL.createObjectURL(f)} alt="" className="h-20 w-full rounded-lg object-cover" />
                  ) : (
                    <FileText className="h-20 w-10 text-ink-400" />
                  )}
                  <p className="w-full truncate text-xs font-medium text-body">{f.name}</p>
                  <ConfirmButton
                    onConfirm={() => syncInput(files.filter((_, j) => j !== i))}
                    title="Remove this bill?"
                    message={`${f.name} won't be attached to the purchase.`}
                    confirmLabel="Remove bill"
                    className="absolute -right-2 -top-2 grid size-6 place-items-center rounded-full bg-ink-900 text-white"
                    label="Remove file"
                  >
                    <X className="size-3.5" />
                  </ConfirmButton>
                </div>
              ))}
              {files.length < 4 && (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex h-[134px] w-36 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line-strong text-sm font-semibold text-muted transition hover:border-brand-400 hover:text-brand-700 sm:w-40"
                >
                  <Camera className="size-6" /> {files.length ? "Add page" : "Photo or PDF"}
                </button>
              )}
            </div>
          )}
          {noBill && (
            <div className="mt-4 rounded-2xl bg-rose-50/60 p-4 ring-1 ring-rose-200">
              <Field label="Why is there no bill?" htmlFor="no_bill_reason" hint="The admin will review purchases without a bill.">
                <Input id="no_bill_reason" name="no_bill_reason" placeholder="e.g. Bought from a street vendor" {...bind("no_bill_reason")} />
              </Field>
            </div>
          )}
          {e.bills && (
            <p className="mt-3 flex items-start gap-1.5 text-sm font-medium text-rose-600">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {e.bills}
            </p>
          )}

          <Field label="Notes" htmlFor="notes" className="mt-5 border-t border-line pt-4">
            <Textarea id="notes" name="notes" rows={2} placeholder="Optional" {...bind("notes")} />
          </Field>
        </div>
      </Section>

      {/* Running total */}
      <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white/90 p-3 shadow-pop backdrop-blur">
        <div className="min-w-0 pl-2">
          <p className="num text-lg font-semibold leading-tight text-ink-900">{inr(total)}</p>
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
            <span>
              {chosen} item{chosen === 1 ? "" : "s"}
            </span>
            <span aria-hidden>·</span>
            {noBill ? (
              <span className="font-semibold text-rose-600">No bill</span>
            ) : files.length ? (
              <span className="font-semibold text-brand-700">
                {files.length} bill file{files.length === 1 ? "" : "s"}
              </span>
            ) : (
              <span className="font-semibold text-amber-700">Bill not added</span>
            )}
          </p>
        </div>
        <div className="ml-auto flex gap-2">
          <Link href="/canteen/inventory/purchases" className={buttonClass("ghost")}>
            Cancel
          </Link>
          <SubmitButton pendingText="Saving…">Save purchase</SubmitButton>
        </div>
      </div>
    </form>
  );
}
