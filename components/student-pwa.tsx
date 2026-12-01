"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Download, EllipsisVertical, MonitorDown, Share, SquarePlus, X } from "lucide-react";

/** The two installable apps: the student app and the parent app. */
export type AppKind = "student" | "parent";
const APP_NAME: Record<AppKind, { home: string; banner: string }> = {
  student: { home: "C.A.T", banner: "C.A.T Hostel app" },
  parent: { home: "C.A.T Parent", banner: "C.A.T Parent app" },
};

/**
 * Registers the apps' service worker for the whole site (the worker itself only handles student
 * and parent pages), so the sign-in pages at /login/student and /login/parent are part of the apps.
 * In development the worker is registered too, so the app can be installed while testing,
 * but it doesn't cache any code there. Also removes the older registration that only covered /student.
 */
export function useStudentServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const script = process.env.NODE_ENV === "production" ? "/sw.js" : "/sw.js?mode=dev";
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.filter((r) => new URL(r.scope).pathname.replace(/\/$/, "") === "/student").map((r) => r.unregister())))
      .catch(() => {})
      .finally(() => navigator.serviceWorker.register(script, { scope: "/" }).catch(() => {}));
  }, []);
}

export function StudentServiceWorker() {
  useStudentServiceWorker();
  return null;
}

/** The same registration under a neutral name, for the parent app. */
export const useAppServiceWorker = useStudentServiceWorker;
export function AppServiceWorker() {
  useStudentServiceWorker();
  return null;
}

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
type InstallWindow = Window & { __hmsInstall?: InstallEvent | null; __hmsInstalled?: boolean };

/**
 * Put this inline script on the page (it runs while the page is still loading). Browsers offer
 * installation once, often before the page's JavaScript is ready, so the offer is kept for later.
 */
export const CAPTURE_INSTALL_SCRIPT = `(function(){
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); window.__hmsInstall = e; window.dispatchEvent(new Event('hms-installable')); });
  window.addEventListener('appinstalled', function () { window.__hmsInstall = null; window.__hmsInstalled = true; window.dispatchEvent(new Event('hms-installed')); });
})();`;

type Platform = "ios" | "android" | "chrome" | "edge" | "safari" | "firefox" | "other";

function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/android/i.test(ua)) return "android";
  if (/firefox|fxios/i.test(ua)) return "firefox";
  if (/edg\//i.test(ua)) return "edge";
  if (/chrome|chromium|crios/i.test(ua)) return "chrome";
  if (/safari/i.test(ua)) return "safari";
  return "other";
}

/** Step-by-step install instructions for browsers that can't install with one tap. */
function HelpSteps({ platform, app }: { platform: Platform; app: AppKind }) {
  const name = APP_NAME[app].home;
  const b = (t: string) => <b className="text-white">{t}</b>;
  const steps: React.ReactNode[] =
    platform === "ios"
      ? [
          <>Tap <Share className="inline size-3.5 text-white" /> {b("Share")} (bottom of Safari, or top right on iPad)</>,
          <>Scroll down and choose <SquarePlus className="inline size-3.5 text-white" /> {b("Add to Home Screen")}</>,
          <>Tap {b("Add")}, then open {name} from your home screen</>,
        ]
      : platform === "android"
        ? [
            <>Tap the <EllipsisVertical className="inline size-3.5 text-white" /> {b("menu")} at the top right of the browser</>,
            <>Choose {b("Install app")} or {b("Add to Home screen")}</>,
            <>Confirm, then open {name} from your home screen</>,
          ]
        : platform === "chrome"
          ? [
              <>Click the <MonitorDown className="inline size-3.5 text-white" /> {b("install icon")} at the right end of the address bar</>,
              <>
                Or open the <EllipsisVertical className="inline size-3.5 text-white" /> menu → {b("Cast, save and share")} → {b("Install page as app")}
              </>,
            ]
          : platform === "edge"
            ? [
                <>Click the {b("App available")} icon in the address bar</>,
                <>Or open the {b("…")} menu → {b("Apps")} → {b("Install this site as an app")}</>,
              ]
            : platform === "safari"
              ? [<>In the menu bar choose {b("File")} → {b("Add to Dock")}</>]
              : platform === "firefox"
                ? [<>Firefox on a computer can&apos;t install apps. Open this page in {b("Chrome")} or {b("Edge")}, or on your phone.</>]
                : [<>Open your browser&apos;s menu and choose {b("Install app")} or {b("Add to Home screen")}</>];
  return (
    <div className="mt-2.5 border-t border-white/10 px-1.5 pb-1 pt-2.5 text-xs leading-relaxed text-ink-300">
      <ol className="space-y-1.5">
        {steps.map((s, i) => (
          <li key={i} className="flex gap-1.5">
            {steps.length > 1 && <span className="font-semibold text-saffron-300">{i + 1}.</span>}
            <span>{s}</span>
          </li>
        ))}
      </ol>
      {(platform === "chrome" || platform === "edge" || platform === "android") && (
        <p className="mt-2 text-[11px] text-ink-400">No install option? {name} may already be installed: look for it in your apps.</p>
      )}
    </div>
  );
}

