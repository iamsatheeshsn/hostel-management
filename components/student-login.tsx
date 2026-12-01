import { BellRing, CalendarCheck, DoorOpen, QrCode, UtensilsCrossed } from "lucide-react";
import { StudentLoginForm } from "@/app/login/student-login-form";
import { CAPTURE_INSTALL_SCRIPT, InstallApp, type AppKind } from "@/components/student-pwa";
import { BRAND } from "@/lib/brand";

const APP: Record<AppKind, { tag: string; features: { icon: React.ComponentType<{ className?: string }>; label: string }[]; intro: string; placeholder: string }> = {
  student: {
    tag: "Hostel · Student app",
    features: [
      { icon: QrCode, label: "Meal QR" },
      { icon: DoorOpen, label: "Leave" },
      { icon: BellRing, label: "Alerts" },
    ],
    intro: "Sign in with your college email or mobile number.",
    placeholder: "College email or mobile",
  },
  parent: {
    tag: "Hostel · Parent app",
    features: [
      { icon: CalendarCheck, label: "Leave" },
      { icon: UtensilsCrossed, label: "Meals" },
      { icon: BellRing, label: "Alerts" },
    ],
    intro: "Sign in with the email or mobile number you gave the hostel.",
    placeholder: "Your email or mobile",
  },
};

/** Sign-in screen of the installable student app. */
export function StudentLogin({ college, next }: { college: string; next?: string }) {
  return <AppLogin app="student" college={college} next={next} />;
}

/**
 * Sign-in screen of an installable app (the student app or the parent app). Built like a phone app:
 * a branded top area and a bottom sheet with the form. On a computer it is shown inside a phone-sized frame.
 */
export function AppLogin({ app, college, next }: { app: AppKind; college: string; next?: string }) {
  const a = APP[app];
  return (
    <div data-portal={app} data-density="compact" className="min-h-screen-compact">
      {/* Keeps the browser's install offer if it arrives before the page has finished loading */}
      <script dangerouslySetInnerHTML={{ __html: CAPTURE_INSTALL_SCRIPT }} />
      <div className="relative isolate flex min-h-screen-compact justify-center overflow-clip bg-ink-950 sm:items-center sm:py-8">
        {/* Page backdrop (visible around the phone frame on larger screens) */}
        <div className="grain absolute inset-0 -z-20" />
        <div className="dots absolute inset-0 -z-20 opacity-60" />

        {/* The app: full screen on a phone, a phone-sized frame on a computer */}
        <div className="relative isolate w-full overflow-clip bg-ink-950 text-white sm:h-[min(860px,calc((100dvh-4rem)/0.875))] sm:max-w-[400px] sm:rounded-[44px] sm:shadow-2xl sm:shadow-black/60 sm:ring-1 sm:ring-white/15">
          {/* App backdrop, clipped on its own so it can never widen the screen */}
          <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden>
            <div className="absolute -left-24 top-10 size-80 rounded-full bg-brand-600/40 blur-[90px]" />
            <div className="absolute -right-20 top-48 size-64 rounded-full bg-saffron-400/20 blur-[90px]" />
            <div className="dots absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent_60%)]" />
          </div>

          {/* Scrolls inside the frame when the window is short */}
          <div className="flex min-h-screen-compact flex-col sm:h-full sm:min-h-0 sm:overflow-y-auto sm:overscroll-contain">

          {/* Top area: app identity */}
          <div className="flex flex-1 flex-col px-6 pb-8 pt-[max(1rem,calc(env(safe-area-inset-top)/0.875))] [@media(max-height:720px)]:pb-5">
            <div className="pt-3">
              <InstallApp app={app} />
            </div>

            <div className="my-auto flex flex-col items-center pt-6 text-center animate-fade-up [@media(max-height:720px)]:pt-3">
              <div className="relative">
                <div className="absolute inset-0 -z-10 scale-125 rounded-[30px] bg-brand-500/40 blur-2xl" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={BRAND.logo} alt={BRAND.short} className="size-[84px] rounded-[26px] shadow-xl shadow-black/40 ring-1 ring-white/20 [@media(max-height:720px)]:size-16 [@media(max-height:720px)]:rounded-[20px]" />
              </div>
              <h1 className="mt-5 font-display max-w-xs text-[1.75rem] [@media(max-height:720px)]:mt-3 [@media(max-height:720px)]:text-[1.5rem] font-semibold leading-[1.1] tracking-tight">{BRAND.name}</h1>
              <p className="mt-2 text-sm text-ink-300" title={college}>{a.tag}</p>

              <ul className="mt-6 flex gap-2 [@media(max-height:720px)]:hidden">
                {a.features.map(({ icon: Icon, label }) => (
                  <li key={label} className="flex items-center gap-1.5 rounded-full bg-white/[0.07] px-3 py-1.5 text-xs font-semibold text-ink-300 ring-1 ring-white/10">
                    <Icon className="size-3.5 text-saffron-300" /> {label}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Bottom sheet: the form */}
          <div className="relative shrink-0 rounded-t-[32px] bg-white px-6 pb-[max(1.5rem,calc(env(safe-area-inset-bottom)/0.875))] pt-3 text-body shadow-[0_-20px_60px_-20px_rgba(0,0,0,0.6)] animate-fade-up [animation-delay:60ms]">
            <div className="mx-auto mb-5 h-1.5 w-10 rounded-full bg-line-strong [@media(max-height:720px)]:mb-3" aria-hidden />
            <h2 className="font-display text-2xl font-semibold tracking-tight text-ink-900">Welcome back</h2>
            <p className="mb-5 mt-1 text-sm text-muted [@media(max-height:720px)]:mb-4">{a.intro}</p>

            <StudentLoginForm next={next} portal={app} placeholder={a.placeholder} />

            <p className="mt-5 text-center text-xs leading-relaxed text-muted">
              Forgot your password? Ask the hostel office to reset it.
            </p>
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}
