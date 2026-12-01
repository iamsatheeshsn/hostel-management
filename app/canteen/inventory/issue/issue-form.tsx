"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowDownToLine, Check, Copy, Plus, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Field, FormAlert, Input, Select } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmButton } from "@/components/ui/confirm";
import { cn, today } from "@/lib/utils";
import { issueStockAction } from "../actions";
import { GENERAL_TONE, mealTone } from "./meal-tone";

type Item = { id: number; name: string; unit: string; category: string; stock: number };
type Line = { key: number; itemId: number | ""; qty: string };
type Meal = { code: string; name: string; time?: string };

/** Quantities without long decimals (lib/inventory's qty() lives in a server file). */
const fmt = (n: number) => {
  const v = Number(n);
  return Number.isInteger(v) ? String(v) : v.toFixed(v < 10 ? 2 : 1).replace(/\.?0+$/, "");
};

const yesterday = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function IssueForm({
  items,
  meals,
  defaultMeal,
  issuedToday = [],
}: {
  items: Item[];
  meals: Meal[];
  defaultMeal: string;
  issuedToday?: { itemId: number; meal: string | null; qty: number }[];
}) {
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

  // Already issued today, per item, so the same thing isn't issued twice by mistake
  const todayByItem = useMemo(() => {
    const m = new Map<number, { total: number; meals: Set<string> }>();
    issuedToday.forEach((t) => {
      const e = m.get(t.itemId) ?? { total: 0, meals: new Set<string>() };
      e.total += t.qty;
      e.meals.add(t.meal ? meals.find((x) => x.code === t.meal)?.name ?? t.meal : "General");
      m.set(t.itemId, e);
    });
    return m;
  }, [issuedToday, meals]);

  const t0 = today();
  const y0 = yesterday();
  const mealName = meal ? meals.find((m) => m.code === meal)?.name ?? meal : "General / whole day";
  const filled = lines.filter((l) => l.itemId && Number(l.qty) > 0);
  const overCount = lines.filter((l) => {
    const it = items.find((i) => i.id === l.itemId);
    return it && Number(l.qty) > it.stock;
  }).length;
  const dupIds = new Set(lines.filter((l, i) => l.itemId && lines.findIndex((x) => x.itemId === l.itemId) !== i).map((l) => l.itemId));

  const mealOptions: Meal[] = [...meals, { code: "", name: "General", time: "Whole day" }];

  return (
    <form action={action} className="min-w-0 space-y-5">
      <input type="hidden" name="lines" value={JSON.stringify(lines.filter((l) => l.itemId).map((l) => ({ itemId: l.itemId, qty: Number(l.qty) })))} />
      <FormAlert state={state} />

      {/* When and for which meal */}
      <Card className="p-4 sm:p-5">
        <fieldset>
          <legend className="text-[13px] font-semibold text-body">For which meal?</legend>
          <p className="text-xs text-muted">Helps compare what was cooked with how many ate.</p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {mealOptions.map((m) => {
              const tone = m.code ? mealTone(m.code) : GENERAL_TONE;
              const on = meal === m.code;
              return (
                <label
                  key={m.code || "general"}
                  className={cn(
                    "relative flex cursor-pointer items-center gap-2.5 rounded-2xl border bg-white px-3 py-2.5 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-300",
                    on ? cn("ring-2", tone.on) : "border-line hover:border-line-strong hover:bg-canvas/50"
                  )}
                >
                  <input type="radio" name="meal_code" value={m.code} checked={on} onChange={() => setMeal(m.code)} className="sr-only" />
                  <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-sm", tone.tile, !on && "opacity-80")}>
                    <tone.icon className="size-[18px]" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-body">{m.name}</span>
                    {m.time && <span className="block truncate text-[11px] text-muted">{m.time}</span>}
                  </span>
                  {on && <Check className="absolute right-2 top-2 size-3.5 text-body" />}
                </label>
              );
            })}
          </div>
        </fieldset>
        <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-line/80 pt-4">
          <Field label="Date" htmlFor="txn_date" className="w-full sm:w-48">
            <Input id="txn_date" name="txn_date" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <div className="flex gap-1.5 pb-1.5">
            {[
              { v: t0, label: "Today" },
              { v: y0, label: "Yesterday" },
            ].map((d) => (
              <button
                key={d.label}
                type="button"
                onClick={() => setDate(d.v)}
                className={cn(
                  "rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition",
                  date === d.v ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-muted ring-line hover:text-body"
                )}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {/* Items */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line px-4 py-4 sm:px-5">
          <div>
            <h2 className="font-semibold text-body">Items taken from the store</h2>
            <p className="text-[13px] text-muted">You can&apos;t issue more than what&apos;s in stock.</p>
          </div>
          <span className="rounded-full bg-canvas px-2.5 py-1 text-xs font-semibold text-muted ring-1 ring-line">
            {lines.length} line{lines.length === 1 ? "" : "s"}
          </span>
        </div>
        <div className="divide-y divide-line">
          {lines.map((l, idx) => {
            const item = items.find((i) => i.id === l.itemId);
            const q = Number(l.qty);
            const over = item && q > item.stock;
            const left = item ? item.stock - (q > 0 ? q : 0) : 0;
            const dup = item && dupIds.has(item.id);
            const prior = item ? todayByItem.get(item.id) : undefined;
            return (
              <div key={l.key} className={cn("px-4 py-4 sm:px-5", over && "bg-rose-50/40")}>
                <div className="flex items-start gap-3">
                  <span className={cn("mt-8 grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold ring-1", item ? "bg-brand-50 text-brand-700 ring-brand-100" : "bg-canvas text-muted ring-line")}>
                    {idx + 1}
                  </span>
                  <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
                    <Field label="Item" htmlFor={`it-${l.key}`}>
                      <Select id={`it-${l.key}`} value={l.itemId} onChange={(e) => setLine(l.key, { itemId: Number(e.target.value) || "" })}>
                        <option value="">Choose item…</option>
                        {groups.map(([cat, list]) => (
                          <optgroup key={cat} label={cat}>
                            {list.map((i) => (
                              <option key={i.id} value={i.id} disabled={i.stock <= 0}>
                                {i.name} · {fmt(i.stock)} {i.unit} left
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Quantity" htmlFor={`q-${l.key}`} error={over ? `Only ${fmt(item!.stock)} ${item!.unit}` : undefined}>
                      <div className="relative">
                        <Input
                          id={`q-${l.key}`}
                          type="number"
                          step="0.001"
                          min="0"
                          inputMode="decimal"
                          value={l.qty}
                          onChange={(e) => setLine(l.key, { qty: e.target.value })}
                          invalid={!!over}
                          className="pr-14 text-right font-semibold tabular-nums"
                        />
                        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-medium text-muted">{item?.unit}</span>
                      </div>
                    </Field>
                  </div>
                  <ConfirmButton
                    onConfirm={() => setLines((all) => (all.length > 1 ? all.filter((x) => x.key !== l.key) : all))}
                    disabled={lines.length < 2}
                    title="Remove this line?"
                    message={item ? `${item.name} won't be issued to the kitchen.` : "This line will be removed."}
                    confirmLabel="Remove line"
                    className="mt-[1.6rem] grid size-11 shrink-0 place-items-center rounded-xl text-muted hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 disabled:hover:bg-transparent"
                    label="Remove line"
                  >
                    <Trash2 className="size-4" />
                  </ConfirmButton>
                </div>

                {item && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5 pl-10 text-[11.5px]">
                    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ring-1", over ? "bg-rose-50 text-rose-700 ring-rose-200" : "bg-emerald-50 text-emerald-700 ring-emerald-200")}>
                      {fmt(item.stock)} {item.unit} in store
                    </span>
                    {q > 0 && !over && (
                      <span className={cn("font-medium", left <= 0 ? "text-saffron-700" : "text-muted")}>
                        → leaves {fmt(left)} {item.unit}
                        {left <= 0 ? " (uses it all)" : ""}
                      </span>
                    )}
                    {dup && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-saffron-50 px-2 py-0.5 font-semibold text-saffron-800 ring-1 ring-saffron-200">
                        <Copy className="size-3" /> Listed twice: combine into one line
                      </span>
                    )}
                    {prior && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 font-medium text-sky-800 ring-1 ring-sky-200">
                        Already issued today: {fmt(prior.total)} {item.unit} ({[...prior.meals].join(", ")})
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="border-t border-line px-4 py-3 sm:px-5">
          <button type="button" onClick={() => setLines((all) => [...all, { key: Date.now(), itemId: "", qty: "" }])} className="inline-flex items-center gap-2 rounded-xl px-1 py-1 text-sm font-semibold text-brand-700 hover:text-brand-800">
            <Plus className="size-4" /> Add another item
          </button>
        </div>

        {/* Running summary */}
        <div className="border-t border-line bg-canvas/60 px-4 py-4 sm:px-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm text-body">
                <span className="font-semibold">
                  {filled.length} item{filled.length === 1 ? "" : "s"}
                </span>{" "}
                for <span className="font-semibold">{mealName}</span> · {date === t0 ? "today" : date === y0 ? "yesterday" : date}
              </p>
              {filled.length > 0 && (
                <p className="mt-1.5 flex flex-wrap gap-1.5">
                  {filled.map((l) => {
                    const it = items.find((i) => i.id === l.itemId);
                    if (!it) return null;
                    const bad = Number(l.qty) > it.stock;
                    return (
                      <span key={l.key} className={cn("rounded-full px-2 py-0.5 text-[11.5px] font-semibold ring-1", bad ? "bg-rose-50 text-rose-700 ring-rose-200" : "bg-white text-body ring-line")}>
                        {it.name} <span className="num">{fmt(Number(l.qty))}</span> {it.unit}
                      </span>
                    );
                  })}
                </p>
              )}
              {overCount > 0 && (
                <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-rose-700">
                  <AlertTriangle className="size-3.5" /> {overCount} line{overCount === 1 ? " asks" : "s ask"} for more than is in stock
                </p>
              )}
            </div>
            <SubmitButton pendingText="Issuing…" size="lg" className="w-full sm:w-auto">
              <ArrowDownToLine className="size-4" /> Issue to kitchen
            </SubmitButton>
          </div>
        </div>
      </Card>
    </form>
  );
}
