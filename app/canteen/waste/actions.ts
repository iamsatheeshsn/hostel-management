"use server";

import { revalidatePath } from "next/cache";
import { requireAction } from "@/lib/rbac";
import { execute, transaction } from "@/lib/db";
import { audit } from "@/lib/audit";
import { getMeals } from "@/lib/meals";
import { masterLabels } from "@/lib/masters";
import { today, type FormState } from "@/lib/utils";


type Row = { dish: string; prepared: number | string; wasted: number | string; reason: string };

export async function saveProductionAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("waste", "add");
  const date = String(form.get("prod_date") ?? "");
  const meal = String(form.get("meal_code") ?? "");
  const plate = String(form.get("plate_kg") ?? "").trim();
  let rows: Row[] = [];
  try {
    rows = (JSON.parse(String(form.get("rows") ?? "[]")) as Row[]).filter((r) => String(r.dish).trim() || r.prepared !== "");
  } catch {}
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today()) return { message: "Choose a valid date (not in the future)." };
  if (!(await getMeals()).some((m) => m.code === meal)) return { message: "Choose a meal." };

  const REASONS = Object.keys(await masterLabels("waste_reason"));
  const errs: string[] = [];
  rows.forEach((r, i) => {
    const p = Number(r.prepared);
    const w = Number(r.wasted);
    if (String(r.dish).trim().length < 2) errs.push(`Row ${i + 1}: enter the dish name`);
    else if (!(p > 0)) errs.push(`${r.dish}: enter how much was prepared`);
    else if (r.wasted === "" || !(w >= 0)) errs.push(`${r.dish}: enter how much was wasted (0 if nothing)`);
    else if (w > p) errs.push(`${r.dish}: wasted can't be more than prepared`);
    else if (r.reason && !REASONS.includes(r.reason)) errs.push(`${r.dish}: choose a valid reason`);
  });
  const plateKg = plate === "" ? null : Number(plate);
  if (plateKg !== null && !(plateKg >= 0)) errs.push("Plate waste must be 0 or more");
  if (errs.length) return { message: errs.join(". ") + "." };

  await transaction(async (conn) => {
    await execute("DELETE FROM food_production WHERE prod_date = ? AND meal_code = ?", [date, meal], conn);
    for (const r of rows) {
      const p = Number(r.prepared);
      const w = Number(r.wasted);
      // Only prepared and wasted are entered; the table keeps used = prepared − wasted (waste_kg is worked out from it)
      await execute(
        "INSERT INTO food_production (prod_date, meal_code, dish, prepared_kg, used_kg, waste_reason, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [date, meal, String(r.dish).trim().slice(0, 80), p, Math.round((p - w) * 100) / 100, w > 0 ? r.reason || REASONS[REASONS.length - 1] || null : null, session.uid],
        conn
      );
    }
    if (plateKg === null) await execute("DELETE FROM plate_waste WHERE waste_date = ? AND meal_code = ?", [date, meal], conn);
    else
      await execute(
        "INSERT INTO plate_waste (waste_date, meal_code, kg, created_by) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE kg = VALUES(kg), created_by = VALUES(created_by)",
        [date, meal, plateKg, session.uid],
        conn
      );
    await audit(session.uid, "save", "food_production", `${date}:${meal}`, { dishes: rows.length, plateKg }, conn);
  });
  revalidatePath("/canteen/waste", "layout");
  revalidatePath("/admin");
  return { ok: true, message: "Saved." };
}

export async function saveMenuAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("meals", "edit");
  const meals = await getMeals();
  await transaction(async (conn) => {
    for (let d = 1; d <= 7; d++) {
      for (const m of meals) {
        const dishes = String(form.get(`${d}_${m.code}`) ?? "")
          .split(/[,\n]/)
          .map((x) => x.trim())
          .filter(Boolean)
          .join(", ")
          .slice(0, 255);
        await execute(
          "INSERT INTO weekly_menu (weekday, meal_code, dishes) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE dishes = VALUES(dishes)",
          [d, m.code, dishes],
          conn
        );
      }
    }
    await audit(session.uid, "update", "weekly_menu", null, undefined, conn);
  });
  revalidatePath("/canteen", "layout");
  revalidatePath("/student");
  return { ok: true, message: "Menu saved." };
}
