"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { Fingerprint, Loader2, RefreshCw, ShieldAlert, Smartphone, Sun, WifiOff } from "lucide-react";
import { b64urlDecode, currentSlot, makeToken } from "@/lib/qr-token";
import { cn } from "@/lib/utils";

type Key = { studentId: number; secret: string; slotSeconds: number };

function deviceId() {
  const k = "hms_device_id";
  let id = localStorage.getItem(k);
  if (!id) {
    const bytes = new Uint8Array(16);
    (globalThis.crypto ?? { getRandomValues: (a: Uint8Array) => a.map(() => Math.floor(Math.random() * 256)) }).getRandomValues(bytes);
    id = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(k, id);
  }
  return id;
}

/** A blurred stand-in shown while the code is hidden (it is not a valid code). */
const DECOY = (() => {
  let cells = "";
  let n = 7;
  for (let y = 0; y < 25; y++)
    for (let x = 0; x < 25; x++) {
      n = (n * 1103515245 + 12345) & 0x7fffffff;
      if (n % 7 < 3) cells += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
    }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 25 25" fill="#1d1428">${cells}</svg>`;
})();

export function StudentQr({ studentId }: { studentId: number }) {
  const cacheKey = `hms_qr_key_${studentId}`;
  const [key, setKey] = useState<Key | null>(null);
  const [error, setError] = useState<{ text: string; device?: boolean } | null>(null);
  const [offline, setOffline] = useState(false);
  const [svg, setSvg] = useState("");
  const [left, setLeft] = useState(10);
  const lastSlot = useRef(-1);
  // The code shows only while the student presses and holds it, so it is hard to screenshot or share
  const [shown, setShown] = useState(false);
  const [now, setNow] = useState(() => new Date());

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch("/api/student/qr-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceId: deviceId() }),
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        localStorage.removeItem(cacheKey);
        setKey(null);
        setError({ text: data.error ?? "Could not load your QR code.", device: data.code === "other_device" });
        return;
      }
      localStorage.setItem(cacheKey, JSON.stringify(data));
      setOffline(false);
      setKey(data);
    } catch {
      // Network problem: fall back to the key saved on this phone
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        setKey(JSON.parse(cached));
        setOffline(true);
      } else setError({ text: "You're offline and this phone hasn't loaded your QR before. Connect once to set it up." });
    }
  }, [cacheKey]);

  useEffect(() => {
    load();
  }, [load]);

  // Keep the screen awake while the QR is shown
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {});
    return () => {
      lock?.release().catch(() => {});
    };
  }, []);

  // Hide the code whenever the app isn't on screen (app switcher, another window, a screenshot key)
  useEffect(() => {
    const hide = () => setShown(false);
    const onVisibility = () => document.visibilityState !== "visible" && hide();
    const onKey = (e: KeyboardEvent) => e.key === "PrintScreen" && hide();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", hide);
    window.addEventListener("pagehide", hide);
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", hide);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
    };
  }, []);

  useEffect(() => {
    if (!key) return;
    const secret = b64urlDecode(key.secret);
    const tick = () => {
      const now = Date.now();
      const slot = currentSlot(key.slotSeconds, now);
      setLeft(Math.ceil(key.slotSeconds - ((now / 1000) % key.slotSeconds)));
      setNow(new Date(now));
      if (slot !== lastSlot.current) {
        lastSlot.current = slot;
        QRCode.toString(makeToken(secret, key.studentId, slot), { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#1d1428", light: "#ffffff" } }).then(setSvg);
      }
    };
    tick();
    const t = setInterval(tick, 250);
    return () => clearInterval(t);
  }, [key]);

  if (error)
    return (
      <div className="py-4 text-center">
        <div className="mx-auto grid size-16 place-items-center rounded-[22px] bg-rose-50 text-rose-500 ring-1 ring-rose-100">{error.device ? <Smartphone className="size-7" /> : <ShieldAlert className="size-7" />}</div>
        <p className="mt-4 text-lg font-semibold text-body">{error.device ? "Different phone" : "QR not available"}</p>
        <p className="mx-auto mt-1 max-w-xs text-sm text-muted">{error.text}</p>
        <button onClick={load} className="mt-5 inline-flex h-11 items-center gap-2 rounded-2xl bg-ink-900 px-5 text-sm font-bold text-white transition active:scale-95">
          <RefreshCw className="size-4" /> Try again
        </button>
      </div>
    );

  if (!key || !svg)
    return (
      <div className="grid aspect-square place-items-center rounded-3xl bg-canvas">
        <Loader2 className="size-8 animate-spin text-brand-500" />
      </div>
    );

  const slotSeconds = key.slotSeconds;
  const r = 46;
  const c = 2 * Math.PI * r;
  return (
    <div className="space-y-4">
      {/* The code itself is never touched, so nothing covers it while the counter phone scans it */}
      <div
        onContextMenu={(e) => e.preventDefault()}
        onDragStart={(e) => e.preventDefault()}
        aria-label={shown ? "Your meal QR code" : "Your meal QR code is hidden. Hold the button below to show it."}
        role="img"
        className={cn(
          "relative mx-auto aspect-square w-full max-w-[290px] select-none overflow-hidden rounded-[22px] p-3 ring-1 transition [-webkit-touch-callout:none]",
          shown ? "ring-brand-300" : "ring-line"
        )}
      >
        {/* corner marks */}
        <span className="absolute left-0 top-0 size-6 rounded-tl-[22px] border-l-[3px] border-t-[3px] border-brand-500" aria-hidden />
        <span className="absolute right-0 top-0 size-6 rounded-tr-[22px] border-r-[3px] border-t-[3px] border-brand-500" aria-hidden />
        <span className="absolute bottom-0 left-0 size-6 rounded-bl-[22px] border-b-[3px] border-l-[3px] border-brand-500" aria-hidden />
        <span className="absolute bottom-0 right-0 size-6 rounded-br-[22px] border-b-[3px] border-r-[3px] border-brand-500" aria-hidden />
        {shown ? (
          // The real code is in the page only while it is held
          <div className="pointer-events-none size-full [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
        ) : (
          <>
            <div className="pointer-events-none size-full scale-110 opacity-60 blur-[10px] [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: DECOY }} aria-hidden />
            <div className="pointer-events-none absolute inset-0 grid place-items-center bg-white/40">
              <div className="flex flex-col items-center px-6 text-center">
                <span className="grid size-12 place-items-center rounded-full bg-white text-brand-600 shadow-md ring-1 ring-line">
                  <Fingerprint className="size-6" />
                </span>
                <p className="mt-2.5 text-[15px] font-bold text-ink-900">Code hidden</p>
                <p className="text-xs font-medium text-muted">Hold the button below to show it</p>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Hold here (below the code) to show it */}
      <button
        type="button"
        aria-pressed={shown}
        onPointerDown={(e) => {
          try {
            e.currentTarget.setPointerCapture(e.pointerId); // keep it shown if the thumb slides a little
          } catch {}
          setShown(true);
        }}
        onPointerUp={() => setShown(false)}
        onPointerCancel={() => setShown(false)}
        onLostPointerCapture={() => setShown(false)}
        onKeyDown={(e) => (e.key === " " || e.key === "Enter") && (e.preventDefault(), setShown(true))}
        onKeyUp={(e) => (e.key === " " || e.key === "Enter") && setShown(false)}
        onBlur={() => setShown(false)}
        onContextMenu={(e) => e.preventDefault()}
        className={cn(
          "relative flex h-16 w-full touch-none select-none items-center justify-center gap-3 overflow-hidden rounded-2xl text-[15px] font-bold text-white outline-none transition [-webkit-touch-callout:none] focus-visible:ring-4 focus-visible:ring-brand-300",
          shown ? "scale-[0.98] bg-gradient-to-r from-emerald-500 to-emerald-600 shadow-inner" : "bg-gradient-to-r from-brand-500 to-brand-700 shadow-lg shadow-brand-600/30"
        )}
      >
        <span className="relative grid size-9 place-items-center">
          {!shown && <span className="absolute inset-0 animate-ping rounded-full bg-white/30" />}
          <Fingerprint className="relative size-6" />
        </span>
        {shown ? "Showing · keep holding" : "Press and hold to show"}
      </button>
      <p className="flex items-center justify-center gap-2 text-[13px] font-semibold text-body" aria-live="off">
        <span className={cn("size-2 rounded-full", shown ? "animate-pulse bg-emerald-500" : "bg-ink-300")} />
        <span className="num tabular-nums">{now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>
        <span className="text-muted">· {shown ? "live" : "hidden"}</span>
      </p>
      <div className="flex items-center justify-center gap-3">
        <div className="relative size-11">
          <svg viewBox="0 0 100 100" className="size-11 -rotate-90">
            <circle cx="50" cy="50" r={r} className="fill-none stroke-brand-100" strokeWidth="9" />
            <circle cx="50" cy="50" r={r} className="fill-none stroke-brand-600 transition-all duration-300" strokeWidth="9" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - left / slotSeconds)} />
          </svg>
          <span className="num absolute inset-0 grid place-items-center text-[13px] font-bold text-brand-700">{left}</span>
        </div>
        <p className="text-sm font-medium text-muted">
          New code in <span className="num font-semibold text-body">{left}s</span>
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2 text-[11.5px] font-semibold">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-canvas px-3 py-1.5 text-muted ring-1 ring-line">
          <Sun className="size-3.5" /> Brightness up
        </span>
        {offline && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron-100 px-3 py-1.5 text-saffron-700">
            <WifiOff className="size-3.5" /> Offline: still works
          </span>
        )}
      </div>
    </div>
  );
}
