import { query, queryOne } from "./db";
import { currentMeal, getMeals, localDate, mealEnded, type MealType } from "./meals";

export type MyStudent = {
  id: number;
  full_name: string;
  reg_no: string;
  course: string | null;
  year_of_study: number | null;
  mobile: string;
  email: string;
  status: string;
  food_preference: string;
  device_id: string | null;
  photo_v: number | null;
  room_id: number | null;
  room_number: string | null;
  bed_no: number | null;
  block_name: string | null;
  floor_name: string | null;
  warden_name: string | null;
  warden_mobile: string | null;
  warden_id: number | null;
  warden_photo_v: number | null;
};

export async function myStudent(userId: number) {
  return queryOne<MyStudent>(
    `SELECT s.id, s.full_name, s.reg_no, s.course, s.year_of_study, s.mobile, s.email, s.status, s.food_preference, s.device_id, IF(s.photo_path IS NULL, NULL, UNIX_TIMESTAMP(s.updated_at)) AS photo_v,
            r.id AS room_id, r.room_number, bd.bed_no, b.name AS block_name, f.name AS floor_name, w.name AS warden_name, w.mobile AS warden_mobile, w.id AS warden_id, IF(w.photo_path IS NULL, NULL, UNIX_TIMESTAMP(w.photo_updated_at)) AS warden_photo_v
       FROM students s
       LEFT JOIN room_allocations ra ON ra.student_id = s.id AND ra.end_date IS NULL
       LEFT JOIN rooms r ON r.id = ra.room_id
       LEFT JOIN beds bd ON bd.id = ra.bed_id
       LEFT JOIN blocks b ON b.id = r.block_id
       LEFT JOIN floors f ON f.id = r.floor_id
       LEFT JOIN users w ON w.id = b.warden_user_id
      WHERE s.user_id = ?`,
    [userId]
  );
}

export type MealState = "served" | "serving" | "booked" | "missed" | "skipped" | "unmarked";

export type DayMeal = MealType & { state: MealState; servedAt: string | null; available: number | null; source: string | null };

/** Status of each meal for one student on one date. */
export async function mealDay(studentId: number, date: string, meals?: MealType[]): Promise<DayMeal[]> {
  meals ??= await getMeals();
  const [avail, served] = await Promise.all([
    query<{ meal_code: string; available: number; source: string }>("SELECT meal_code, available, source FROM meal_availability WHERE student_id = ? AND meal_date = ?", [studentId, date]),
    query<{ meal_code: string; served_at: string }>("SELECT meal_code, served_at FROM meal_servings WHERE student_id = ? AND meal_date = ? AND serving_no = 1", [studentId, date]),
  ]);
  const now = new Date();
  const cur = date === localDate(now) ? currentMeal(meals, now) : null;
  return meals.map((m) => {
    const a = avail.find((x) => x.meal_code === m.code);
    const s = served.find((x) => x.meal_code === m.code);
    let state: MealState;
    if (s) state = "served";
    else if (!a) state = mealEnded(m, date, now) ? "skipped" : "unmarked";
    else if (!a.available) state = "skipped";
    else if (cur?.code === m.code) state = "serving";
    else if (mealEnded(m, date, now)) state = "missed";
    else state = "booked";
    return { ...m, state, servedAt: s?.served_at ?? null, available: a?.available ?? null, source: a?.source ?? null };
  });
}
