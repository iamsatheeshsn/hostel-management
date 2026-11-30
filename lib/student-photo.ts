import { execute, queryOne } from "./db";
import { deleteUpload, formFiles, saveUpload, UploadError } from "./uploads";

/**
 * Stores the photo picked on the student form (if any). Call before saving the student so a bad
 * file can be reported on the form; then call `applyStudentPhoto` once the student is saved.
 */
export async function takePhoto(form: FormData): Promise<{ path: string | null; remove: boolean; error?: string }> {
  const remove = form.get("remove_photo") === "1";
  const [file] = formFiles(form, "photo");
  if (!file) return { path: null, remove };
  try {
    const saved = await saveUpload(file, "students", { imagesOnly: true });
    return { path: saved.path, remove: false };
  } catch (err) {
    if (err instanceof UploadError) return { path: null, remove, error: err.message };
    throw err;
  }
}

/** Puts the new photo on the student (or removes it) and deletes the old file. */
export async function applyStudentPhoto(studentId: number, photo: { path: string | null; remove: boolean }) {
  if (!photo.path && !photo.remove) return;
  const old = await queryOne<{ photo_path: string | null }>("SELECT photo_path FROM students WHERE id = ?", [studentId]);
  await execute("UPDATE students SET photo_path = ? WHERE id = ?", [photo.path, studentId]);
  if (old?.photo_path && old.photo_path !== photo.path) await deleteUpload(old.photo_path);
}
