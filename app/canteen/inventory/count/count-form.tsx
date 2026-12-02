"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowRight, Check, CheckCircle2, ClipboardCheck, Equal, RotateCcw, Search, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/form";
import { Button, LinkButton } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/utils";
import { saveStockCountAction, type CountState } from "../actions";

type Item = { id: number; name: string; unit: string; categoryId: number; category: string; stock: number };

/** Exact quantities (to the 3 decimals stored), so a count can be checked against them. */
const fmt = (n: number) => String(Math.round(Number(n) * 1000) / 1000);
const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmt(Math.abs(n))}`;
const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** Difference of a typed count from system stock: null when blank or not a valid number. */
function diffOf(value: string | undefined, stock: number) {
  if (value === undefined || value.trim() === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return NaN;
  return round3(n - round3(stock));
}

export function CountForm({ items, categories }: { items: Item[]; categories: { id: number; name: string }[] }) {
  const router = useRouter();
  const [state, action] = useActionState<CountState, FormData>(saveStockCountAction, null);
  const [counts, setCounts] = useState<Record<number, string>>({});
  const [note, setNote] = useState("");
  const [cat, setCat] = useState<number | null>(null);
  const [q, setQ] = useState("");
  const [onlyDiff, setOnlyDiff] = useState(false);
  const [shown, setShown] = useState<CountState>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!state) return;
    setShown(state);
    if (state.ok) {
      setCounts({});
      setNote("");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else if ("stale" in state && state.stale) router.refresh();
  }, [state, router]);

  const stats = useMemo(() => {
    let counted = 0, short = 0, over = 0, bad = 0;
    for (const it of items) {
      const d = diffOf(counts[it.id], it.stock);
      if (d === null) continue;
      if (Number.isNaN(d)) bad++;
      else {
        counted++;
        if (d < 0) short++;
        else if (d > 0) over++;
      }
    }
    return { counted, short, over, bad, differ: short + over };
  }, [items, counts]);

  const needle = q.trim().toLowerCase();
  const visible = items.filter((it) => {
    if (cat !== null && it.categoryId !== cat) return false;
    if (needle && !it.name.toLowerCase().includes(needle)) return false;
    if (onlyDiff) {
      const d = diffOf(counts[it.id], it.stock);
      if (d === null || d === 0) return false;
    }
    return true;
  });
  const groups: { name: string; rows: Item[] }[] = [];
  visible.forEach((it) => {
    const g = groups.at(-1);
    if (g && g.name === it.category) g.rows.push(it);
    else groups.push({ name: it.category, rows: [it] });
  });
  const perCat = (id: number) => items.filter((i) => i.categoryId === id).length;
  const countedIn = (id: number | null) => items.filter((i) => (id === null || i.categoryId === id) && (counts[i.id] ?? "").trim() !== "").length;

  const payload = JSON.stringify(
    items.filter((it) => (counts[it.id] ?? "").trim() !== "").map((it) => ({ itemId: it.id, counted: counts[it.id].trim(), seen: it.stock }))
  );
  const set = (id: number, v: string) => setCounts((c) => ({ ...c, [id]: v }));
  const chip = (on: boolean) =>
    cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition", on ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-muted ring-line hover:text-body");

  // Enter moves to the next count box instead of saving the whole sheet
  const nextOnEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const boxes = [...(listRef.current?.querySelectorAll<HTMLInputElement>("input[data-count]") ?? [])];
    const i = boxes.indexOf(e.currentTarget);
    if (i >= 0 && boxes[i + 1]) boxes[i + 1].focus();
    else e.currentTarget.blur();
  };

  if (shown?.ok) return <CountResult result={shown} onAgain={() => setShown(null)} />;

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="counts" value={payload} />

      {shown && !shown.ok && shown.message && (
        <div role="alert" className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <p className="min-w-0 flex-1">{shown.message}</p>
          <button type="button" onClick={() => setShown(null)} aria-label="Dismiss" className="shrink-0 rounded-lg p-0.5 hover:bg-rose-100">
            <X className="size-4" />
          </button>
        </div>
      )}

      <Card className="overflow-hidden">
        {/* Filters */}
        <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
            <button type="button" onClick={() => setCat(null)} className={chip(cat === null)}>
              All <span className="opacity-60">{items.length}</span>
            </button>
            <button type="button" onClick={() => setOnlyDiff((v) => !v)} className={cn(chip(onlyDiff), !onlyDiff && stats.differ > 0 && "text-rose-700 ring-rose-200")}>
              <AlertTriangle className="size-3.5" /> Differences only <span className="opacity-60">{stats.differ}</span>
            </button>
            <span className="mx-1 w-px shrink-0 bg-line" aria-hidden />
            {categories.map((c) => {
              const done = countedIn(c.id);
              return (
                <button key={c.id} type="button" onClick={() => setCat(cat === c.id ? null : c.id)} className={chip(cat === c.id)}>
                  {c.name}{" "}
                  <span className="opacity-60">
                    {done ? `${done}/` : ""}
                    {perCat(c.id)}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="relative w-full shrink-0 lg:w-64">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
              placeholder="Search items…"
              aria-label="Search items"
              className="h-10 w-full rounded-xl border border-line-strong bg-white pl-10 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100"
            />
          </div>
        </div>

        {/* Column heads (larger screens) */}
        <div className="hidden grid-cols-[minmax(0,1fr)_8rem_11rem_8.5rem] gap-4 border-b border-brand-100 bg-gradient-to-b from-brand-50/90 to-brand-50/40 px-5 py-3 text-[11px] font-bold uppercase tracking-wider text-brand-800/70 md:grid">
          <span>Item</span>
          <span className="text-right">System stock</span>
          <span>Counted</span>
          <span className="text-right">Difference</span>
        </div>

        <div ref={listRef}>
          {groups.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-muted">{onlyDiff ? "No differences yet. Counted items that differ from the system show here." : "No items match."}</p>
          ) : (
            groups.map((g) => (
              <section key={g.name}>
                <div className="flex items-center justify-between gap-3 border-b border-line/80 bg-canvas/70 px-4 py-2 sm:px-5">
                  <p className="text-xs font-bold text-body">{g.name}</p>
                  <p className="text-[11px] text-muted">
                    {g.rows.filter((r) => (counts[r.id] ?? "").trim() !== "").length} of {g.rows.length} counted
                  </p>
                </div>
                <ul className="divide-y divide-line/70">
                  {g.rows.map((it) => {
                    const value = counts[it.id] ?? "";
                    const d = diffOf(value, it.stock);
                    const invalid = d !== null && Number.isNaN(d);
                    return (
                      <li
                        key={it.id}
                        className={cn(
                          "grid grid-cols-[minmax(0,1fr)_9rem] items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-5 md:grid-cols-[minmax(0,1fr)_8rem_11rem_8.5rem] md:gap-4",
                          d !== null && !invalid && d < 0 && "bg-rose-50/40",
                          d !== null && !invalid && d > 0 && "bg-emerald-50/40"
                        )}
                      >
                        <div className="min-w-0">
                          <Link href={`/canteen/inventory/items/${it.id}`} className="block truncate font-semibold text-body hover:text-brand-700">
                            {it.name}
                          </Link>
                          <p className="truncate text-xs text-muted">Counted in {it.unit}</p>
                        </div>
                        <p className="text-right">
                          <span className="mr-1 text-[11px] text-muted md:hidden">System</span>
                          <span className={cn("num text-lg font-semibold", it.stock < 0 ? "text-rose-600" : "text-ink-900")}>{fmt(it.stock)}</span>
                          <span className="ml-1 text-xs text-muted">{it.unit}</span>
                        </p>
                        <div className="flex items-center gap-1.5">
                          <Input
                            data-count
                            type="number"
                            inputMode="decimal"
                            step="any"
                            min="0"
                            value={value}
                            onChange={(e) => set(it.id, e.target.value)}
                            onKeyDown={nextOnEnter}
                            placeholder="Not counted"
                            aria-label={`Counted ${it.name} in ${it.unit}`}
                            invalid={invalid}
                            className="h-10 min-w-0 flex-1 text-right"
                          />
                          <button
                            type="button"
                            onClick={() => set(it.id, fmt(Math.max(0, it.stock)))}
                            title="Same as system stock"
                            aria-label={`${it.name}: same as system stock`}
                            className="grid size-10 shrink-0 place-items-center rounded-xl text-muted ring-1 ring-line transition hover:bg-canvas hover:text-body"
                          >
                            <Equal className="size-4" />
                          </button>
                        </div>
                        <p className="text-right text-sm">
                          {d === null ? (
                            <span className="text-xs text-muted">—</span>
                          ) : invalid ? (
                            <span className="text-xs font-semibold text-rose-600">Enter 0 or more</span>
                          ) : d === 0 ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted">
                              <Check className="size-3.5" /> Matches
                            </span>
                          ) : (
                            <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ring-1", d < 0 ? "bg-rose-50 text-rose-700 ring-rose-200" : "bg-emerald-50 text-emerald-700 ring-emerald-200")}>
                              <span className="num">{signed(d)}</span> {it.unit}
                              <span className="font-semibold opacity-75">{d < 0 ? "short" : "over"}</span>
                            </span>
                          )}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          )}
        </div>

        {/* Summary and save */}
        <div className="border-t border-line bg-canvas/60 px-4 py-4 sm:px-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0 space-y-2">
              <p className="text-sm text-body">
                <span className="font-semibold">
                  {stats.counted} of {items.length}
                </span>{" "}
                items counted
                {stats.counted > 0 && (
                  <>
                    {" · "}
                    {stats.differ === 0 ? (
                      <span className="font-semibold text-emerald-700">all match the system</span>
                    ) : (
                      <span className="font-semibold text-ink-900">
                        {stats.differ} differ{stats.differ === 1 ? "s" : ""}
                      </span>
                    )}
                  </>
                )}
              </p>
              {stats.differ > 0 && (
                <p className="flex flex-wrap gap-1.5 text-[11.5px]">
                  {stats.short > 0 && <span className="rounded-full bg-rose-50 px-2 py-0.5 font-semibold text-rose-700 ring-1 ring-rose-200">{stats.short} short</span>}
                  {stats.over > 0 && <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 ring-1 ring-emerald-200">{stats.over} over</span>}
                  <span className="text-muted">Saving sets these items to the counted quantity.</span>
                </p>
              )}
              {stats.bad > 0 && (
                <p className="flex items-center gap-1.5 text-xs font-semibold text-rose-700">
                  <AlertTriangle className="size-3.5" /> {stats.bad} count{stats.bad === 1 ? " is" : "s are"} not a valid quantity
                </p>
              )}
            </div>
            <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-end lg:w-auto">
              <label className="block min-w-0 flex-1 lg:w-72">
                <span className="mb-1 block text-xs font-semibold text-muted">Note (optional)</span>
                <Input name="note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="e.g. Monthly count 30 Nov" className="h-11" onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} />
              </label>
              {stats.counted > 0 && (
                <Button type="button" variant="ghost" size="lg" onClick={() => setCounts({})} className="hidden sm:inline-flex">
                  <RotateCcw className="size-4" /> Clear
                </Button>
              )}
              <SubmitButton pendingText="Saving…" size="lg" className="w-full sm:w-auto" disabled={stats.counted === 0 || stats.bad > 0}>
                <ClipboardCheck className="size-4" /> Save count
              </SubmitButton>
            </div>
          </div>
        </div>
      </Card>
    </form>
  );
}

function CountResult({ result, onAgain }: { result: Extract<CountState, { ok: true }>; onAgain: () => void }) {
  const { changes, counted } = result;
  return (
    <Card className="overflow-hidden">
      <div className="flex items-start gap-3 border-b border-line/80 bg-gradient-to-r from-emerald-50/80 via-white to-white px-5 py-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-emerald-500 text-white shadow-md shadow-emerald-500/30">
          <CheckCircle2 className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="font-semibold text-ink-900">Stock count saved</p>
          <p className="text-sm text-muted">
            {counted} item{counted === 1 ? "" : "s"} counted · {changes.length ? `${changes.length} adjusted` : "no differences"}
            {result.note ? ` · “${result.note}”` : ""}
          </p>
        </div>
      </div>
      {changes.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-muted">Every counted item matched the system stock, so nothing was changed.</p>
      ) : (
        <ul className="divide-y divide-line/70">
          {changes.map((c) => {
            const d = round3(c.to - c.from);
            return (
              <li key={c.itemId} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3">
                <Link href={`/canteen/inventory/items/${c.itemId}`} className="min-w-0 flex-1 truncate font-semibold text-body hover:text-brand-700">
                  {c.name}
                </Link>
                <span className="flex items-center gap-1.5 text-sm">
                  <span className="num text-muted line-through decoration-line-strong">{fmt(c.from)}</span>
                  <ArrowRight className="size-3.5 text-muted" />
                  <span className="num font-semibold text-ink-900">{fmt(c.to)}</span>
                  <span className="text-xs text-muted">{c.unit}</span>
                </span>
                <span className={cn("rounded-full px-2 py-0.5 text-[11.5px] font-bold ring-1", d < 0 ? "bg-rose-50 text-rose-700 ring-rose-200" : "bg-emerald-50 text-emerald-700 ring-emerald-200")}>
                  <span className="num">{signed(d)}</span> {c.unit}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex flex-col gap-2 border-t border-line bg-canvas/60 px-5 py-4 sm:flex-row sm:justify-end">
        <Button type="button" variant="secondary" onClick={onAgain}>
          <RotateCcw className="size-4" /> Start another count
        </Button>
        <LinkButton href="/canteen/inventory">
          Back to stock <ArrowRight className="size-4" />
        </LinkButton>
      </div>
    </Card>
  );
}
