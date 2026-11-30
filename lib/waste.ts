import { query } from "./db";


/** ISO weekday 1 = Monday … 7 = Sunday */
export const isoWeekday = (date: string) => {
  const d = new Date(`${date}T00:00:00`).getDay();
  return d === 0 ? 7 : d;
};

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export async function menuFor(date: string) {
  const rows = await query<{ meal_code: string; dishes: string }>("SELECT meal_code, dishes FROM weekly_menu WHERE weekday = ?", [isoWeekday(date)]);
  return Object.fromEntries(rows.map((r) => [r.meal_code, r.dishes])) as Record<string, string>;
}

export type DayWaste = { date: string; meal_code: string; cooked: number; plate: number; prepared: number; used: number };

/** Cooked leftovers and plate waste per day and meal, between two dates. */
export async function wasteByDay(from: string, to: string): Promise<DayWaste[]> {
  return query<DayWaste>(
    `SELECT d.date, d.meal_code, SUM(d.cooked) AS cooked, SUM(d.plate) AS plate, SUM(d.prepared) AS prepared, SUM(d.used) AS used FROM (
        SELECT prod_date AS date, meal_code, SUM(waste_kg) AS cooked, 0 AS plate, SUM(prepared_kg) AS prepared, SUM(used_kg) AS used
          FROM food_production WHERE prod_date BETWEEN ? AND ? GROUP BY prod_date, meal_code
        UNION ALL
        SELECT waste_date, meal_code, 0, kg, 0, 0 FROM plate_waste WHERE waste_date BETWEEN ? AND ?
     ) d GROUP BY d.date, d.meal_code ORDER BY d.date`,
    [from, to, from, to]
  );
}

export const kg = (n: number | string | null | undefined, digits = 1) => `${Number(n ?? 0).toFixed(digits).replace(/\.0+$/, "")} kg`;
