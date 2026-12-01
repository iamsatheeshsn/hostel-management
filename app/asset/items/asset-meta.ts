// Shared look for asset screens: an icon per kind of asset, a colour per category, status bar colours
// and small date helpers. No "use client" and no database imports, so both server pages and the
// client register table can use it.
import {
  Archive,
  Armchair,
  Bed,
  BedSingle,
  CookingPot,
  Droplets,
  Fan,
  Flame,
  LampDesk,
  Lightbulb,
  Monitor,
  Package,
  Plug,
  Refrigerator,
  Sofa,
  Tv,
  Utensils,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { Tone } from "@/components/ui/badge";

const BY_NAME: [RegExp, LucideIcon][] = [
  [/chair/i, Armchair],
  [/bench|sofa/i, Sofa],
  [/table|desk/i, LampDesk],
  [/\bcot\b|bed\b|bunk/i, BedSingle],
  [/mattress|pillow|blanket|sheet|quilt/i, Bed],
  [/wardrobe|cupboard|almirah|locker|shel(f|ves)|rack/i, Archive],
  [/fan/i, Fan],
  [/light|lamp|bulb/i, Lightbulb],
  [/fridge|refrigerator|freezer/i, Refrigerator],
  [/stove|burner|gas/i, Flame],
  [/purifier|water|filter|cooler/i, Droplets],
  [/vessel|pot|cooker|kadai|pan\b/i, CookingPot],
  [/plate|spoon|tumbler|glass|cup|bowl|ladle/i, Utensils],
  [/\btv\b|television/i, Tv],
  [/computer|monitor|laptop/i, Monitor],
];

const BY_CATEGORY: Record<string, LucideIcon> = {
  furniture: Armchair,
  electrical: Zap,
  bedding: Bed,
  kitchenware: Utensils,
  appliances: Plug,
};

/** Icon for a kind of asset: by its name first, then by its category code. */
export function assetIcon(type: string, category?: string | null): LucideIcon {
  for (const [re, icon] of BY_NAME) if (re.test(type)) return icon;
  return (category && BY_CATEGORY[category]) || Package;
}

const CATEGORY_TILE: Record<string, string> = {
  furniture: "bg-amber-50 text-amber-700 ring-amber-100",
  electrical: "bg-sky-50 text-sky-700 ring-sky-100",
  bedding: "bg-violet-50 text-violet-700 ring-violet-100",
  kitchenware: "bg-teal-50 text-teal-700 ring-teal-100",
  appliances: "bg-rose-50 text-rose-700 ring-rose-100",
};

/** Soft tile colours (background, text, ring) for a category code. */
export const categoryTile = (category?: string | null) => (category && CATEGORY_TILE[category]) || "bg-brand-50 text-brand-700 ring-brand-100";

/** Solid colour for a status tone, for bars and dots. */
export const TONE_BAR: Record<Tone, string> = {
  green: "bg-emerald-500",
  sky: "bg-sky-500",
  amber: "bg-amber-500",
  rose: "bg-rose-500",
  slate: "bg-stone-400",
  violet: "bg-violet-500",
  ink: "bg-ink-900",
};

/** Header gradient for each asset status. */
export const STATUS_HERO: Record<string, string> = {
  in_use: "from-emerald-500 via-emerald-600 to-teal-800",
  in_store: "from-sky-500 via-blue-600 to-ink-900",
  repair: "from-amber-500 via-orange-600 to-ink-900",
  damaged: "from-rose-500 via-rose-600 to-ink-900",
  disposed: "from-stone-400 via-stone-500 to-ink-800",
};

/** Whole days from `from` (YYYY-MM-DD) to `to` (YYYY-MM-DD). */
export function daysBetween(from: string, to: string) {
  return Math.round((new Date(`${to.slice(0, 10)}T00:00:00`).getTime() - new Date(`${from.slice(0, 10)}T00:00:00`).getTime()) / 86400000);
}

/** "3 yrs", "8 mths", "12 days" since a date; null when there's no date. */
export function ageText(date: string | null | undefined, today: string) {
  if (!date) return null;
  const d = daysBetween(date, today);
  if (d < 0) return "not yet";
  if (d < 45) return `${d} day${d === 1 ? "" : "s"}`;
  const m = Math.floor(d / 30.44);
  if (m < 24) return `${m} mth${m === 1 ? "" : "s"}`;
  const y = Math.floor(d / 365.25);
  return `${y} yrs`;
}

/** Rupees, without paise when there are none. */
export const rupees = (n: number | string | null | undefined) =>
  n === null || n === undefined || n === "" ? null : `₹${Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
