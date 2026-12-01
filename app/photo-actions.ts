"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { requireAction } from "@/lib/rbac";
import { queryOne } from "@/lib/db";
import { setUserPhoto } from "@/lib/user-photo";
import type { FormState } from "@/lib/utils";

/** Any signed-in user (except students, whose photo is set by the office) changes their own photo. */
export async function updateMyPhotoAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session) return { message: "Please sign in again." };
  if (session.role === "student") return { message: "Your photo is set by the hostel office. Ask them to change it." };
  if (form.get("remove_photo") !== "1" && !(form.get("photo") instanceof File && (form.get("photo") as File).size > 0))
    return { errors: { photo: "Choose a photo first." } };
  const error = await setUserPhoto(session.uid, form, session.uid);
  if (error) return { errors: { photo: error } };
  revalidatePath("/", "layout");
  return { ok: true, message: form.get("remove_photo") === "1" ? "Photo removed." : "Photo saved." };
}

/** The hostel office sets the photo of a staff member or a parent. */
export async function setUserPhotoAction(_prev: FormState, form: FormData): Promise<FormState> {
  const id = Number(form.get("user_id"));
  const target = await queryOne<{ role: string }>("SELECT role FROM users WHERE id = ?", [id]);
  // Parents' photos belong with the student's details; staff photos with Staff & users
  const session = await requireAction(target?.role === "parent" ? "students" : "users", "edit");
  if (!target || target.role === "student") return { message: "This account's photo can't be changed here." };
  if (form.get("remove_photo") !== "1" && !(form.get("photo") instanceof File && (form.get("photo") as File).size > 0))
    return { errors: { photo: "Choose a photo first." } };
  const error = await setUserPhoto(id, form, session.uid);
  if (error) return { errors: { photo: error } };
  revalidatePath("/", "layout");
  return { ok: true, message: form.get("remove_photo") === "1" ? "Photo removed." : "Photo saved." };
}
