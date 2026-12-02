"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { execute, queryOne } from "@/lib/db";
import { notify } from "@/lib/notify";
import { myChildren } from "@/lib/parent";
import { QUERY_TOPICS } from "@/lib/parent-queries";
import { str, type FormState } from "@/lib/utils";

/** A parent sends a question to the hostel office; the office is alerted. */
export async function askQuestionAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireRole("parent");
  const kids = await myChildren(session.uid);
  const childId = Number(str(form, "student_id")) || kids[0]?.id || null;
  const child = kids.find((k) => k.id === childId) ?? null;
  const topic = str(form, "topic");
  const message = str(form, "message");
  const errors: Record<string, string> = {};
  if (!QUERY_TOPICS[topic]) errors.topic = "Choose what it is about.";
  if (message.length < 5) errors.message = "Write your question.";
  else if (message.length > 2000) errors.message = "Please keep it under 2000 characters.";
  if (childId && !child) errors.student_id = "Choose your child.";
  if (Object.keys(errors).length) return { errors, values: { topic, message } };

  // A few questions a day is plenty; this stops accidental repeats
  const recent = await queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM parent_queries WHERE parent_user_id = ? AND created_at > NOW() - INTERVAL 1 DAY", [session.uid]);
  if (Number(recent?.n ?? 0) >= 10) return { message: "You've sent 10 questions today. Please wait for a reply or call the warden." };

  const res = await execute("INSERT INTO parent_queries (parent_user_id, student_id, topic, message) VALUES (?, ?, ?, ?)", [session.uid, child?.id ?? null, topic, message]);
  await audit(session.uid, "ask", "parent_query", res.insertId, { topic });
  await notify({
    event: "parent_query",
    studentId: child?.id ?? null,
    toAdmins: true,
    subject: `Question from ${session.name}${child ? ` (parent of ${child.full_name})` : ""}`,
    text: `${QUERY_TOPICS[topic]}: ${message}`,
    links: { staff: "/admin/students/questions" },
  });
  revalidatePath("/parent/questions");
  return { ok: true, message: "Sent. The hostel office will reply here, and you'll get an alert." };
}

/** The parent marks an answered question as done. */
export async function closeQuestionAction(form: FormData) {
  const session = await requireRole("parent");
  const id = Number(str(form, "id"));
  await execute("UPDATE parent_queries SET status = 'closed' WHERE id = ? AND parent_user_id = ?", [id, session.uid]);
  revalidatePath("/parent/questions");
}
