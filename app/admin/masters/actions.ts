"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAction } from "@/lib/rbac";
import { DomainError } from "@/lib/hostel";
import { createCategory, deleteCategory, deleteMaster, getCategory, saveMaster, updateCategory, type CategoryInput } from "@/lib/masters";
import { str, type FormState } from "@/lib/utils";

export async function saveMasterAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("masters", Number(form.get("id")) ? "edit" : "add");
  const type = str(form, "type");
  if (!(await getCategory(type))) return { message: "Unknown list." };
  const id = Number(str(form, "id")) || undefined;
  try {
    await saveMaster(type, { id, label: str(form, "label"), sort: Number(str(form, "sort_order")) || 0, active: id ? form.get("is_active") === "on" : true }, session.uid);
  } catch (e) {
    if (e instanceof DomainError) return { message: e.message };
    throw e;
  }
  revalidatePath("/", "layout");
  return { ok: true, message: id ? "Saved." : "Added." };
}

export async function deleteMasterAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("masters", "delete");
  const type = str(form, "type");
  if (!(await getCategory(type))) return { message: "Unknown list." };
  try {
    await deleteMaster(type, Number(str(form, "id")), session.uid);
  } catch (e) {
    if (e instanceof DomainError) return { message: e.message };
    throw e;
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Deleted." };
}

function readCategory(form: FormData): CategoryInput {
  return {
    title: str(form, "title").replace(/\s+/g, " "),
    singular: str(form, "singular").replace(/\s+/g, " ").toLowerCase(),
    description: str(form, "description").slice(0, 255),
    group: str(form, "group").replace(/\s+/g, " "),
    showOnStudent: form.get("show_on_student") === "on",
    isRequired: form.get("is_required") === "on",
    active: form.get("is_active") !== null ? form.get("is_active") === "on" : true,
  };
}

export async function createCategoryAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("masters", "add");
  let code: string;
  try {
    code = await createCategory(readCategory(form), session.uid);
  } catch (e) {
    if (e instanceof DomainError) return { message: e.message, values: Object.fromEntries(["title", "singular", "description", "group"].map((k) => [k, str(form, k)])) };
    throw e;
  }
  revalidatePath("/", "layout");
  redirect(`/admin/masters/${code}?created=1`);
}

export async function updateCategoryAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("masters", "edit");
  try {
    await updateCategory(str(form, "code"), readCategory(form), session.uid);
  } catch (e) {
    if (e instanceof DomainError) return { message: e.message };
    throw e;
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "List settings saved." };
}

export async function deleteCategoryAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("masters", "delete");
  try {
    await deleteCategory(str(form, "code"), session.uid);
  } catch (e) {
    if (e instanceof DomainError) return { message: e.message };
    throw e;
  }
  revalidatePath("/", "layout");
  redirect("/admin/masters");
}
