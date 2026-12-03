// Serving rules shared by the server and the counter screen (no database code here).

/** Why a student who did not book is served anyway (QS-06). Stored on the serving as "extra: <label>". */
export const EXTRA_REASONS: Record<string, string> = {
  forgot: "Forgot to book",
  leave: "Back from leave early",
  guest: "Guest of the hostel",
  other: "Other reason",
};

/** Minutes before a meal starts / after it ends that still count as its serving time (QS-03). */
export const SERVING_GRACE_MINUTES = 30;

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.slice(0, 5).split(":").map(Number);
  return h * 60 + m;
};

/** True when `now` (HH:MM) is within the meal's serving time, allowing the grace minutes either side. */
export function inServingTime(meal: { start_time: string; end_time: string }, nowHHMM: string) {
  const t = toMin(nowHHMM);
  return t >= toMin(meal.start_time) - SERVING_GRACE_MINUTES && t <= toMin(meal.end_time) + SERVING_GRACE_MINUTES;
}
