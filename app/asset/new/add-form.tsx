"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Boxes, CheckCircle2, PackagePlus, Plus, Tags } from "lucide-react";
import type { LocationOptions } from "@/lib/assets";
import { Card, CardHeader } from "@/components/ui/card";
import { Field, FormAlert, Input, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { buttonClass } from "@/components/ui/button";
import { LocationSelect } from "@/components/assets/location-select";
import { addAssetsAction } from "../actions";

type Type = { id: number; name: string; prefix: string; next_no: number; category: string };

export function AddAssetsForm({ types, categories, locations, defaultLoc }: { types: Type[]; categories: { value: string; label: string }[]; locations: LocationOptions; defaultLoc?: string }) {
  const [state, action] = useActionState(addAssetsAction, null);
  const v = (k: string, d = "") => (state && !state.ok ? state.values?.[k] : undefined) ?? d;
  const [typeId, setTypeId] = useState(v("type_id"));
  const [qty, setQty] = useState(v("qty", "1"));
  const e = state && !state.ok ? state.errors ?? {} : {};
  const type = types.find((t) => String(t.id) === typeId);
  const n = Math.max(1, Math.min(1000, Number(qty) || 1));
  const pad = (x: number) => String(x).padStart(5, "0");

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

  return (
    <form action={action} className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <div className="space-y-6">
        <FormAlert state={state} />
        <Card>
          <CardHeader title="What are you adding?" description="Pick the kind of asset, or create a new kind." />
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label="Kind of asset" htmlFor="type_id" required error={e.type_id} className="sm:col-span-2">
              <Select id="type_id" name="type_id" value={typeId} onChange={(ev) => setTypeId(ev.target.value)} required invalid={!!e.type_id}>
                <option value="">Choose…</option>
                {types.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.prefix})
                  </option>
                ))}
                <option value="new">+ A new kind of asset…</option>
              </Select>
            </Field>
            {typeId === "new" && (
              <>
                <Field label="Name" htmlFor="new_name" required error={e.new_name}>
                  <Input id="new_name" name="new_name" defaultValue={v("new_name")} placeholder="e.g. Study chair" required />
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
                  <Input id="new_prefix" name="new_prefix" defaultValue={v("new_prefix")} placeholder="e.g. CHR" maxLength={5} pattern="[A-Za-z]{2,5}" title="Use 2 to 5 letters, e.g. CHR" className="uppercase" required />
                </Field>
              </>
            )}
            <Field label="How many" htmlFor="qty" required error={e.qty}>
              <Input id="qty" name="qty" type="number" min={1} max={1000} step={1} value={qty} onChange={(ev) => setQty(ev.target.value)} required />
            </Field>
            <Field label="Where are they kept?" htmlFor="loc" required error={e.loc}>
              <LocationSelect options={locations} defaultValue={v("loc", defaultLoc ?? "")} required invalid={!!e.loc} />
            </Field>
          </div>
        </Card>

        <Card>
          <CardHeader title="Purchase details" description="Optional, but useful for audits and warranty claims. Applies to every item added now." />
          <div className="grid gap-4 p-5 sm:grid-cols-2">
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
        </Card>
      </div>

      {/* Preview of the numbers that will be created */}
      <Card className="xl:sticky xl:top-24">
        <CardHeader title="Numbers to be created" description="Every item gets its own number for tracking." />
        <div className="p-5">
          {type ? (
            <>
              <div className="rounded-2xl bg-ink-900 p-5 text-center text-white">
                <p className="text-xs font-semibold uppercase tracking-wider text-white/60">{n === 1 ? "Asset number" : `${n} asset numbers`}</p>
                <p className="mt-2 font-mono text-2xl font-semibold text-saffron-300">
                  {type.prefix}-{pad(type.next_no)}
                </p>
                {n > 1 && (
                  <>
                    <p className="my-1 text-xs text-white/50">to</p>
                    <p className="font-mono text-2xl font-semibold text-saffron-300">
                      {type.prefix}-{pad(type.next_no + n - 1)}
                    </p>
                  </>
                )}
              </div>
              <p className="mt-3 text-center text-xs text-muted">Final numbers are confirmed when you save.</p>
            </>
          ) : typeId === "new" ? (
            <p className="rounded-2xl bg-canvas p-5 text-center text-sm text-muted">Numbers start at 00001 with the prefix you choose.</p>
          ) : (
            <p className="rounded-2xl bg-canvas p-5 text-center text-sm text-muted">Choose the kind of asset to see its numbers.</p>
          )}
          <SubmitButton size="lg" className="mt-5 w-full" pendingText="Adding…">
            <PackagePlus className="size-4" /> {n > 1 ? `Add ${n} assets` : "Add asset"}
          </SubmitButton>
        </div>
      </Card>
    </form>
  );
}
