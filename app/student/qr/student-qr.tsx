"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { Loader2, RefreshCw, ShieldAlert, Smartphone, Sun, WifiOff } from "lucide-react";
import { b64urlDecode, currentSlot, makeToken } from "@/lib/qr-token";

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

export function StudentQr({ studentId }: { studentId: number }) {
  const cacheKey = `hms_qr_key_${studentId}`;
  const [key, setKey] = useState<Key | null>(null);
  const [error, setError] = useState<{ text: string; device?: boolean } | null>(null);
  const [offline, setOffline] = useState(false);
  const [svg, setSvg] = useState("");
  const [left, setLeft] = useState(30);
  const lastSlot = useRef(-1);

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

  useEffect(() => {
    if (!key) return;
    const secret = b64urlDecode(key.secret);
    const tick = () => {
      const now = Date.now();
      const slot = currentSlot(key.slotSeconds, now);
      setLeft(Math.ceil(key.slotSeconds - ((now / 1000) % key.slotSeconds)));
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
      <div className="relative mx-auto aspect-square w-full max-w-[290px] rounded-[22px] p-3 ring-1 ring-line">
        {/* corner marks */}
        <span className="absolute left-0 top-0 size-6 rounded-tl-[22px] border-l-[3px] border-t-[3px] border-brand-500" aria-hidden />
        <span className="absolute right-0 top-0 size-6 rounded-tr-[22px] border-r-[3px] border-t-[3px] border-brand-500" aria-hidden />
        <span className="absolute bottom-0 left-0 size-6 rounded-bl-[22px] border-b-[3px] border-l-[3px] border-brand-500" aria-hidden />
        <span className="absolute bottom-0 right-0 size-6 rounded-br-[22px] border-b-[3px] border-r-[3px] border-brand-500" aria-hidden />
        <div className="size-full [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} aria-label="Your meal QR code" role="img" />
      </div>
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
