import { query } from "./db";
import { getSettings } from "./settings";

export type MealCode = "breakfast" | "lunch" | "snacks" | "dinner";
export type MealType = { code: MealCode; name: string; start_time: string; end_time: string; sort_order: number };

export const MEAL_SHORT: Record<string, string> = { breakfast: "Breakfast", lunch: "Lunch", snacks: "Snacks", dinner: "Dinner" };
export const MEAL_ABBR: Record<string, string> = { breakfast: "Bfast", lunch: "Lunch", snacks: "Snack", dinner: "Dinner" };

export async function getMeals(): Promise<MealType[]> {
  const rows = await query<MealType>("SELECT code, name, TIME_FORMAT(start_time, '%H:%i') AS start_time, TIME_FORMAT(end_time, '%H:%i') AS end_time, sort_order FROM meal_types ORDER BY sort_order");
  return rows;
}

export function localDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function addDays(date: string, n: number) {
  const d = new Date(`${date}T00:00:00`);
  d.setDate(d.getDate() + n);
  return localDate(d);
}

export const hhmm = (d = new Date()) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

/** The meal being served right now, if any. */
export function currentMeal(meals: MealType[], now = new Date()) {
  const t = hhmm(now);
  return meals.find((m) => t >= m.start_time && t < m.end_time) ?? null;
}

/** The next meal today that has not started, if any. */
export function nextMeal(meals: MealType[], now = new Date()) {
  const t = hhmm(now);
  return meals.find((m) => t < m.start_time) ?? null;
}

export function mealEnded(m: MealType, date: string, now = new Date()) {
  const today = localDate(now);
  return date < today || (date === today && hhmm(now) >= m.end_time);
}

/**
 * Tonight's round: the warden marks presence for tonight and meals for tomorrow.
 * Marking locks at the cut-off time (admins can still edit).
 */
export async function roundInfo(now = new Date()) {
  const settings = await getSettings();
  const cutoff = settings.headcount_cutoff || "22:30";
  const night = localDate(now);
  return {
    night,
    mealDate: addDays(night, 1),
    cutoff,
    locked: hhmm(now) >= cutoff,
    studentPremark: settings.student_premark !== "0",
  };
}

export function formatTime(t: string) {
  const [h, m] = t.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${ampm}`;
}
