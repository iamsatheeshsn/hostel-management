/**
 * A small, dependency-free reading of a browser's User-Agent string, for showing
 * "Chrome on Android" style labels in the sign-in history. Not meant to be exact:
 * it only needs to tell people which kind of device signed in.
 */

export type Device = { browser: string; os: string; mobile: boolean; label: string };

function browserOf(ua: string): string {
  // Order matters: many browsers also say "Chrome" and "Safari".
  if (/\bEdg(e|A|iOS)?\//.test(ua)) return "Edge";
  if (/\b(OPR|Opera)\//.test(ua)) return "Opera";
  if (/\bSamsungBrowser\//.test(ua)) return "Samsung Internet";
  if (/\bFirefox\/|\bFxiOS\//.test(ua)) return "Firefox";
  if (/\bCriOS\//.test(ua)) return "Chrome";
  if (/\bClaude\//.test(ua)) return "Claude app";
  if (/\bChrome\//.test(ua)) return /\bwv\b/.test(ua) ? "Android app" : "Chrome";
  if (/\bSafari\//.test(ua) && /\bVersion\//.test(ua)) return "Safari";
  if (/\b(iPhone|iPad|iPod)\b/.test(ua) && /AppleWebKit/.test(ua)) return "iOS app";
  if (/\bMSIE |Trident\//.test(ua)) return "Internet Explorer";
  if (/\b(curl|Wget|python-requests|node-fetch|undici|axios|okhttp|PostmanRuntime)\b/i.test(ua)) return "Script";
  if (/\b(bot|crawler|spider)\b/i.test(ua)) return "Bot";
  return "";
}

function osOf(ua: string): string {
  if (/\bAndroid\b/.test(ua)) return "Android";
  if (/\biPad\b/.test(ua)) return "iPad";
  if (/\b(iPhone|iPod)\b/.test(ua)) return "iPhone";
  if (/\bWindows Phone\b/.test(ua)) return "Windows Phone";
  if (/\bWindows\b/.test(ua)) return "Windows";
  if (/\bCrOS\b/.test(ua)) return "ChromeOS";
  if (/\bMac OS X\b|\bMacintosh\b/.test(ua)) return "Mac";
  if (/\bLinux\b/.test(ua)) return "Linux";
  return "";
}

export function parseUserAgent(raw: string | null | undefined): Device {
  const ua = (raw ?? "").trim();
  if (!ua) return { browser: "", os: "", mobile: false, label: "Unknown device" };
  const browser = browserOf(ua);
  const os = osOf(ua);
  const mobile = /\bMobi|\bAndroid\b|\biPhone\b|\biPad\b|\biPod\b/.test(ua);
  const label = browser && os ? `${browser} on ${os}` : browser || os || "Unknown device";
  return { browser, os, mobile, label };
}
