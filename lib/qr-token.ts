// Isomorphic (browser + server) helpers for the rotating meal QR token.
// Token format: HMS1.<studentId>.<slot>.<signature>
//   slot      = floor(unixSeconds / slotSeconds)
//   signature = first 16 bytes of HMAC-SHA256(studentSecret, "<studentId>.<slot>"), base64url
// Pure JS (no WebCrypto) so it also works on phones opened over plain http on a LAN.
import { hmac } from "@noble/hashes/hmac";
import { sha256 } from "@noble/hashes/sha256";

export const TOKEN_PREFIX = "HMS1";

export function b64urlEncode(bytes: Uint8Array) {
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  const b64 = typeof btoa === "function" ? btoa(bin) : Buffer.from(bin, "binary").toString("base64");
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function b64urlDecode(s: string) {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = typeof atob === "function" ? atob(b64) : Buffer.from(b64, "base64").toString("binary");
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export function signSlot(secret: Uint8Array, studentId: number, slot: number) {
  const mac = hmac(sha256, secret, new TextEncoder().encode(`${studentId}.${slot}`));
  return b64urlEncode(mac.slice(0, 16));
}

export function currentSlot(slotSeconds = 10, nowMs = Date.now()) {
  return Math.floor(nowMs / 1000 / slotSeconds);
}

export function makeToken(secret: Uint8Array, studentId: number, slot: number) {
  return `${TOKEN_PREFIX}.${studentId}.${slot}.${signSlot(secret, studentId, slot)}`;
}

export function parseToken(token: string) {
  const parts = token.trim().split(".");
  if (parts.length !== 4 || parts[0] !== TOKEN_PREFIX) return null;
  const studentId = Number(parts[1]);
  const slot = Number(parts[2]);
  if (!Number.isInteger(studentId) || !Number.isInteger(slot) || studentId <= 0) return null;
  return { studentId, slot, signature: parts[3] };
}
