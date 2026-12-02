"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit";
import { execute, queryOne } from "@/lib/db";
import { notify } from "@/lib/notify";
import { QUERY_TOPICS } from "@/lib/parent-queries";
import { requireAction } from "@/lib/rbac";
import { str, type FormState } from "@/lib/utils";

/** The office replies to a parent's question; the parent who asked gets an alert. */
export async function replyQuestionAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("students", "edit");
  const id = Number(str(form, "id"));
  const reply = str(form, "reply");
  if (reply.length < 2) return { errors: { reply: "Write a reply." } };
  if (reply.length > 2000) return { errors: { reply: "Please keep it under 2000 characters." } };
  const q = await queryOne<{ parent_user_id: number; student_id: number | null; topic: string; message: string }>(
    "SELECT parent_user_id, student_id, topic, message FROM parent_queries WHERE id = ?",
    [id]
  );
  if (!q) return { message: "Question not found." };
  await execute("UPDATE parent_queries SET reply = ?, replied_by = ?, replied_at = NOW(), status = 'answered' WHERE id = ?", [reply, session.uid, id]);
  await audit(session.uid, "reply", "parent_query", id);
  const short = q.message.length > 140 ? `${q.message.slice(0, 140)}…` : q.message;
  if (q.student_id) {
    await notify({
      event: "parent_query_reply",
      studentId: q.student_id,
      toParent: true,
      parentUserId: q.parent_user_id,
      subject: `Reply from the hostel office (${QUERY_TOPICS[q.topic] ?? "Question"})`,
      text: `You asked: "${short}"\n\nReply: ${reply}`,
      links: { parent: "/parent/questions" },
    });
  } else {
    // No child linked to the question: in-app alert only
    await execute(
      `INSERT INTO notifications (event, recipient_type, recipient_user_id, channel, subject, body, link, status, sent_at)
       VALUES ('parent_query_reply', 'parent', ?, 'inapp', ?, ?, '/parent/questions', 'sent', NOW())`,
      [q.parent_user_id, "Reply from the hostel office", `You asked: "${short}"\n\nReply: ${reply}`]
    );
  }
  revalidatePath("/admin/students/questions");
  revalidatePath("/admin/students");
  return { ok: true, message: "Reply sent to the parent." };
}

/** Close a question without (another) reply, e.g. it was handled by phone. */
export async function closeParentQuestionAction(form: FormData) {
  const session = await requireAction("students", "edit");
  const id = Number(str(form, "id"));
  await execute("UPDATE parent_queries SET status = 'closed' WHERE id = ?", [id]);
  await audit(session.uid, "close", "parent_query", id);
  revalidatePath("/admin/students/questions");
  revalidatePath("/admin/students");
}
