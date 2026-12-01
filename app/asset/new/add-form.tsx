"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ArrowRight, Boxes, Check, CheckCircle2, MapPin, Minus, PackagePlus, Plus, Receipt, Search, Sparkles, Tags } from "lucide-react";
import type { LocationOptions } from "@/lib/assets";
import { Card } from "@/components/ui/card";
import { Field, FormAlert, Input, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { buttonClass } from "@/components/ui/button";
import { LocationSelect } from "@/components/assets/location-select";
import { cn } from "@/lib/utils";
import { categoryStyle, tagNo } from "../setup/category-style";
import { addAssetsAction } from "../actions";

type Type = { id: number; name: string; prefix: string; next_no: number; category: string };

/** Quantities one tap away. */
const QUICK = [1, 5, 10, 25, 50, 100];

/** Numbered card for each step; the number turns into a tick once the step is filled in. */
function Step({
  n,
  title,
  sub,
  done,
  aside,
  children,
}: {
  n: number;
  title: string;
  sub?: string;
  done?: boolean;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Card className="overflow-hidden">
      <div className="flex items-start justify-between gap-3 border-b border-line/80 bg-gradient-to-r from-brand-50/80 via-white to-saffron-50/50 px-4 py-3.5 sm:px-5">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className={cn(
              "grid size-7 shrink-0 place-items-center rounded-full text-[13px] font-bold transition",
              done ? "bg-gradient-to-br from-brand-400 to-brand-600 text-white shadow-md shadow-brand-500/30" : "bg-white text-muted ring-1 ring-line-strong"
            )}
          >
            {done ? <Check className="size-4" /> : n}
          </span>
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold leading-tight text-ink-900">{title}</h2>
            {sub && <p className="mt-0.5 text-[13px] text-muted">{sub}</p>}
          </div>
        </div>
        {aside && <div className="shrink-0">{aside}</div>}
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </Card>
  );
}

/** Readable name of a location key ("store", "place-3", "room-12"). */
function locName(key: string, options: LocationOptions) {
  if (!key) return "";
  if (key === "store") return "In store";
  const [kind, id] = key.split("-");
  if (kind === "place") return options.places.find((p) => String(p.id) === id)?.name ?? "";
  for (const b of options.blocks) {
    const r = b.rooms.find((x) => String(x.id) === id);
    if (r) return `Room ${r.room_number} · ${b.name}`;
  }
  return "";
}

/** A small dark tag like the printed label's number. */
function NumberTag({ children, faded }: { children: React.ReactNode; faded?: boolean }) {
  return (
    <span className={cn("inline-flex items-center rounded-lg px-2.5 py-1 font-mono text-[12.5px] font-semibold", faded ? "bg-ink-900/5 text-muted" : "bg-ink-900 text-saffron-300 shadow-sm")}>
      {children}
    </span>
  );
}

export function AddAssetsForm({ types, categories, locations, defaultLoc }: { types: Type[]; categories: { value: string; label: string }[]; locations: LocationOptions; defaultLoc?: string }) {
  const [state, action] = useActionState(addAssetsAction, null);
  const v = (k: string, d = "") => (state && !state.ok ? state.values?.[k] : undefined) ?? d;
  const [typeId, setTypeId] = useState(v("type_id"));
  const [qty, setQty] = useState(v("qty", "1"));
  const [loc, setLoc] = useState(v("loc", defaultLoc ?? ""));
  const [newName, setNewName] = useState(v("new_name"));
  const [newPrefix, setNewPrefix] = useState(v("new_prefix"));
  const [find, setFind] = useState("");
  const [hasDetails, setHasDetails] = useState(() => ["purchase_date", "cost", "supplier", "warranty_until", "notes"].some((k) => v(k).trim() !== ""));
  const e = state && !state.ok ? state.errors ?? {} : {};
  const type = types.find((t) => String(t.id) === typeId);
  const n = Math.max(1, Math.min(1000, Number(qty) || 1));
  const qtyOk = Number.isInteger(Number(qty)) && Number(qty) >= 1 && Number(qty) <= 1000;

  if (state?.ok) {
    const first = state.values?.firstId;
    return (
      <Card className="overflow-hidden">
        <div className="flex flex-col items-center px-6 py-12 text-center">
          <span className="grid size-16 place-items-center rounded-3xl bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-lg shadow-emerald-500/30">
            <CheckCircle2 className="size-8" />
          </span>
          <p className="mt-5 font-display text-2xl font-semibold text-ink-900">{state.message}</p>
          <p className="mt-1 text-sm text-muted">Each one has its own number. Print tag labels to stick on them.</p>
          {state.values?.first && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <NumberTag>{state.values.first}</NumberTag>
              {state.values.last && state.values.last !== state.values.first && (
                <>
                  <ArrowRight className="size-4 text-muted" />
                  <NumberTag>{state.values.last}</NumberTag>
                </>
              )}
            </div>
          )}
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link href={`/asset/labels?first=${first}&last=${encodeURIComponent(state.values?.last ?? "")}`} className={buttonClass("primary")}>
              <Tags className="size-4" /> Print labels
            </Link>
            <Link href="/asset/items" className={buttonClass("secondary")}>
              <Boxes className="size-4" /> Asset register
            </Link>
            <a href="/asset/new" className={buttonClass("ghost")}>
              <Plus className="size-4" /> Add more
            </a>
          </div>
        </div>
      </Card>
    );
  }

  // ---- Step 1: kinds grouped by category, filtered by the search box ----
  const q = find.trim().toLowerCase();
  const visible = types.filter((t) => !q || String(t.id) === typeId || t.name.toLowerCase().includes(q) || t.prefix.toLowerCase().includes(q));
  const catLabel = (c: string) => categories.find((x) => x.value === c)?.label ?? c;
  const order = [...categories.map((c) => c.value), ...types.map((t) => t.category)];
  const groups = [...new Set(order)].map((c) => ({ cat: c, list: visible.filter((t) => t.category === c) })).filter((g) => g.list.length > 0);
  const isNew = typeId === "new";
  const newPrefixOk = /^[A-Za-z]{2,5}$/.test(newPrefix);
  const step1Done = !!type || (isNew && newName.trim().length >= 2 && newPrefixOk);

  // ---- Numbers that will be created ----
  const prefix = type ? type.prefix : isNew && newPrefixOk ? newPrefix.toUpperCase() : "";
  const start = type ? type.next_no : 1;
  const shown = n <= 6 ? Array.from({ length: n }, (_, i) => i) : [0, 1, 2];
  const placeName = locName(loc, locations);
  const kindName = type ? type.name : isNew ? newName.trim() || "New kind" : "";

  const tile = (on: boolean) =>
    cn(
      "flex cursor-pointer items-center gap-2.5 rounded-2xl px-3 py-2.5 text-left transition active:scale-[0.98]",
      on ? "bg-brand-50 ring-2 ring-brand-500" : "bg-white ring-1 ring-line hover:ring-brand-300"
    );

  return (
    <form action={action} className="space-y-5">
      <FormAlert state={state} />

      {/* 1. What */}
      <Step
        n={1}
        title="What are you adding?"
        sub="Pick the kind of asset, or create a new kind."
        done={step1Done}
        aside={kindName ? <span className="hidden max-w-[12rem] truncate rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-brand-700 ring-1 ring-brand-200 sm:inline-block">{kindName}</span> : undefined}
      >
        <Field label="Kind of asset" required error={e.type_id}>
          {types.length > 8 && (
            <div className="relative mb-3 max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-300" aria-hidden />
              <Input
                type="search"
                value={find}
                onChange={(ev) => setFind(ev.target.value)}
                onKeyDown={(ev) => ev.key === "Enter" && ev.preventDefault()}
                placeholder="Find a kind, e.g. fan or CHR"
                aria-label="Find a kind of asset"
                className="h-10 pl-9"
              />
            </div>
          )}
          <div role="radiogroup" aria-label="Kind of asset" className="space-y-4">
            {groups.map(({ cat, list }) => {
              const { icon: Icon, cls } = categoryStyle(cat);
              return (
                <div key={cat}>
                  <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                    <Icon className="size-3.5" /> {catLabel(cat)}
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                    {list.map((t) => {
                      const on = typeId === String(t.id);
                      return (
                        <label key={t.id} className={tile(on)}>
                          <input type="radio" name="type_id" value={t.id} checked={on} onChange={() => setTypeId(String(t.id))} required className="sr-only" />
                          <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", on ? "bg-brand-600 text-white" : cls)}>
                            <Icon className="size-[18px]" />
                          </span>
                          <span className="min-w-0">
                            <span className={cn("block truncate text-[13px] font-semibold", on ? "text-brand-800" : "text-body")}>{t.name}</span>
                            <span className="block truncate font-mono text-[11px] text-muted">
                              {t.prefix} · next {String(t.next_no).padStart(5, "0")}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            {q && groups.length === 0 && <p className="rounded-2xl bg-canvas px-4 py-3 text-sm text-muted">No kind matches &ldquo;{find.trim()}&rdquo;. Create it as a new kind below.</p>}
            <label
              className={cn(
                "flex cursor-pointer items-center gap-2.5 rounded-2xl border-2 border-dashed px-3 py-2.5 transition active:scale-[0.99]",
                isNew ? "border-brand-500 bg-brand-50" : "border-line-strong hover:border-brand-300"
              )}
            >
              <input type="radio" name="type_id" value="new" checked={isNew} onChange={() => setTypeId("new")} required className="sr-only" />
              <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", isNew ? "bg-brand-600 text-white" : "bg-canvas text-muted")}>
                <Sparkles className="size-[18px]" />
              </span>
              <span className="min-w-0">
                <span className={cn("block text-[13px] font-semibold", isNew ? "text-brand-800" : "text-body")}>A new kind of asset…</span>
                <span className="block text-[11.5px] text-muted">Not in the list? Name it and choose its number prefix.</span>
              </span>
            </label>
          </div>
        </Field>

        {isNew && (
          <div className="mt-4 grid gap-4 rounded-2xl bg-brand-50/50 p-4 ring-1 ring-brand-100 sm:grid-cols-2">
            <Field label="Name" htmlFor="new_name" required error={e.new_name}>
              <Input id="new_name" name="new_name" value={newName} onChange={(ev) => setNewName(ev.target.value)} placeholder="e.g. Study chair" required />
            </Field>
            <Field label="Category" htmlFor="new_category" required error={e.new_category}>
              <Select id="new_category" name="new_category" defaultValue={v("new_category")} required>
                <option value="">Choose…</option>
                {categories.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Number prefix" htmlFor="new_prefix" required error={e.new_prefix} hint="2–5 capital letters. Numbers will look like CHR-00001." className="sm:col-span-2">
              <Input
                id="new_prefix"
                name="new_prefix"
                value={newPrefix}
                onChange={(ev) => setNewPrefix(ev.target.value)}
                placeholder="e.g. CHR"
                maxLength={5}
                pattern="[A-Za-z]{2,5}"
                title="Use 2 to 5 letters, e.g. CHR"
                className="max-w-[12rem] font-mono uppercase"
                required
              />
            </Field>
          </div>
        )}
      </Step>

      {/* 2. Where */}
      <Step n={2} title="Where are they kept?" sub="A room, a shared place, or the store." done={!!loc} aside={placeName ? <MapPin className="mt-1 size-4 text-brand-600" /> : undefined}>
        <Field label="Location" htmlFor="loc" required error={e.loc} hint="All items added now go to this location. You can move them later." className="max-w-xl">
          <div onChange={(ev) => ev.target instanceof HTMLSelectElement && setLoc(ev.target.value)}>
            <LocationSelect options={locations} defaultValue={v("loc", defaultLoc ?? "")} required invalid={!!e.loc} />
          </div>
        </Field>
      </Step>

      {/* 3. Purchase details */}
      <Step
        n={3}
        title="Purchase details"
        sub="Useful for audits and warranty claims. Applies to every item added now."
        done={hasDetails}
        aside={<span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-muted ring-1 ring-line">Optional</span>}
      >
        <div
          className="grid gap-4 sm:grid-cols-2"
          onChange={(ev) => setHasDetails(Array.from(ev.currentTarget.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea")).some((el) => el.value.trim() !== ""))}
        >
          <Field label="Purchase date" htmlFor="purchase_date" error={e.purchase_date}>
            <Input id="purchase_date" name="purchase_date" type="date" defaultValue={v("purchase_date")} />
          </Field>
          <Field label="Cost per item (₹)" htmlFor="cost" error={e.cost}>
            <Input id="cost" name="cost" type="number" min={0} step="0.01" inputMode="decimal" defaultValue={v("cost")} placeholder="e.g. 1250" />
          </Field>
          <Field label="Supplier" htmlFor="supplier">
            <Input id="supplier" name="supplier" defaultValue={v("supplier")} placeholder="e.g. Kerala Furnitures" />
          </Field>
          <Field label="Warranty until" htmlFor="warranty_until" error={e.warranty_until}>
            <Input id="warranty_until" name="warranty_until" type="date" defaultValue={v("warranty_until")} />
          </Field>
          <Field label="Notes" htmlFor="notes" className="sm:col-span-2">
            <Textarea id="notes" name="notes" rows={2} defaultValue={v("notes")} placeholder="e.g. Bill no. 2381, steel frame" maxLength={255} />
          </Field>
        </div>
      </Step>

      {/* 4. How many */}
      <Step n={4} title="How many?" sub="Each item gets its own number for tracking." done={qtyOk}>
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div>
            <Field label="Number of items" htmlFor="qty" required error={e.qty}>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setQty(String(Math.max(1, n - 1)))}
                  disabled={n <= 1}
                  className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-body ring-1 ring-line-strong transition hover:text-brand-700 hover:ring-brand-300 disabled:opacity-40"
                  aria-label="One less"
                >
                  <Minus className="size-4" />
                </button>
                <Input
                  id="qty"
                  name="qty"
                  type="number"
                  min={1}
                  max={1000}
                  step={1}
                  value={qty}
                  onChange={(ev) => setQty(ev.target.value)}
                  required
                  invalid={!!e.qty}
                  className="num w-28 text-center text-lg font-semibold"
                />
                <button
                  type="button"
                  onClick={() => setQty(String(Math.min(1000, n + 1)))}
                  disabled={n >= 1000}
                  className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-body ring-1 ring-line-strong transition hover:text-brand-700 hover:ring-brand-300 disabled:opacity-40"
                  aria-label="One more"
                >
                  <Plus className="size-4" />
                </button>
              </div>
            </Field>
            <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Quick amounts">
              {QUICK.map((x) => (
                <button
                  key={x}
                  type="button"
                  onClick={() => setQty(String(x))}
                  className={cn(
                    "num rounded-full px-3 py-1 text-xs font-semibold transition",
                    qty === String(x) ? "bg-ink-900 text-white" : "bg-canvas text-body ring-1 ring-line hover:ring-brand-300"
                  )}
                >
                  {x}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted">Up to 1000 at a time.</p>
          </div>

          {/* Preview of the numbers that will be created */}
          <div className="rounded-2xl bg-ink-900 p-4 text-white">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-white/60">{n === 1 ? "Asset number" : `${n} asset numbers`}</p>
            {prefix ? (
              <>
                <p className="mt-1.5 flex flex-wrap items-center gap-x-2 font-mono text-lg font-semibold text-saffron-300 sm:text-xl">
                  <span>{tagNo(prefix, start)}</span>
                  {n > 1 && (
                    <>
                      <ArrowRight className="size-4 text-white/40" />
                      <span>{tagNo(prefix, start + n - 1)}</span>
                    </>
                  )}
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {shown.map((i) => (
                    <span key={i} className="rounded-md bg-white/10 px-2 py-0.5 font-mono text-[11.5px] text-white/85 ring-1 ring-white/10">
                      {tagNo(prefix, start + i)}
                    </span>
                  ))}
                  {n > 6 && (
                    <>
                      <span className="px-1 py-0.5 text-[11.5px] text-white/50">+{n - 4} more</span>
                      <span className="rounded-md bg-white/10 px-2 py-0.5 font-mono text-[11.5px] text-white/85 ring-1 ring-white/10">{tagNo(prefix, start + n - 1)}</span>
                    </>
                  )}
                </div>
                <p className="mt-3 text-[11.5px] text-white/50">{isNew ? "A new kind starts at 00001." : "Final numbers are confirmed when you save."}</p>
              </>
            ) : (
              <p className="mt-2 text-sm text-white/60">{isNew ? "Type the number prefix to see the numbers." : "Choose the kind of asset to see its numbers."}</p>
            )}
          </div>
        </div>
      </Step>

      {/* Summary + save */}
      <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white/90 p-3 shadow-pop backdrop-blur">
        <div className="flex min-w-0 items-center gap-3 pl-1">
          <span className="hidden size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100 sm:grid">
            <Receipt className="size-[18px]" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold leading-tight text-ink-900">
              {kindName ? (
                <>
                  <span className="num">{n}</span> × {kindName}
                </>
              ) : (
                "Choose what you are adding"
              )}
            </p>
            <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
              {placeName ? <span className="truncate">to {placeName}</span> : <span className="font-semibold text-amber-700">Location not chosen</span>}
              {prefix && (
                <>
                  <span aria-hidden>·</span>
                  <span className="font-mono">
                    {tagNo(prefix, start)}
                    {n > 1 && ` – ${tagNo(prefix, start + n - 1)}`}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>
        <div className="ml-auto flex gap-2">
          <Link href="/asset" className={buttonClass("ghost")}>
            Cancel
          </Link>
          <SubmitButton pendingText="Adding…">
            <PackagePlus className="size-4" /> {n > 1 ? `Add ${n} assets` : "Add asset"}
          </SubmitButton>
        </div>
      </div>
    </form>
  );
}
