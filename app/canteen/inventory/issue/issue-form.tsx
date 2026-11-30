"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Field, FormAlert, Input, Select } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmButton } from "@/components/ui/confirm";
import { cn, today } from "@/lib/utils";
import { issueStockAction } from "../actions";

type Item = { id: number; name: string; unit: string; category: string; stock: number };
type Line = { key: number; itemId: number | ""; qty: string };

export function IssueForm({ items, meals, defaultMeal }: { items: Item[]; meals: { code: string; name: string }[]; defaultMeal: string }) {
  const router = useRouter();
  const [state, action] = useActionState(issueStockAction, null);
  const [lines, setLines] = useState<Line[]>([{ key: 1, itemId: "", qty: "" }]);
  const [date, setDate] = useState(today());
  const [meal, setMeal] = useState(defaultMeal);
  useEffect(() => {
    if (state?.ok) {
      setLines([{ key: Date.now(), itemId: "", qty: "" }]);
      router.refresh();
    }
  }, [state, router]);

  const groups = useMemo(() => {
    const m = new Map<string, Item[]>();
    items.forEach((i) => m.set(i.category, [...(m.get(i.category) ?? []), i]));
    return [...m.entries()];
  }, [items]);
  const setLine = (key: number, patch: Partial<Line>) => setLines((all) => all.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="lines" value={JSON.stringify(lines.filter((l) => l.itemId).map((l) => ({ itemId: l.itemId, qty: Number(l.qty) })))} />
      <FormAlert state={state} />
      <Card className="grid gap-4 p-5 sm:grid-cols-2">
        <Field label="Date" htmlFor="txn_date">
          <Input id="txn_date" name="txn_date" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="For meal" htmlFor="meal_code" hint="Helps compare what was cooked with how many ate">
          <Select id="meal_code" name="meal_code" value={meal} onChange={(e) => setMeal(e.target.value)}>
            <option value="">General / whole day</option>
            {meals.map((m) => (
              <option key={m.code} value={m.code}>
                {m.name}
              </option>
            ))}
          </Select>
        </Field>
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-line px-5 py-4">
          <h2 className="font-semibold text-body">Items taken from the store</h2>
          <p className="text-[13px] text-muted">You can&apos;t issue more than what&apos;s in stock.</p>
        </div>
        <div className="divide-y divide-line">
          {lines.map((l, idx) => {
            const item = items.find((i) => i.id === l.itemId);
            const over = item && Number(l.qty) > item.stock;
            return (
              <div key={l.key} className="grid grid-cols-[1fr_140px_40px] items-end gap-3 px-5 py-4">
                <Field label={idx === 0 ? "Item" : ""} htmlFor={`it-${l.key}`}>
                  <Select id={`it-${l.key}`} value={l.itemId} onChange={(e) => setLine(l.key, { itemId: Number(e.target.value) || "" })}>
                    <option value="">Choose item…</option>
                    {groups.map(([cat, list]) => (
                      <optgroup key={cat} label={cat}>
                        {list.map((i) => (
                          <option key={i.id} value={i.id} disabled={i.stock <= 0}>
                            {i.name} · {Number(i.stock)} {i.unit} left
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </Select>
                </Field>
                <Field label={idx === 0 ? "Quantity" : ""} htmlFor={`q-${l.key}`} error={over ? `Only ${Number(item!.stock)} ${item!.unit}` : undefined}>
                  <div className="relative">
                    <Input id={`q-${l.key}`} type="number" step="0.001" min="0" inputMode="decimal" value={l.qty} onChange={(e) => setLine(l.key, { qty: e.target.value })} invalid={!!over} className="pr-12" />
                    <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted">{item?.unit}</span>
                  </div>
                </Field>
                <ConfirmButton
                  onConfirm={() => setLines((all) => (all.length > 1 ? all.filter((x) => x.key !== l.key) : all))}
                  disabled={lines.length < 2}
                  title="Remove this line?"
                  message={item ? `${item.name} won't be issued to the kitchen.` : "This line will be removed."}
                  confirmLabel="Remove line"
                  className={cn("mb-1.5 grid size-9 place-items-center rounded-lg text-muted hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 disabled:hover:bg-transparent", over && "mb-7")}
                  label="Remove line"
                >
                  <Trash2 className="size-4" />
                </ConfirmButton>
              </div>
            );
          })}
        </div>
        <div className="flex items-center justify-between border-t border-line px-5 py-3">
          <button type="button" onClick={() => setLines((all) => [...all, { key: Date.now(), itemId: "", qty: "" }])} className="inline-flex items-center gap-2 text-sm font-semibold text-brand-700">
            <Plus className="size-4" /> Add another item
          </button>
          <SubmitButton pendingText="Issuing…">Issue to kitchen</SubmitButton>
        </div>
      </Card>
    </form>
  );
}
