"use client";

import { useEffect, useRef, useState } from "react";

type Grecaptcha = {
  render: (el: HTMLElement, opts: { sitekey: string; theme?: "light" | "dark"; callback?: () => void; "expired-callback"?: () => void }) => number;
  reset: (id?: number) => void;
};
declare global {
  interface Window {
    grecaptcha?: Grecaptcha;
    __hmsRecaptchaReady?: () => void;
  }
}

let loading: Promise<void> | null = null;
function loadScript() {
  if (window.grecaptcha?.render) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    window.__hmsRecaptchaReady = () => resolve();
    const s = document.createElement("script");
    s.src = "https://www.google.com/recaptcha/api.js?onload=__hmsRecaptchaReady&render=explicit";
    s.async = true;
    s.defer = true;
    s.onerror = () => {
      loading = null;
      reject(new Error("reCAPTCHA could not load"));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/** Google draws the checkbox at a fixed 304 × 78 px; it is scaled to the width of the form fields. */
const WIDGET_W = 304;
const WIDGET_H = 78;

/**
 * Google's "I'm not a robot" checkbox. It adds a hidden `g-recaptcha-response` field to the form it
 * sits in. `resetKey` changes after every failed sign-in, because an answer can be used only once.
 */
export function Recaptcha({ siteKey, resetKey }: { siteKey: string; resetKey?: unknown }) {
  const frame = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<number | null>(null);
  const [scale, setScale] = useState(1);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadScript()
      .then(() => {
        if (cancelled || !box.current || widget.current !== null || !window.grecaptcha) return;
        widget.current = window.grecaptcha.render(box.current, { sitekey: siteKey, theme: "light" });
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [siteKey]);

  useEffect(() => {
    if (resetKey !== undefined && widget.current !== null) window.grecaptcha?.reset(widget.current);
  }, [resetKey]);

  // Follow the width of the form (the sign-in card narrows on phones)
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const fit = () => el.clientWidth && setScale(el.clientWidth / WIDGET_W);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (failed) {
    return <p className="text-center text-xs text-muted">The security check could not load. Check your internet connection and reload the page.</p>;
  }
  return (
    <div ref={frame} className="relative w-full" style={{ height: WIDGET_H * scale }}>
      <div ref={box} className="absolute left-0 top-0 origin-top-left" style={{ width: WIDGET_W, height: WIDGET_H, transform: `scale(${scale})` }} />
    </div>
  );
}
