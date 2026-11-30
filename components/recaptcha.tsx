"use client";

import { useEffect, useRef } from "react";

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

/**
 * Google's "I'm not a robot" checkbox. It adds a hidden `g-recaptcha-response` field to the form it
 * sits in. `resetKey` changes after every failed sign-in, because an answer can be used only once.
 */
export function Recaptcha({ siteKey, resetKey }: { siteKey: string; resetKey?: unknown }) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadScript()
      .then(() => {
        if (cancelled || !box.current || widget.current !== null || !window.grecaptcha) return;
        widget.current = window.grecaptcha.render(box.current, { sitekey: siteKey, theme: "light" });
      })
      .catch(() => {
        if (box.current) box.current.textContent = "The security check could not load. Check your internet connection and reload the page.";
      });
    return () => {
      cancelled = true;
    };
  }, [siteKey]);

  useEffect(() => {
    if (resetKey !== undefined && widget.current !== null) window.grecaptcha?.reset(widget.current);
  }, [resetKey]);

  // The widget is 304 × 78 px; keep that space so the form doesn't jump while it loads
  return <div ref={box} className="flex min-h-[78px] justify-center text-xs text-muted" />;
}
