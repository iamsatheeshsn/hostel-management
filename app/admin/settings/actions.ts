"use server";

import { revalidatePath } from "next/cache";
import { requireAction } from "@/lib/rbac";
import { execute, transaction } from "@/lib/db";
import { audit } from "@/lib/audit";
import { getMeals } from "@/lib/meals";
import { str, type FormState } from "@/lib/utils";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function saveSettingsAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("settings", "edit");
  const college = str(form, "college_name");
  const cutoff = str(form, "headcount_cutoff");
  const premark = form.get("student_premark") === "on" ? "1" : "0";
  const errors: Record<string, string> = {};
  if (college.length < 2) errors.college_name = "Enter the college / hostel name.";
  if (!TIME.test(cutoff)) errors.headcount_cutoff = "Use HH:MM (24-hour).";

  const meals = await getMeals();
  const times = meals.map((m) => ({ code: m.code, start: str(form, `${m.code}_start`), end: str(form, `${m.code}_end`) }));
  for (const t of times) {
    if (!TIME.test(t.start) || !TIME.test(t.end)) errors[`${t.code}_start`] = "Use HH:MM.";
    else if (t.start >= t.end) errors[`${t.code}_start`] = "Start must be before end.";
  }
  for (let i = 1; i < times.length; i++) {
    if (!errors[`${times[i].code}_start`] && times[i].start < times[i - 1].end) errors[`${times[i].code}_start`] = "Overlaps the previous meal.";
  }
  const waMode = str(form, "whatsapp_mode");
  const missedMode = str(form, "notify_missed_meal");
  const grace = Number(str(form, "leave_grace_minutes"));
  if (!["off", "click_to_chat", "api"].includes(waMode)) errors.whatsapp_mode = "Choose a WhatsApp mode.";
  if (!["instant", "digest", "off"].includes(missedMode)) errors.notify_missed_meal = "Choose when to send missed-meal alerts.";
  if (!Number.isInteger(grace) || grace < 0 || grace > 720) errors.leave_grace_minutes = "Between 0 and 720 minutes.";
  if (Object.keys(errors).length) return { message: "Please fix the highlighted fields.", errors };

  await transaction(async (conn) => {
    const set = (k: string, v: string) => execute("INSERT INTO settings (`key`, `value`) VALUES (?, ?) ON DUPLICATE KEY UPDATE `value` = VALUES(`value`)", [k, v], conn);
    await set("college_name", college);
    await set("headcount_cutoff", cutoff);
    await set("student_premark", premark);
    await set("whatsapp_mode", waMode);
    await set("notify_missed_meal", missedMode);
    await set("leave_grace_minutes", String(grace));
    for (const k of ["notify_leave", "notify_movement", "notify_absent_parent", "notify_overdue"]) await set(k, form.get(k) === "on" ? "1" : "0");
    const template = str(form, "whatsapp_template");
    if (/^[a-z0-9_]{1,60}$/.test(template)) await set("whatsapp_template", template);
    for (const t of times) await execute("UPDATE meal_types SET start_time = ?, end_time = ? WHERE code = ?", [t.start, t.end, t.code], conn);
    await audit(session.uid, "update", "settings", null, { college, cutoff, premark, times }, conn);
  });
  revalidatePath("/", "layout");
  return { ok: true, message: "Settings saved." };
}
