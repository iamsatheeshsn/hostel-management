import type { Metadata, Viewport } from "next";
import { redirect } from "next/navigation";
import { KeyRound, LogOut, ShieldCheck } from "lucide-react";
import { getSession } from "@/lib/auth";
import { BRAND } from "@/lib/brand";
import { PORTALS } from "@/lib/portals";
import { HOME } from "@/lib/session";
import { logoutAction } from "@/app/login/actions";
import { FirstPasswordForm } from "./first-password-form";

export const metadata: Metadata = { title: "Choose your password" };
export const viewport: Viewport = { themeColor: "#0b0d12", viewportFit: "cover" };

/**
 * Shown after signing in with a temporary password (a new account, or one the hostel office reset).
 * The middleware sends every portal and app screen here until the person chooses their own password.
 */
export default async function FirstPasswordPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!session.mustChange) redirect(HOME[session.role]);
  const { next } = await searchParams;
  const first = session.name.split(" ")[0];
  const where = session.role === "student" ? "the Student App" : session.role === "parent" ? "the Parent App" : `the ${PORTALS[session.role].title}`;

  return (
    <div data-portal={session.role} className="min-h-dvh">
      <div className="relative isolate flex min-h-dvh flex-col items-center justify-center overflow-clip bg-ink-950 px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] text-white">
        <div className="grain absolute inset-0 -z-10" aria-hidden />
        <div className="dots absolute inset-0 -z-10 opacity-50 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" aria-hidden />
        <div className="absolute -left-24 top-10 -z-10 size-80 rounded-full bg-brand-600/40 blur-[90px]" aria-hidden />
        <div className="absolute -right-20 bottom-10 -z-10 size-72 rounded-full bg-saffron-400/20 blur-[90px]" aria-hidden />

        <div className="w-full max-w-[420px] animate-fade-up">
          <div className="flex flex-col items-center text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={BRAND.logo} alt={BRAND.short} className="size-16 rounded-[20px] shadow-xl shadow-black/40 ring-1 ring-white/20" />
            <h1 className="mt-4 font-display text-[1.75rem] font-semibold leading-tight tracking-tight">Welcome, {first}</h1>
            <p className="mt-1.5 max-w-xs text-sm text-ink-300">You signed in with a temporary password. Choose your own to continue to {where}.</p>
          </div>

          <div className="mt-6 rounded-[28px] bg-white p-6 text-body shadow-2xl shadow-black/50">
            <div className="mb-5 flex items-center gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lg shadow-brand-600/30">
                <KeyRound className="size-5" />
              </span>
              <div>
                <h2 className="font-display text-xl font-semibold tracking-tight text-ink-900">Choose your password</h2>
                <p className="text-xs text-muted">Only you will know it. Keep it safe.</p>
              </div>
            </div>
            <FirstPasswordForm next={next} />
          </div>

          <div className="mt-5 flex flex-col items-center gap-3">
            <p className="flex items-center gap-2 text-center text-xs text-ink-400">
              <ShieldCheck className="size-4 shrink-0" /> The hostel office will never ask for your password.
            </p>
            <form action={logoutAction}>
              <button className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-xs font-semibold text-ink-300 transition hover:bg-white/10 hover:text-white">
                <LogOut className="size-3.5" /> Not you? Sign out
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
