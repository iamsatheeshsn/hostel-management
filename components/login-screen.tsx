import Link from "next/link";
import { ArrowLeft, Check, ShieldCheck } from "lucide-react";
import type { Role } from "@/lib/session";
import { PORTALS } from "@/lib/portals";
import { PORTAL_ICONS } from "@/components/portal-icon";
import { LoginForm } from "@/app/login/login-form";
import { StudentLogin } from "@/components/student-login";
import { BRAND } from "@/lib/brand";
import { CAPTURE_INSTALL_SCRIPT, InstallApp } from "@/components/student-pwa";

/** Themed sign-in screen for one portal. Colours come from the portal's [data-portal] theme. */
export function LoginScreen({ role, college, next, captchaKey }: { role: Role; college: string; next?: string; captchaKey?: string | null }) {
  // Students get the phone-app style screen of the installable student app
  if (role === "student") return <StudentLogin college={college} next={next} />;
  const p = PORTALS[role];
  const Icon = PORTAL_ICONS[role];
  return (
    <div data-portal={role} className="min-h-dvh">
      {/* The parent sign-in page is part of the installable parent app */}
      {role === "parent" && <script dangerouslySetInnerHTML={{ __html: CAPTURE_INSTALL_SCRIPT }} />}
      <div className="relative isolate min-h-dvh overflow-clip bg-ink-950 text-white">
        {/* backdrop */}
        <div className="grain absolute inset-0 -z-10" />
        <div className="dots absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_at_top_left,black,transparent_70%)]" />
        <div className="absolute -left-40 top-1/3 -z-10 size-[520px] rounded-full bg-brand-600/25 blur-[120px]" />
        <div className="absolute -right-32 -top-32 -z-10 size-[420px] rounded-full bg-saffron-500/15 blur-[110px]" />
        <Icon className="pointer-events-none absolute -bottom-24 -left-16 -z-10 size-[420px] text-white/[0.03]" strokeWidth={1} />

        <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-5 pb-6 pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-8 lg:py-10">
          <header className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={BRAND.logo} alt={BRAND.short} className="size-11 shrink-0 rounded-xl shadow-lg shadow-black/40 ring-1 ring-white/15" />
              <div className="min-w-0 leading-tight" title={college}>
                <p className="font-display text-[15px] font-semibold sm:text-base">{BRAND.name}</p>
                <p className="text-xs text-ink-400">Hostel Management</p>
              </div>
            </div>
            <Link
              href="/login"
              className="pwa-hide inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-xs font-semibold text-ink-300 backdrop-blur transition hover:bg-white/10 hover:text-white"
            >
              <ArrowLeft className="size-3.5" /> All portals
            </Link>
          </header>

          {/* Parents can add the parent app to their home screen (hidden once it runs as the app) */}
          {role === "parent" && (
            <div className="mt-5 w-full max-w-md lg:max-w-sm">
              <InstallApp app="parent" />
            </div>
          )}

          <main className="grid flex-1 items-center gap-8 py-8 lg:grid-cols-[1.1fr_minmax(0,440px)] lg:gap-16 lg:py-12">
            <section className="animate-fade-up">
              <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 py-1 pl-1 pr-3.5 text-xs font-semibold text-saffron-300 backdrop-blur">
                <span className="grid size-6 place-items-center rounded-full bg-gradient-to-br from-brand-400 to-brand-600 text-white">
                  <Icon className="size-3.5" />
                </span>
                {p.title}
              </p>
              <h1 className="mt-5 font-display text-[2.1rem] font-medium leading-[1.08] tracking-tight sm:text-5xl xl:text-6xl">
                {p.headline[0]}{" "}
                <span className="bg-gradient-to-r from-brand-300 via-brand-200 to-saffron-300 bg-clip-text text-transparent">{p.headline[1]}</span>
              </h1>
              <p className="mt-5 hidden max-w-md text-[15px] leading-relaxed text-ink-300 sm:block">{p.description}</p>
              <ul className="mt-8 hidden flex-wrap gap-2.5 sm:flex">
                {p.highlights.map((h) => (
                  <li key={h} className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-2 text-[13px] font-medium text-ink-300">
                    <Check className="size-3.5 text-brand-300" /> {h}
                  </li>
                ))}
              </ul>
            </section>

            <section className="animate-fade-up [animation-delay:80ms]">
              <div className="relative rounded-[28px] bg-gradient-to-b from-white/30 to-white/5 p-px shadow-2xl shadow-black/40">
                <div className="rounded-[27px] bg-white p-6 text-body sm:p-9">
                  <div className="flex items-center gap-3.5">
                    <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lg shadow-brand-600/30">
                      <Icon className="size-6" />
                    </span>
                    <div>
                      <h2 className="font-display text-2xl font-semibold tracking-tight text-ink-900">Welcome back</h2>
                      <p className="text-sm text-muted">Sign in to the {p.title}</p>
                    </div>
                  </div>
                  <div className="my-6 h-px bg-line" />
                  <LoginForm next={next} portal={role} hint={p.identifierHint} captchaKey={captchaKey} />
                  <p className="mt-6 text-center text-xs text-muted">Forgot your password? Please contact the hostel office.</p>
                </div>
              </div>
              <p className="mt-5 flex items-center justify-center gap-2 text-center text-xs text-ink-400">
                <ShieldCheck className="size-4 shrink-0" /> Secure sign-in for {p.who}. You stay signed in until you sign out.
              </p>
            </section>
          </main>
        </div>
      </div>
    </div>
  );
}
