import { execute, isDuplicate, query, queryOne } from "./db";
import { currentMeal, formatTime, getMeals, hhmm, localDate, mealEnded, type MealType } from "./meals";
import { EXTRA_REASONS, inServingTime } from "./serving-shared";
import { getSettings } from "./settings";
import { parseToken } from "./qr-token";
import { verifyToken } from "./qr";

/** allergies: the free-text note from the student's profile, null when there is none (shown to the counter as a warning). */
export type ScanStudent = { id: number; full_name: string; reg_no: string; food_preference: string; room_number: string | null; block_code: string | null; photo_v: number | null; allergies: string | null };

export type ScanResult =
  | { status: "served"; student: ScanStudent; planned: boolean; meal: string; servedAt: string; /** 1 = the meal, 2+ = repeat servings */ servingNo: number; /** Set when served outside the meal's serving time (QS-03) */ outsideTime?: string | null }
  /** Scanned again within a minute of being served: nothing new is recorded (the camera read the same phone twice) */
  | { status: "duplicate"; student: ScanStudent; meal: string; servedAt: string; servingNo: number }
  | { status: "not_booked"; student: ScanStudent; meal: string; reason: string }
  | { status: "rejected"; message: string; student?: ScanStudent };

async function loadStudent(id: number) {
  return queryOne<ScanStudent & { status: string; mobile: string; email: string; qr_salt: string }>(
    `SELECT s.id, s.full_name, s.reg_no, s.food_preference, s.status, s.mobile, s.email, s.qr_salt, s.allergies, r.room_number, b.code AS block_code,
            IF(s.photo_path IS NULL, NULL, UNIX_TIMESTAMP(s.updated_at)) AS photo_v
       FROM students s
       LEFT JOIN room_allocations ra ON ra.student_id = s.id AND ra.end_date IS NULL
       LEFT JOIN rooms r ON r.id = ra.room_id
       LEFT JOIN blocks b ON b.id = r.block_id
      WHERE s.id = ?`,
    [id]
  );
}

const pick = (s: ScanStudent): ScanStudent => ({
  id: s.id, full_name: s.full_name, reg_no: s.reg_no, food_preference: s.food_preference, room_number: s.room_number, block_code: s.block_code, photo_v: s.photo_v,
  allergies: s.allergies?.trim() || null,
});

/** Resolve which meal is being served: the one chosen at the counter, else the one in its time window. */
export async function resolveMeal(code?: string | null): Promise<MealType | null> {
  const meals = await getMeals();
  if (code) return meals.find((m) => m.code === code) ?? null;
  return currentMeal(meals);
}

export async function serve(opts: { token?: string; studentId?: number; mealCode?: string | null; extra?: boolean; extraReason?: string | null; staffId: number }): Promise<ScanResult> {
  const meal = await resolveMeal(opts.mealCode);
  if (!meal) return { status: "rejected", message: "No meal is being served right now. Choose a meal at the top." };
  const date = localDate();

  let student: Awaited<ReturnType<typeof loadStudent>> = null;
  let method: "qr" | "manual" = "manual";
  if (opts.token) {
    method = "qr";
    const parsed = parseToken(opts.token);
    if (!parsed) return { status: "rejected", message: "This is not a hostel meal QR." };
    student = await loadStudent(parsed.studentId);
    if (!student) return { status: "rejected", message: "Unknown student QR." };
    const settings = await getSettings();
    const v = verifyToken(opts.token, () => student, Number(settings.qr_slot_seconds) || 10, Number(settings.qr_skew_slots) || 2);
    if (!v.ok) {
      return {
        status: "rejected",
        student: pick(student),
        message: v.reason === "expired" ? "QR has expired. Ask the student to open the live QR (no screenshots)." : "QR could not be verified. It may be copied or from an old phone.",
      };
    }
  } else if (opts.studentId) {
    student = await loadStudent(opts.studentId);
    if (!student) return { status: "rejected", message: "Student not found." };
  } else {
    return { status: "rejected", message: "Nothing to scan." };
  }

  if (student.status === "vacated" || student.status === "suspended") {
    return { status: "rejected", student: pick(student), message: student.status === "vacated" ? "This student has left the hostel." : "This student is suspended." };
  }

  // Meals have no limit: a student can come back for more. A repeat within a minute of the last
  // serving is treated as the camera reading the same phone twice, so nothing new is recorded.
  const prev = await queryOne<{ n: number; last: string | null; ago: number | null; planned: number | null }>(
    `SELECT COUNT(*) AS n, MAX(served_at) AS last, TIMESTAMPDIFF(SECOND, MAX(served_at), NOW()) AS ago, MAX(planned) AS planned
       FROM meal_servings WHERE student_id = ? AND meal_date = ? AND meal_code = ?`,
    [student.id, date, meal.code]
  );
  const servedBefore = Number(prev?.n ?? 0);
  if (servedBefore && prev?.last && Number(prev.ago ?? 0) < REPEAT_GAP_SECONDS) {
    return { status: "duplicate", student: pick(student), meal: meal.name, servedAt: prev.last, servingNo: servedBefore };
  }

  // The booking check applies to the first serving; repeat servings follow the first one
  let planned: boolean;
  if (servedBefore) planned = Number(prev?.planned) === 1;
  else {
    const avail = await queryOne<{ available: number }>("SELECT available FROM meal_availability WHERE student_id = ? AND meal_date = ? AND meal_code = ?", [student.id, date, meal.code]);
    planned = avail?.available === 1;
    if (!planned && !opts.extra) {
      return {
        status: "not_booked",
        student: pick(student),
        meal: meal.name,
        reason: student.status === "on_leave" ? "Student is marked on leave." : avail ? "Marked as not eating this meal." : "No booking for this meal.",
      };
    }
  }

  // Number the serving (1, 2, 3…); if two counters record one at the same moment, take the next number
  let servingNo = servedBefore + 1;
  for (let attempt = 0; ; attempt++) {
    try {
      await execute(
        "INSERT INTO meal_servings (student_id, meal_date, meal_code, serving_no, served_by, method, planned, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [student.id, date, meal.code, servingNo, opts.staffId, method, planned ? 1 : 0, servingNo > 1 ? "repeat" : planned ? null : `extra: ${EXTRA_REASONS[opts.extraReason ?? ""] ?? EXTRA_REASONS.other}`]
      );
      break;
    } catch (err) {
      if (!isDuplicate(err) || attempt >= 3) throw err;
      servingNo = Number((await queryOne<{ n: number }>("SELECT MAX(serving_no) AS n FROM meal_servings WHERE student_id = ? AND meal_date = ? AND meal_code = ?", [student.id, date, meal.code]))?.n ?? 0) + 1;
    }
  }
  const row = await queryOne<{ served_at: string }>("SELECT served_at FROM meal_servings WHERE student_id = ? AND meal_date = ? AND meal_code = ? AND serving_no = ?", [student.id, date, meal.code, servingNo]);
  // Served outside the meal's time (with a short grace): still recorded, but the counter is told (QS-03)
  const outsideTime = inServingTime(meal, hhmm(new Date())) ? null : `${meal.name} is served ${formatTime(meal.start_time)} – ${formatTime(meal.end_time)}`;
  return { status: "served", student: pick(student), planned, meal: meal.name, servedAt: row?.served_at ?? "", servingNo, outsideTime };
}

