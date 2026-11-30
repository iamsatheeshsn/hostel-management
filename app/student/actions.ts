"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { execute, query, queryOne, transaction } from "@/lib/db";
import { getMeals, roundInfo } from "@/lib/meals";
import type { FormState } from "@/lib/utils";

/** Student pre-marks tomorrow's meals before the warden's round. The warden can still change them. */
export async function premarkAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireRole("student");
  const info = await roundInfo();
  if (!info.studentPremark) return { message: "Meal pre-marking is turned off by the hostel." };
  if (info.locked) return { message: "Tomorrow's headcount is already closed." };
  const s = await queryOne<{ id: number; status: string }>("SELECT id, status FROM students WHERE user_id = ?", [session.uid]);
  if (!s || s.status !== "active") return { message: "Only current residents can book meals." };
  const byStaff = await query<{ meal_code: string }>(
    "SELECT meal_code FROM meal_availability WHERE student_id = ? AND meal_date = ? AND source IN ('warden','admin')",
    [s.id, info.mealDate]
  );
  if (byStaff.length) return { message: "The warden has already marked your meals for tomorrow. Ask them to change it." };

  const meals = await getMeals();
  await transaction(async (conn) => {
    for (const m of meals) {
      await execute(
        `INSERT INTO meal_availability (student_id, meal_date, meal_code, available, source, marked_by) VALUES (?, ?, ?, ?, 'student', ?)
         ON DUPLICATE KEY UPDATE available = VALUES(available), source = 'student', marked_by = VALUES(marked_by)`,
        [s.id, info.mealDate, m.code, form.get(m.code) === "on" ? 1 : 0, session.uid],
        conn
      );
    }
  });
  revalidatePath("/student");
  return { ok: true, message: "Saved. The warden will confirm tonight." };
}
