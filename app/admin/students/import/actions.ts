"use server";

import { revalidatePath } from "next/cache";
import { requireAction } from "@/lib/rbac";
import { isDuplicate } from "@/lib/db";
import { audit } from "@/lib/audit";
import { checkStudentMasters, insertStudent, studentSchema } from "@/lib/student-core";
import { checkStudentExtras, saveStudentExtras } from "@/lib/masters";
import { previewImport, type PreviewRow } from "@/lib/student-import";

export type ImportState = { rows?: PreviewRow[]; error?: string; imported?: number; failed?: { row: number; message: string }[] } | null;

export async function previewImportAction(_prev: ImportState, form: FormData): Promise<ImportState> {
  await requireAction("students", "add");
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose the filled-in Excel file." };
  if (file.size > 5 * 1024 * 1024) return { error: "The file is larger than 5 MB." };
  return previewImport(await file.arrayBuffer());
}

export async function runImportAction(_prev: ImportState, form: FormData): Promise<ImportState> {
  const session = await requireAction("students", "add");
  let rows: PreviewRow[] = [];
  try {
    rows = JSON.parse(String(form.get("rows") ?? "[]"));
  } catch {
    return { error: "Please preview the file again." };
  }
  let imported = 0;
  const failed: { row: number; message: string }[] = [];
  for (const r of rows.slice(0, 500)) {
    const res = studentSchema.safeParse(r.data);
    if (!res.success) {
      failed.push({ row: r.row, message: "Has errors; fix it in the file" });
      continue;
    }
    if (Object.keys(await checkStudentMasters(res.data)).length) {
      failed.push({ row: r.row, message: "Course or department is not in Masters" });
      continue;
    }
    // Custom list values (ids) checked again on the server before saving
    const extras = new FormData();
    Object.entries(r.data).forEach(([k, v]) => k.startsWith("x_") && extras.set(k, v));
    if (Object.keys(await checkStudentExtras(extras)).length) {
      failed.push({ row: r.row, message: "A value in an extra list is missing or not in Masters" });
      continue;
    }
    try {
      const id = await insertStudent(res.data, session.uid);
      await saveStudentExtras(id, extras, false);
      imported++;
    } catch (err) {
      failed.push({ row: r.row, message: isDuplicate(err) ? "Already registered (register no, mobile or email)" : "Could not be saved" });
      if (!isDuplicate(err)) console.error("[import]", err);
    }
  }
  await audit(session.uid, "import", "students", null, { imported, failed: failed.length });
  revalidatePath("/admin", "layout");
  return { imported, failed };
}