/** A student scanned again within this many seconds isn't served again (the camera read the same phone twice). */
export const REPEAT_GAP_SECONDS = 60;

/** served = students who took the meal; repeats = extra servings by students who came back for more. */
export type MealStat = MealType & { booked: number; served: number; plannedServed: number; extra: number; repeats: number; missed: number; notBooked: number; ended: boolean; veg: number; nonVeg: number };

/** Booked / served / missed counts for every meal on a date. */
export async function mealStats(date: string): Promise<MealStat[]> {
  const meals = await getMeals();
  const [booked, served, residents] = await Promise.all([
    query<{ meal_code: string; n: number; veg: number }>(
      `SELECT ma.meal_code, COUNT(*) AS n, SUM(s.food_preference = 'veg') AS veg FROM meal_availability ma JOIN students s ON s.id = ma.student_id
        WHERE ma.meal_date = ? AND ma.available = 1 GROUP BY ma.meal_code`,
      [date]
    ),
    query<{ meal_code: string; n: number; planned: number; repeats: number }>(
      "SELECT meal_code, SUM(serving_no = 1) AS n, SUM(serving_no = 1 AND planned = 1) AS planned, SUM(serving_no > 1) AS repeats FROM meal_servings WHERE meal_date = ? GROUP BY meal_code",
      [date]
    ),
    queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM students WHERE status IN ('active','on_leave')"),
  ]);
  const now = new Date();
  return meals.map((m) => {
    const b = booked.find((x) => x.meal_code === m.code);
    const s = served.find((x) => x.meal_code === m.code);
    const bookedN = Number(b?.n ?? 0);
    const plannedServed = Number(s?.planned ?? 0);
    const ended = mealEnded(m, date, now);
    return {
      ...m,
      booked: bookedN,
      veg: Number(b?.veg ?? 0),
      nonVeg: bookedN - Number(b?.veg ?? 0),
      served: Number(s?.n ?? 0),
      plannedServed,
      extra: Number(s?.n ?? 0) - plannedServed,
      repeats: Number(s?.repeats ?? 0),
      missed: ended ? Math.max(0, bookedN - plannedServed) : 0,
      notBooked: Math.max(0, Number(residents?.n ?? 0) - bookedN),
      ended,
    };
  });
}

/** A student booked for a meal on the date who has an allergy / diet note, with the meals they are booked for (in meal order). */
export type AllergyRow = { id: number; full_name: string; room_number: string | null; block_code: string | null; allergies: string; meals: string[] };

/** Students booked for any meal on a date who have allergies on file, so the kitchen can plan around them. */
export async function bookedAllergies(date: string): Promise<AllergyRow[]> {
  const [meals, rows] = await Promise.all([
    getMeals(),
    query<{ id: number; full_name: string; room_number: string | null; block_code: string | null; allergies: string; meal_code: string }>(
      `SELECT s.id, s.full_name, r.room_number, b.code AS block_code, s.allergies, ma.meal_code
         FROM meal_availability ma JOIN students s ON s.id = ma.student_id
         LEFT JOIN room_allocations ra ON ra.student_id = s.id AND ra.end_date IS NULL
         LEFT JOIN rooms r ON r.id = ra.room_id LEFT JOIN blocks b ON b.id = r.block_id
        WHERE ma.meal_date = ? AND ma.available = 1 AND s.status IN ('active','on_leave')
          AND s.allergies IS NOT NULL AND TRIM(s.allergies) <> ''
        ORDER BY s.full_name, s.id`,
      [date]
    ),
  ]);
  const order = new Map<string, number>(meals.map((m, i) => [m.code, i]));
  const byId = new Map<number, AllergyRow>();
  for (const r of rows) {
    const row = byId.get(r.id) ?? { id: r.id, full_name: r.full_name, room_number: r.room_number, block_code: r.block_code, allergies: r.allergies.trim(), meals: [] };
    if (!row.meals.includes(r.meal_code)) row.meals.push(r.meal_code);
    byId.set(r.id, row);
  }
  const list = [...byId.values()];
  for (const r of list) r.meals.sort((a, b) => (order.get(a) ?? 99) - (order.get(b) ?? 99));
  return list;
}
