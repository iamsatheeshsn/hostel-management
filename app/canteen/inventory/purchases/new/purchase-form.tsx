"use client";

import { shrinkAll } from "@/lib/shrink-image";
import Link from "next/link";
import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { Camera, FileText, Plus, Receipt, Trash2, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Field, FormAlert, Input, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmButton } from "@/components/ui/confirm";
import { buttonClass } from "@/components/ui/button";
import { cn, today } from "@/lib/utils";
import { createPurchaseAction } from "../../actions";

type Item = { id: number; name: string; unit: string; category: string; last_rate: number | null };
type Line = { key: number; itemId: number | ""; qty: string; rate: string };

const inr = (n: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(n);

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

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="lines" value={JSON.stringify(lines.filter((l) => l.itemId).map((l) => ({ itemId: l.itemId, qty: Number(l.qty), rate: Number(l.rate || 0) })))} />
      <FormAlert state={state} />

      <Card className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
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
      </Card>

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <h2 className="font-semibold text-body">Items bought</h2>
            <p className="text-[13px] text-muted">Quantity in each item&apos;s unit, e.g. 10 kg vegetables</p>
          </div>
          <p className="num text-2xl font-semibold text-ink-900">{inr(total)}</p>
        </div>
        {e.lines && <p className="mx-5 mt-4 rounded-xl bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{e.lines}</p>}
        <div className="divide-y divide-line">
          {lines.map((l, idx) => {
            const item = items.find((i) => i.id === l.itemId);
            const amount = (Number(l.qty) || 0) * (Number(l.rate) || 0);
            return (
              <div key={l.key} className="grid grid-cols-2 items-end gap-3 px-5 py-4 sm:grid-cols-[1fr_120px_130px_120px_40px]">
                <Field label={idx === 0 ? "Item" : ""} htmlFor={`item-${l.key}`} className="col-span-2 sm:col-span-1">
                  <Select
                    id={`item-${l.key}`}
                    value={l.itemId}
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
                </Field>
                <Field label={idx === 0 ? `Quantity` : ""} htmlFor={`qty-${l.key}`}>
                  <div className="relative">
                    <Input id={`qty-${l.key}`} type="number" step="0.001" min="0" inputMode="decimal" value={l.qty} onChange={(ev) => setLine(l.key, { qty: ev.target.value })} className="pr-12" />
                    <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted">{item?.unit ?? ""}</span>
                  </div>
                </Field>
                <Field label={idx === 0 ? "Rate (₹)" : ""} htmlFor={`rate-${l.key}`}>
                  <Input id={`rate-${l.key}`} type="number" step="0.01" min="0" inputMode="decimal" value={l.rate} onChange={(ev) => setLine(l.key, { rate: ev.target.value })} placeholder={item ? `per ${item.unit}` : ""} />
                </Field>
                <div className="pb-3 text-right text-sm font-semibold tabular-nums text-body sm:pb-3">{inr(amount)}</div>
                <ConfirmButton
                  onConfirm={() => setLines((all) => (all.length > 1 ? all.filter((x) => x.key !== l.key) : all))}
                  disabled={lines.length < 2}
                  title="Remove this line?"
                  message={item ? `${item.name} will be taken off this purchase.` : "This line will be taken off the purchase."}
                  confirmLabel="Remove line"
                  className="mb-1.5 grid size-9 place-items-center justify-self-end rounded-lg text-muted hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 disabled:hover:bg-transparent"
                  label="Remove line"
                >
                  <Trash2 className="size-4" />
                </ConfirmButton>
              </div>
            );
          })}
        </div>
        <div className="border-t border-line px-5 py-3">
          <button type="button" onClick={() => setLines((all) => [...all, { key: Date.now(), itemId: "", qty: "", rate: "" }])} className="inline-flex items-center gap-2 text-sm font-semibold text-brand-700">
            <Plus className="size-4" /> Add another item
          </button>
        </div>
      </Card>

      <Card className="p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-saffron-50 text-saffron-600">
            <Receipt className="size-5" />
          </span>
          <div className="flex-1">
            <h2 className="font-semibold text-body">Bill</h2>
            <p className="text-[13px] text-muted">Take a photo of the bill or attach a PDF (up to 4 files, 5 MB each).</p>
          </div>
        </div>
        <input
          ref={fileRef}
          type="file"
          name="bills"
          multiple
          accept="image/jpeg,image/png,image/webp,application/pdf"
          className="hidden"
          onChange={async (ev) => syncInput([...files, ...(await shrinkAll(Array.from(ev.target.files ?? [])))].slice(0, 4))}
        />
        {!noBill && (
          <div className="mt-4 flex flex-wrap gap-3">
            {files.map((f, i) => (
              <div key={i} className="relative flex w-40 flex-col items-center gap-2 rounded-2xl border border-line bg-canvas p-3 text-center">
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
              <button type="button" onClick={() => fileRef.current?.click()} className="flex h-[134px] w-40 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line-strong text-sm font-semibold text-muted transition hover:border-brand-400 hover:text-brand-700">
                <Camera className="size-6" /> {files.length ? "Add page" : "Photo or PDF"}
              </button>
            )}
          </div>
        )}
        {e.bills && <p className="mt-3 text-sm font-medium text-rose-600">{e.bills}</p>}
        <label className="mt-4 flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={noBill}
            onChange={(ev) => {
              setNoBill(ev.target.checked);
              if (ev.target.checked) syncInput([]);
            }}
            className="size-4 accent-brand-600"
          />
          No bill for this purchase
        </label>
        {noBill && (
          <Field label="Why is there no bill?" htmlFor="no_bill_reason" className="mt-3" hint="The admin will review purchases without a bill.">
            <Input id="no_bill_reason" name="no_bill_reason" placeholder="e.g. Bought from a street vendor" {...bind("no_bill_reason")} />
          </Field>
        )}
      </Card>

      <Card className="p-5">
        <Field label="Notes" htmlFor="notes">
          <Textarea id="notes" name="notes" rows={2} placeholder="Optional" {...bind("notes")} />
        </Field>
      </Card>

      <div className="sticky bottom-4 z-10 flex items-center justify-between gap-3 rounded-2xl border border-line bg-white/90 p-3 shadow-pop backdrop-blur">
        <p className="pl-2 text-sm text-muted">
          {lines.filter((l) => l.itemId).length} item(s) · <b className={cn("text-body")}>{inr(total)}</b>
        </p>
        <div className="flex gap-2">
          <Link href="/canteen/inventory/purchases" className={buttonClass("ghost")}>
            Cancel
          </Link>
          <SubmitButton pendingText="Saving…">Save purchase</SubmitButton>
        </div>
      </div>
    </form>
  );
}
