// Meal colours and icons for the Issue page. Plain module (no server imports, no "use client"),
// so both the server page and the client form can use it.
import { Coffee, Cookie, Soup, Sun, UtensilsCrossed, type LucideIcon } from "lucide-react";

export type MealTone = { icon: LucideIcon; tile: string; dot: string; on: string };

export const MEAL_TONE: Record<string, MealTone> = {
  breakfast: { icon: Coffee, tile: "from-amber-300 to-orange-500", dot: "bg-amber-500", on: "border-amber-300 bg-amber-50/70 ring-amber-200" },
  lunch: { icon: Soup, tile: "from-emerald-400 to-teal-600", dot: "bg-emerald-500", on: "border-emerald-300 bg-emerald-50/70 ring-emerald-200" },
  snacks: { icon: Cookie, tile: "from-rose-400 to-pink-600", dot: "bg-rose-500", on: "border-rose-300 bg-rose-50/70 ring-rose-200" },
  dinner: { icon: UtensilsCrossed, tile: "from-indigo-400 to-violet-600", dot: "bg-indigo-500", on: "border-indigo-300 bg-indigo-50/70 ring-indigo-200" },
};

export const GENERAL_TONE: MealTone = { icon: Sun, tile: "from-stone-300 to-stone-500", dot: "bg-stone-400", on: "border-stone-300 bg-stone-50 ring-stone-200" };

export const mealTone = (code: string | null | undefined) => (code ? MEAL_TONE[code] ?? GENERAL_TONE : GENERAL_TONE);