/** Student sign-in banner (kept for existing callers). */
export function InstallStudentApp() {
  return <InstallApp app="student" />;
}

/**
 * Slim "Install the app" banner for the student and parent sign-in screens, like a phone's app banner.
 * Always offers Install (unless already running as the app): one tap where the browser supports it,
 * otherwise step-by-step instructions for that browser.
 */
export function InstallApp({ app }: { app: AppKind }) {
  useStudentServiceWorker();
  const [prompt, setPrompt] = useState<InstallEvent | null>(null);
  const [platform, setPlatform] = useState<Platform>("other");
  const [ready, setReady] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [help, setHelp] = useState(false);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    const w = window as InstallWindow;
    setStandalone(window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
    setPlatform(detectPlatform());
    if (w.__hmsInstall) setPrompt(w.__hmsInstall);
    if (w.__hmsInstalled) setInstalled(true);
    setReady(true);

    const onInstallable = () => setPrompt(w.__hmsInstall ?? null);
    // In case the early script didn't run (e.g. after moving between pages inside the app)
    const onPrompt = (e: Event) => {
      e.preventDefault();
      w.__hmsInstall = e as InstallEvent;
      setPrompt(e as InstallEvent);
    };
    const onInstalled = () => {
      setPrompt(null);
      setInstalled(true);
    };
    window.addEventListener("hms-installable", onInstallable);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("hms-installed", onInstalled);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("hms-installable", onInstallable);
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("hms-installed", onInstalled);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!ready || standalone || closed) return null;

  async function install() {
    if (!prompt) {
      setHelp((v) => !v);
      return;
    }
    // The browser's install prompt can be shown only once
    const p = prompt;
    setPrompt(null);
    (window as InstallWindow).__hmsInstall = null;
    await p.prompt();
    const { outcome } = await p.userChoice;
    if (outcome === "accepted") setInstalled(true);
  }

  return (
    <div className="animate-fade-up rounded-2xl bg-white/[0.08] p-2 pr-2.5 text-white ring-1 ring-white/10 backdrop-blur-md">
      <div className="flex items-center gap-2.5">
        <button type="button" onClick={() => setClosed(true)} aria-label="Close" className="grid size-7 shrink-0 place-items-center rounded-full text-ink-300 active:bg-white/10">
          <X className="size-4" />
        </button>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/icon-192.png" alt="" className="size-9 shrink-0 rounded-[10px]" />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-[13px] font-semibold">{APP_NAME[app].banner}</p>
          <p className="truncate text-[11px] text-ink-300">{installed ? "Installed: open it from your apps" : "Add to your home screen"}</p>
        </div>
        {installed ? (
          <span className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-3 text-[13px] font-bold text-saffron-300">
            <CheckCircle2 className="size-3.5" /> Done
          </span>
        ) : (
          <button
            type="button"
            onClick={install}
            aria-expanded={prompt ? undefined : help}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-saffron-400 px-3.5 text-[13px] font-bold text-ink-950 active:scale-95"
          >
            {help && !prompt ? (
              "Close"
            ) : (
              <>
                <Download className="size-3.5" /> Install
              </>
            )}
          </button>
        )}
      </div>
      {help && !prompt && !installed && <HelpSteps platform={platform} app={app} />}
    </div>
  );
}
