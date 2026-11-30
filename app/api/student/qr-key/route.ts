import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { execute, queryOne } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { studentSecret } from "@/lib/qr";
import { b64urlEncode } from "@/lib/qr-token";

export const dynamic = "force-dynamic";

/**
 * Gives the student's phone its QR signing key. The first phone that asks is bound to the account;
 * other phones are refused until the admin resets the binding.
 */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session || session.role !== "student") return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { deviceId?: string };
  const deviceId = String(body.deviceId ?? "");
  if (!/^[A-Za-z0-9-]{16,64}$/.test(deviceId)) return NextResponse.json({ error: "Invalid device." }, { status: 400 });

  const s = await queryOne<{ id: number; mobile: string; email: string; qr_salt: string; status: string; device_id: string | null }>(
    "SELECT id, mobile, email, qr_salt, status, device_id FROM students WHERE user_id = ?",
    [session.uid]
  );
  if (!s) return NextResponse.json({ error: "Student record not found." }, { status: 404 });
  if (!["active", "on_leave"].includes(s.status)) return NextResponse.json({ error: "Your hostel account is not active." }, { status: 403 });

  if (!s.device_id) {
    await execute("UPDATE students SET device_id = ?, device_bound_at = NOW() WHERE id = ? AND device_id IS NULL", [deviceId, s.id]);
  } else if (s.device_id !== deviceId) {
    return NextResponse.json(
      { error: "Your meal QR is registered to another phone. Ask the hostel office to reset it.", code: "other_device" },
      { status: 409 }
    );
  }

  const settings = await getSettings();
  return NextResponse.json(
    { studentId: s.id, secret: b64urlEncode(studentSecret(s)), slotSeconds: Number(settings.qr_slot_seconds) || 30 },
    { headers: { "Cache-Control": "no-store" } }
  );
}
