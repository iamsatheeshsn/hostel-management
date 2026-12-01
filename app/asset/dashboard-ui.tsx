import Link from "next/link";
import { Armchair, BedDouble, Fan, Lamp, Lightbulb, Package, Refrigerator, Utensils, type LucideIcon } from "lucide-react";
import { ASSET_STATUS } from "@/lib/assets";
import { cn } from "@/lib/utils";

/** Order the conditions are shown in, best first. */
export const CONDITIONS = ["in_use", "in_store", "repair", "damaged"] as const;
export type Condition = (typeof CONDITIONS)[number];

/** Solid colours for bars and dots, per asset status. */
export const STATUS_DOT: Record<string, string> = {
  in_use: "bg-emerald-500",
  in_store: "bg-sky-400",
  repair: "bg-amber-400",
  damaged: "bg-rose-500",
  disposed: "bg-stone-300",
};

export const isBad = (status: string) => status === "damaged" || status === "repair";

/** An icon for a kind of asset, from its name first and then its category. */
export function typeIcon(name: string, category?: string | null): LucideIcon {
  const n = name.toLowerCase();
  if (n.includes("fan")) return Fan;
  if (n.includes("light") || n.includes("bulb")) return Lightbulb;
  if (n.includes("lamp")) return Lamp;
  if (n.includes("cot") || n.includes("bed") || n.includes("mattress") || n.includes("pillow")) return BedDouble;
  if (n.includes("chair") || n.includes("bench") || n.includes("sofa")) return Armchair;
  if (n.includes("fridge") || n.includes("refrigerator")) return Refrigerator;
  switch (category) {
    case "furniture":
      return Armchair;
    case "electrical":
      return Lightbulb;
    case "bedding":
      return BedDouble;
    case "kitchenware":
      return Utensils;
    case "appliances":
      return Refrigerator;
    default:
      return Package;
  }
}

/** Icon for a whole category of assets. */
export const categoryIcon = (category: string) => typeIcon("", category);

/** Stacked bar of asset conditions. `counts` is keyed by status. */
export function ConditionBar({ counts, dark, className }: { counts: Record<string, number>; dark?: boolean; className?: string }) {
  const keys = [...CONDITIONS, "disposed"].filter((k) => (counts[k] ?? 0) > 0);
  const total = keys.reduce((s, k) => s + (counts[k] ?? 0), 0);
  return (
    <div className={cn("flex h-3 gap-0.5 overflow-hidden rounded-full", dark ? "bg-white/15" : "bg-canvas ring-1 ring-inset ring-line", className)}>
      {keys.map((k) => (
        <span
          key={k}
          title={`${ASSET_STATUS[k]?.label ?? k}: ${counts[k]}`}
          className={cn("h-full", STATUS_DOT[k])}
          style={{ width: `${(counts[k] / Math.max(1, total)) * 100}%`, minWidth: 4 }}
        />
      ))}
    </div>
  );
}

/** The asset number tag: dark chip with saffron mono text (rose when the item needs attention). */
export function AssetTag({ no, status, href, className }: { no: string; status?: string; href?: string; className?: string }) {
  const cls = cn(
    "inline-flex shrink-0 items-center rounded-lg px-2 py-0.5 font-mono text-[11.5px] font-semibold tracking-tight transition",
    status && isBad(status) ? "bg-rose-50 text-rose-700 ring-1 ring-rose-200" : "bg-ink-900 text-saffron-300",
    href && (status && isBad(status) ? "hover:bg-rose-100" : "hover:bg-ink-800"),
    className
  );
  return href ? (
    <Link href={href} className={cls} title={status ? ASSET_STATUS[status]?.label : undefined}>
      {no}
    </Link>
  ) : (
    <span className={cls} title={status ? ASSET_STATUS[status]?.label : undefined}>
      {no}
    </span>
  );
}

/** Small "3 damaged · 1 under repair" style warning chip. */
export function AttentionChip({ damaged, repair, className }: { damaged: number; repair: number; className?: string }) {
  if (!damaged && !repair) return null;
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700 ring-1 ring-rose-200", className)}>
      <span className="size-1.5 rounded-full bg-rose-500" />
      {[damaged ? `${damaged} damaged` : "", repair ? `${repair} in repair` : ""].filter(Boolean).join(" · ")}
    </span>
  );
}
