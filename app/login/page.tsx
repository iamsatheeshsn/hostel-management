import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, BedDouble, LifeBuoy, ShieldCheck } from "lucide-react";
import { getSession } from "@/lib/auth";
import { HOME, loginPath, ROLES } from "@/lib/session";
import { PORTALS } from "@/lib/portals";
import { getSettings } from "@/lib/settings";
import { PORTAL_ICONS } from "@/components/portal-icon";

export const metadata: Metadata = { title: "Choose your portal" };

export default async function LoginChooser() {
  const session = await getSession();
  if (session) redirect(HOME[session.role]);
  const settings = await getSettings();

  return (
    <div className="relative isolate min-h-dvh overflow-clip bg-ink-950 text-white">
      <div className="grain absolute inset-0 -z-10" />
      <div className="dots absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" />
      <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8 lg:py-14">
        <header className="flex items-center gap-3">
          <div className="relative grid size-11 place-items-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-700">
            <BedDouble className="size-5" />
            <span className="absolute -right-1 -top-1 size-3 rounded-full border-2 border-ink-950 bg-saffron-400" />
          </div>
          <div className="leading-tight">
            <p className="font-display text-lg font-semibold">Hostelry</p>
            <p className="text-xs text-ink-400">{settings.college_name || "College Hostel"}</p>
          </div>
        </header>

        <div className="mt-12 max-w-2xl animate-fade-up lg:mt-16">
          <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-semibold text-saffron-300">
            <span className="size-1.5 rounded-full bg-saffron-400" /> Hostel Management System
          </p>
          <h1 className="mt-5 font-display text-4xl font-medium leading-[1.05] tracking-tight sm:text-5xl">
            Welcome. <em className="text-brand-300">Who is signing in?</em>
          </h1>
          <p className="mt-4 text-[15px] text-ink-300">Pick your portal. Each one opens in a new tab with its own sign-in page, so you can bookmark yours.</p>
        </div>

        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {ROLES.map((r, i) => {
            const p = PORTALS[r];
            const Icon = PORTAL_ICONS[r];
            return (
              <li key={r} data-portal={r} className="animate-fade-up rounded-3xl bg-transparent" style={{ animationDelay: `${i * 50}ms` }}>
                <Link
                  href={loginPath(r)}
                  target="_blank"
                  rel="noopener"
                  className="group relative isolate flex h-full flex-col overflow-clip rounded-3xl bg-ink-900 p-6 text-white ring-1 ring-white/10 transition duration-300 hover:-translate-y-1 hover:shadow-2xl hover:shadow-black/40 hover:ring-brand-400/60"
                >
                  <div className="grain absolute inset-0 -z-10 opacity-80 transition group-hover:opacity-100" />
                  <Icon
                    className="pointer-events-none absolute -bottom-8 -right-8 -z-10 size-40 text-white/[0.05] transition duration-500 group-hover:rotate-6 group-hover:scale-110"
                    strokeWidth={1}
                  />
                  <div className="flex items-start justify-between gap-2">
                    <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-brand-400 to-brand-700 shadow-lg shadow-black/30">
                      <Icon className="size-6" />
                    </span>
                    <span className="rounded-full bg-white/5 px-2.5 py-1 text-right text-[11px] font-semibold leading-tight text-saffron-300 ring-1 ring-white/10">{p.theme}</span>
                  </div>
                  <p className="mt-5 font-display text-xl font-semibold">{p.title}</p>
                  <p className="mt-1 text-sm text-ink-300">For {p.who}</p>
                  <p className="mt-4 line-clamp-2 text-[13px] leading-relaxed text-ink-400">{p.description}</p>
                  <span className="mt-auto inline-flex items-center gap-1.5 pt-6 text-sm font-semibold text-brand-300 transition-all group-hover:gap-2.5">
                    Sign in <ArrowUpRight className="size-4" />
                    <span className="sr-only">(opens in a new tab)</span>
                  </span>
                </Link>
              </li>
            );
          })}
          {/* Fills the last spot so the portals sit in an even grid */}
          <li className="animate-fade-up" style={{ animationDelay: `${ROLES.length * 50}ms` }}>
            <div className="flex h-full flex-col rounded-3xl border border-dashed border-white/15 bg-white/[0.03] p-6">
              <span className="grid size-12 place-items-center rounded-2xl bg-white/5 text-saffron-300 ring-1 ring-white/10">
                <LifeBuoy className="size-6" />
              </span>
              <p className="mt-5 font-display text-xl font-semibold">Need help signing in?</p>
              <ul className="mt-3 space-y-2 text-[13px] leading-relaxed text-ink-400">
                <li>Forgot your password or locked out? The hostel office can reset it for you.</li>
                <li>Students and parents get their login when the student is registered.</li>
                <li>Use the portal for your role; other portals will point you to the right one.</li>
              </ul>
            </div>
          </li>
        </ul>

        <p className="mt-10 flex items-center gap-2 text-xs text-ink-400">
          <ShieldCheck className="size-4" /> Secure sign-in. You stay signed in on this device until you sign out.
        </p>
      </div>
    </div>
  );
}
