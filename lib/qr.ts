// Server-side QR secret derivation and token verification.
import crypto from "node:crypto";
import { hmac } from "@noble/hashes/hmac";
import { sha256 } from "@noble/hashes/sha256";
import { currentSlot, parseToken, signSlot } from "./qr-token";

/** secret = HMAC-SHA256(QR_MASTER_KEY, mobile|email|studentId|salt). Never stored; derived on demand. */
export function studentSecret(s: { id: number; mobile: string; email: string; qr_salt: string }) {
  const key = process.env.QR_MASTER_KEY;
  if (!key) throw new Error("QR_MASTER_KEY is not set");
  return hmac(sha256, new TextEncoder().encode(key), new TextEncoder().encode(`${s.mobile}|${s.email.toLowerCase()}|${s.id}|${s.qr_salt}`));
}

export type VerifyResult =
  | { ok: true; studentId: number }
  | { ok: false; reason: "invalid" | "expired" | "bad_signature"; studentId?: number };

export function verifyToken(
  token: string,
  lookup: (studentId: number) => { id: number; mobile: string; email: string; qr_salt: string } | null,
  slotSeconds = 30,
  skewSlots = 1
): VerifyResult {
  const t = parseToken(token);
  if (!t) return { ok: false, reason: "invalid" };
  const now = currentSlot(slotSeconds);
  if (Math.abs(now - t.slot) > skewSlots) return { ok: false, reason: "expired", studentId: t.studentId };
  const student = lookup(t.studentId);
  if (!student) return { ok: false, reason: "invalid" };
  const expected = signSlot(studentSecret(student), t.studentId, t.slot);
  const a = Buffer.from(expected);
  const b = Buffer.from(t.signature);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { ok: false, reason: "bad_signature", studentId: t.studentId };
  return { ok: true, studentId: t.studentId };
}
