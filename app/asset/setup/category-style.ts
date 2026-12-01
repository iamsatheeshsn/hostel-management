import { Armchair, BedDouble, Package, Refrigerator, UtensilsCrossed, Zap, type LucideIcon } from "lucide-react";

/**
 * Icon and colour for each asset category (the asset_category master list).
 * A plain module (no "use client"), so both the setup page and the add form can use it.
 * Categories added later in Masters fall back to a box icon.
 */
const STYLES: Record<string, { icon: LucideIcon; cls: string; ring: string }> = {
  furniture: { icon: Armchair, cls: "bg-orange-50 text-orange-700", ring: "ring-orange-100" },
  kitchenware: { icon: UtensilsCrossed, cls: "bg-sky-50 text-sky-700", ring: "ring-sky-100" },
  electrical: { icon: Zap, cls: "bg-amber-50 text-amber-700", ring: "ring-amber-100" },
  bedding: { icon: BedDouble, cls: "bg-violet-50 text-violet-700", ring: "ring-violet-100" },
  appliances: { icon: Refrigerator, cls: "bg-teal-50 text-teal-700", ring: "ring-teal-100" },
};

const FALLBACK = { icon: Package, cls: "bg-stone-100 text-stone-600", ring: "ring-stone-200" };

export function categoryStyle(category: string) {
  return STYLES[category] ?? FALLBACK;
}

/** Asset number as printed on tags, e.g. FAN-00006. Same format as assetNo() in lib/assets. */
export const tagNo = (prefix: string, n: number) => `${prefix}-${String(n).padStart(5, "0")}`;
