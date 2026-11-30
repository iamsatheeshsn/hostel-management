import { execute, queryOne } from "./db";
import { audit } from "./audit";
import { deleteUpload, formFiles, saveUpload, UploadError } from "./uploads";

/**
 * SQL for an account's photo version (null when there is none), for `u` = users.
 * Students' photos live on the student record; this returns that version for student accounts.
 */
export const USER_PHOTO_V = (u = "u") =>
  `IF(${u}.role = 'student',
      (SELECT IF(st.photo_path IS NULL, NULL, UNIX_TIMESTAMP(st.updated_at)) FROM students st WHERE st.user_id = ${u}.id),
      IF(${u}.photo_path IS NULL, NULL, UNIX_TIMESTAMP(${u}.photo_updated_at)))`;

/** Photo version of one account, for the top bar and the account page. */
export async function userPhotoV(userId: number) {
  const r = await queryOne<{ v: number | null }>(`SELECT ${USER_PHOTO_V("u")} AS v FROM users u WHERE u.id = ?`, [userId]);
  return r?.v ?? null;
}

/**
 * Saves the photo picked in a form (field `photo`) on a non-student account, or removes it when
 * `remove_photo=1`. Returns an error message for a bad file, or null. Deletes the old file.
 */
export async function setUserPhoto(userId: number, form: FormData, byUser: number): Promise<string | null> {
  const target = await queryOne<{ role: string; photo_path: string | null }>("SELECT role, photo_path FROM users WHERE id = ?", [userId]);
  if (!target) return "Account not found.";
  if (target.role === "student") return "Student photos are changed on the student's record by the hostel office.";
  const [file] = formFiles(form, "photo");
  const remove = form.get("remove_photo") === "1";
  if (!file && !remove) return null;
  let path: string | null = null;
  if (file) {
    try {
      path = (await saveUpload(file, "users", { imagesOnly: true })).path;
    } catch (err) {
      if (err instanceof UploadError) return err.message;
      throw err;
    }
  }
  await execute("UPDATE users SET photo_path = ?, photo_updated_at = IF(? IS NULL, NULL, NOW()) WHERE id = ?", [path, path, userId]);
  if (target.photo_path && target.photo_path !== path) await deleteUpload(target.photo_path);
  await audit(byUser, path ? "photo" : "photo_removed", "user", userId, {});
  return null;
}
