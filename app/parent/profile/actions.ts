"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { execute } from "@/lib/db";
import { str, type FormState } from "@/lib/utils";

/** PP-09: the parent chooses WhatsApp, email or both for optional alerts. */
export async function saveAlertChannelsAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireRole("parent");
  const value = str(form, "alert_channels");
  if (!["both", "whatsapp", "email"].includes(value)) return { message: "Choose how you want to get alerts." };
  await execute("UPDATE parents SET alert_channels = ? WHERE user_id = ?", [value, session.uid]);
  await audit(session.uid, "alert_channels", "user", session.uid, { alert_channels: value });
  revalidatePath("/parent/profile");
  return { ok: true, message: value === "both" ? "You'll get alerts by WhatsApp and email." : value === "whatsapp" ? "You'll get alerts by WhatsApp." : "You'll get alerts by email." };
}
