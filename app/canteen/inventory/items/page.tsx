import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, Boxes, Leaf, Package, Phone, Search, Store, Tags } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { query } from "@/lib/db";
import { categories, money, qty, stockLevels, stockStatus } from "@/lib/inventory";
import { cn, formatDate } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { Avatar, EmptyState } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { InventoryHeader } from "../inventory-tabs";
import { ItemButton, SupplierButton } from "./item-forms";
import { masterOptions } from "@/lib/masters";
import { paginateArray } from "@/lib/paging";
import { Pagination } from "@/components/ui/pagination";
import { perms } from "@/lib/rbac";
import { agoText, CAT_DOT, LevelBar, TONE } from "./ui";

export const metadata: Metadata = { title: "Items & suppliers" };

type Show = "perishable" | "inactive";

export default async function ItemsPage({ searchParams }: { searchParams: Promise<{ items?: string; suppliers?: string; cat?: string; q?: string; show?: string }> }) {
  const sp = await searchParams;
  await requirePage("inventory");
  const may = await perms("inventory");
  const [allItems, cats, units, allSuppliers] = await Promise.all([
    stockLevels({ activeOnly: false }),
    categories(true),
    masterOptions("unit"),
    query<{ id: number; name: string; contact_person: string | null; phone: string | null; gstin: string | null; address: string | null; spend: number; purchases: number; last_bought: string | null }>(
      `SELECT s.id, s.name, s.contact_person, s.phone, s.gstin, s.address,
              COALESCE(SUM(p.total_amount), 0) AS spend, COUNT(p.id) AS purchases, MAX(p.purchase_date) AS last_bought
         FROM suppliers s LEFT JOIN purchases p ON p.supplier_id = s.id GROUP BY s.id ORDER BY s.name`
    ),
  ]);

  // Filters (all in memory: the item list is small)
  const catId = Number(sp.cat) || undefined;
  const q = (sp.q ?? "").trim();
  const show: Show | undefined = sp.show === "perishable" || sp.show === "inactive" ? sp.show : undefined;
  const needle = q.toLowerCase();
  const filtered = allItems.filter(
    (i) =>
      (!catId || i.category_id === catId) &&
      (!needle || i.name.toLowerCase().includes(needle)) &&
      (show === "perishable" ? !!i.perishable && !!i.is_active : show === "inactive" ? !i.is_active : true)
  );
  const itemsP = paginateArray(filtered, sp.items, 20);
  const suppliersP = paginateArray(allSuppliers, sp.suppliers, 10);
  const items = itemsP.rows;
  const suppliers = suppliersP.rows;

  // Summary
  const active = allItems.filter((i) => i.is_active);
  const inactiveCount = allItems.length - active.length;
  const perishableCount = active.filter((i) => i.perishable).length;
  const belowMin = active.filter((i) => stockStatus(i) !== "ok").length;
  const catCount = (id: number) => allItems.filter((i) => i.category_id === id).length;
  const usedCats = cats.filter((c) => catCount(c.id) > 0);
  const shownCats = cats.filter((c) => c.is_active || catCount(c.id) > 0);
  const dot = (id: number) => CAT_DOT[Math.max(0, cats.findIndex((c) => c.id === id)) % CAT_DOT.length];
  const totalSpend = allSuppliers.reduce((a, s) => a + Number(s.spend), 0);

  const link = (o: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    Object.entries({ cat: catId, q, show, suppliers: sp.suppliers, ...o }).forEach(([k, v]) => v && p.set(k, String(v)));
    return `/canteen/inventory/items${p.size ? `?${p}` : ""}`;
  };
  const chip = (on: boolean) =>
    cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition", on ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-muted ring-line hover:text-body");
  const filtering = !!(catId || q || show);
  const catName = catId ? cats.find((c) => c.id === catId)?.name : undefined;

  return (
    <>
      <InventoryHeader active="items" title="Items & suppliers" description="The list of things the canteen buys, their units and minimum levels, and the shops it buys from." />

      {/* Summary */}
      <Card className="mb-6 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[13px] font-semibold text-muted">Item list</p>
            <p className="mt-0.5 font-display text-2xl font-semibold text-ink-900">
              <span className="num">{active.length}</span> item{active.length === 1 ? "" : "s"} in use
              {inactiveCount > 0 && <span className="text-base font-medium text-muted"> · {inactiveCount} switched off</span>}
            </p>
          </div>
          <span className="grid size-11 place-items-center rounded-2xl bg-gradient-to-br from-brand-400 to-brand-600 text-white shadow-lg shadow-brand-500/30">
            <Boxes className="size-5" />
          </span>
        </div>
        {allItems.length > 0 && (
          <>
            <div className="mt-4 flex h-3 gap-0.5 overflow-hidden rounded-full bg-canvas">
              {usedCats.map((c) => (
                <span key={c.id} title={`${c.name}: ${catCount(c.id)}`} className={dot(c.id)} style={{ width: `${(catCount(c.id) / allItems.length) * 100}%` }} />
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
              {usedCats.map((c) => (
                <Link key={c.id} href={link({ cat: c.id, items: undefined })} className="group inline-flex items-center gap-1.5 text-xs">
                  <span className={cn("size-2.5 rounded-full", dot(c.id))} />
                  <span className="font-semibold text-body group-hover:text-brand-700">{c.name}</span>
                  <span className="num text-muted">{catCount(c.id)}</span>
                </Link>
              ))}
            </div>
          </>
        )}
        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-line/80 pt-4 md:grid-cols-4">
          {[
            { icon: Tags, value: usedCats.length, label: `categor${usedCats.length === 1 ? "y" : "ies"} in use`, cls: "bg-violet-50 text-violet-700 ring-violet-100", href: undefined },
            { icon: Leaf, value: perishableCount, label: "perishable", cls: "bg-sky-50 text-sky-700 ring-sky-100", href: link({ show: "perishable", cat: undefined, items: undefined }) },
            {
              icon: AlertTriangle,
              value: belowMin,
              label: "at or below minimum",
              cls: belowMin ? "bg-rose-50 text-rose-700 ring-rose-100" : "bg-emerald-50 text-emerald-700 ring-emerald-100",
              href: "/canteen/inventory?low=1",
            },
            { icon: Store, value: allSuppliers.length, label: `supplier${allSuppliers.length === 1 ? "" : "s"} · ${money(totalSpend)}`, cls: "bg-saffron-50 text-saffron-700 ring-saffron-100", href: undefined },
          ].map((s) => {
            const body = (
              <>
                <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl ring-1", s.cls)}>
                  <s.icon className="size-[18px]" />
                </span>
                <span className="min-w-0">
                  <span className="num block truncate text-lg font-semibold text-ink-900 group-hover:text-brand-700">{s.value}</span>
                  <span className="block truncate text-xs text-muted">{s.label}</span>
                </span>
              </>
            );
            return s.href ? (
              <Link key={s.label} href={s.href} className="group flex min-w-0 items-center gap-3">
                {body}
              </Link>
            ) : (
              <div key={s.label} className="flex min-w-0 items-center gap-3">
                {body}
              </div>
            );
          })}
        </div>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        {/* Items */}
        <Card className="min-w-0 overflow-hidden">
          <CardHeader title="Items" description={`${active.length} active · ${allItems.length} in all`} action={may.add && <ItemButton categories={cats} units={units} />} />
          <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
              <Link href={link({ cat: undefined, show: undefined, items: undefined })} className={chip(!catId && !show)}>
                All <span className="opacity-60">{allItems.length}</span>
              </Link>
              {perishableCount > 0 && (
                <Link href={link({ show: show === "perishable" ? undefined : "perishable", items: undefined })} className={chip(show === "perishable")}>
                  <Leaf className="size-3.5" /> Perishable <span className="opacity-60">{perishableCount}</span>
                </Link>
              )}
              {inactiveCount > 0 && (
                <Link href={link({ show: show === "inactive" ? undefined : "inactive", items: undefined })} className={chip(show === "inactive")}>
                  Switched off <span className="opacity-60">{inactiveCount}</span>
                </Link>
              )}
              <span className="mx-1 w-px shrink-0 bg-line" aria-hidden />
              {shownCats.map((c) => (
                <Link key={c.id} href={link({ cat: catId === c.id ? undefined : c.id, items: undefined })} className={chip(catId === c.id)}>
                  <span className={cn("size-2 rounded-full", dot(c.id))} />
                  {c.name} <span className="opacity-60">{catCount(c.id)}</span>
                </Link>
              ))}
            </div>
            <form className="relative w-full shrink-0 lg:w-56" action="/canteen/inventory/items">
              {catId && <input type="hidden" name="cat" value={catId} />}
              {show && <input type="hidden" name="show" value={show} />}
              {sp.suppliers && <input type="hidden" name="suppliers" value={sp.suppliers} />}
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
              <input name="q" defaultValue={q} placeholder="Search items…" className="h-10 w-full rounded-xl border border-line-strong bg-white pl-10 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100" />
            </form>
          </div>
          {filtering && (
            <div className="flex items-center justify-between gap-3 border-b border-line bg-canvas/60 px-5 py-2.5 text-sm text-body">
              <span className="min-w-0 truncate">
                {filtered.length} of {allItems.length} items
                {catName ? ` in ${catName}` : ""}
                {show === "perishable" ? " · perishable" : show === "inactive" ? " · switched off" : ""}
                {q ? ` · matching “${q}”` : ""}
              </span>
              <Link href={link({ cat: undefined, q: undefined, show: undefined, items: undefined })} className="shrink-0 font-semibold text-brand-700">
                Clear
              </Link>
            </div>
          )}

          {allItems.length === 0 ? (
            <EmptyState icon={<Package className="size-6" />} title="No items yet" description="Add the vegetables, fish, rice and other things the canteen buys." />
          ) : items.length === 0 ? (
            <EmptyState icon={<Search className="size-6" />} title="No items match" description="Try another category or search." />
          ) : (
            <ul className="divide-y divide-line">
              {items.map((i, idx) => {
                const off = !i.is_active;
                const st = stockStatus(i);
                const ago = agoText(i.last_purchase);
                const newGroup = !catId && (idx === 0 || items[idx - 1].category_id !== i.category_id);
                return (
                  <li key={i.id}>
                    {newGroup && (
                      <p className="flex items-center gap-2 bg-canvas/70 px-4 py-1.5 text-[11px] font-bold uppercase tracking-wider text-muted sm:px-5">
                        <span className={cn("size-2 rounded-full", dot(i.category_id))} />
                        {i.category}
                        <span className="font-semibold normal-case tracking-normal opacity-70">· {filtered.filter((x) => x.category_id === i.category_id).length}</span>
                      </p>
                    )}
                    <div className={cn("flex flex-col gap-2.5 px-4 py-3.5 transition hover:bg-canvas/50 sm:flex-row sm:items-center sm:gap-5 sm:px-5", off && "bg-stone-50/60")}>
                      <Link href={`/canteen/inventory/items/${i.id}`} className={cn("group flex min-w-0 flex-1 items-center gap-3", off && "opacity-60")}>
                        <span
                          className={cn(
                            "grid size-10 shrink-0 place-items-center rounded-xl ring-1",
                            off ? "bg-stone-100 text-stone-500 ring-stone-200" : i.perishable ? "bg-sky-50 text-sky-600 ring-sky-100" : "bg-canvas text-ink-400 ring-line"
                          )}
                        >
                          {i.perishable ? <Leaf className="size-[18px]" /> : <Package className="size-[18px]" />}
                        </span>
                        <span className="min-w-0">
                          <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                            <span className="truncate font-semibold text-body group-hover:text-brand-700">{i.name}</span>
                            {i.perishable ? <Badge tone="sky">Perishable</Badge> : null}
                            {off && <Badge>Switched off</Badge>}
                          </span>
                          <span className="block truncate text-xs text-muted">
                            {i.category} · in {i.unit} · min {qty(i.min_stock, i.unit)}
                          </span>
                        </span>
                      </Link>
                      <div className="flex items-center gap-4 pl-[3.25rem] sm:shrink-0 sm:pl-0">
                        <div className={cn("min-w-0 flex-1 sm:w-40 sm:flex-none", off && "opacity-60")}>
                          <p className="flex items-baseline justify-between gap-2">
                            <span>
                              <span className={cn("num text-lg font-semibold", off ? "text-muted" : TONE[st].text)}>{qty(i.stock)}</span>
                              <span className="ml-1 text-xs text-muted">{i.unit}</span>
                            </span>
                            <span className={cn("text-[11px] font-semibold", off ? "text-muted" : st === "ok" ? "text-emerald-700" : TONE[st].text)}>{off ? "Not in use" : TONE[st].label}</span>
                          </p>
                          {!off && <LevelBar stock={i.stock} min={i.min_stock} status={st} className="mt-1 h-1.5" />}
                        </div>
                        <div className="hidden w-24 text-xs md:block">
                          {ago ? (
                            <>
                              <p className="text-body">{ago}</p>
                              {i.last_rate != null && <p className="text-muted">{money(i.last_rate, 2)}/{i.unit}</p>}
                            </>
                          ) : (
                            <p className="text-muted">Never bought</p>
                          )}
                        </div>
                        <div className="w-[4.5rem] shrink-0 text-right">{may.edit && <ItemButton item={i} categories={cats} units={units} />}</div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <Pagination {...itemsP} path="/canteen/inventory/items" params={sp} pageKey="items" noun={["item", "items"]} />
        </Card>

        {/* Suppliers */}
        <Card className="h-fit min-w-0 overflow-hidden">
          <CardHeader title="Suppliers" description={`${allSuppliers.length} shops and vendors`} action={may.add && <SupplierButton />} />
          {suppliers.length === 0 ? (
            <EmptyState icon={<Store className="size-6" />} title="No suppliers yet" description="Add the shops and vendors the canteen buys from." />
          ) : (
            <ul className="divide-y divide-line">
              {suppliers.map((s) => (
                <li key={s.id} className="flex items-start gap-3 px-4 py-3.5 sm:px-5">
                  <Avatar name={s.name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-body">{s.name}</p>
                    <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                      {s.contact_person && <span className="truncate">{s.contact_person}</span>}
                      {s.phone && (
                        <a href={`tel:${s.phone}`} className="inline-flex items-center gap-1 font-medium text-body hover:text-brand-700">
                          <Phone className="size-3" /> {s.phone}
                        </a>
                      )}
                      {!s.contact_person && !s.phone && <span>No contact saved</span>}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11.5px]">
                      <span className="rounded-full bg-canvas px-2 py-0.5 font-semibold text-body ring-1 ring-line">
                        {s.purchases} purchase{Number(s.purchases) === 1 ? "" : "s"} · {money(s.spend)}
                      </span>
                      {s.last_bought && <span className="text-muted">last {formatDate(s.last_bought, { day: "numeric", month: "short" })}</span>}
                      {s.gstin && <span className="rounded-full bg-violet-50 px-2 py-0.5 font-semibold text-violet-700 ring-1 ring-violet-100">GST {s.gstin}</span>}
                    </div>
                  </div>
                  {may.edit && <SupplierButton supplier={s} />}
                </li>
              ))}
            </ul>
          )}
          <Pagination {...suppliersP} path="/canteen/inventory/items" params={sp} pageKey="suppliers" noun={["supplier", "suppliers"]} />
        </Card>
      </div>
    </>
  );
}
