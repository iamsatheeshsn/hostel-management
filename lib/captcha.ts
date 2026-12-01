/**
 * Google reCAPTCHA v2 ("I'm not a robot" checkbox) on the sign-in pages of every portal except the
 * student and parent apps. Switched on when both keys are set:
 *   RECAPTCHA_SITE_KEY   – public, shown in the page
 *   RECAPTCHA_SECRET_KEY – private, used here to check the answer with Google
 * Keys are created at https://www.google.com/recaptcha/admin (type: Challenge v2, checkbox).
 */
export const captchaSiteKey = () => (process.env.RECAPTCHA_SECRET_KEY ? process.env.RECAPTCHA_SITE_KEY?.trim() || null : null);

/** Asks Google whether the checkbox answer is genuine. Returns false when it isn't (or can't be checked). */
export async function verifyCaptcha(token: string | null, ip: string | null): Promise<boolean> {
  const secret = process.env.RECAPTCHA_SECRET_KEY?.trim();
  if (!secret) return true; // captcha switched off
  if (!token) return false;
  try {
    const body = new URLSearchParams({ secret, response: token });
    if (ip) body.set("remoteip", ip);
    const res = await fetch("https://www.google.com/recaptcha/api/siteverify", { method: "POST", body, cache: "no-store", signal: AbortSignal.timeout(8000) });
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}
