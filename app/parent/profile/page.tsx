import type { Metadata } from "next";
import Link from "next/link";
import { BellRing, ChevronDown, ChevronRight, KeyRound, LogOut, Mail, MessageCircle, Phone, ShieldCheck, Smartphone } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { BRAND } from "@/lib/brand";
import { myChildren } from "@/lib/parent";
import { userPhotoV } from "@/lib/user-photo";
import { cn } from "@/lib/utils";
import { PasswordForm } from "@/app/account/password-form";
import { logoutAction } from "@/app/login/actions";
import { MyPhotoForm } from "@/components/photo-forms";
import { AppCard, IconTile, LargeTitle, ListGroup, Pill, SectionLabel } from "@/components/student/ui";
import { ordinalYear } from "@/components/student/profile-ui";
import { StudentPhoto, UserPhoto } from "@/components/student-photo";

export const metadata: Metadata = { title: "Profile" };

/** The parent's own screen in the Parent App: their details, children, photo, password and sign out. */
export default async function ParentProfile() {
  const session = await requireRole("parent");
  const [me, kids, photoV] = await Promise.all([
    queryOne<{ name: string; relation: string | null; mobile: string | null; whatsapp: string | null; email: string | null }>(
      `SELECT COALESCE(p.name, u.name) AS name, p.relation, COALESCE(p.mobile, u.mobile) AS mobile, p.whatsapp, COALESCE(p.email, u.email) AS email
         FROM users u LEFT JOIN parents p ON p.user_id = u.id WHERE u.id = ? LIMIT 1`,
      [session.uid]
    ),
    myChildren(session.uid),
    userPhotoV(session.uid),
  ]);
  const name = me?.name ?? session.name;
  const living = kids.filter((k) => k.status !== "vacated");

  return (
    <div className="space-y-6">
      <LargeTitle title="Profile" />

      {/* Parent card */}
      <section className="relative overflow-clip rounded-[28px] bg-gradient-to-br from-ink-900 via-brand-800 to-brand-600 p-5 text-white shadow-[0_24px_48px_-20px] shadow-brand-800/70">
        <div className="grain absolute inset-0 opacity-70" aria-hidden />
        <div className="absolute -right-10 -top-10 size-40 rounded-full bg-saffron-400/20 blur-2xl" aria-hidden />
        <div className="relative flex items-center gap-4">
          <UserPhoto id={session.uid} name={name} v={photoV} size="xl" square className="shadow-lg ring-2 ring-white/40" />
          <div className="min-w-0">
            <p className="truncate font-display text-[1.45rem] font-semibold leading-tight">{name}</p>
            <p className="mt-0.5 truncate text-[13px] capitalize text-white/75">{me?.relation ? `${me.relation} · parent` : "Parent"}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <span className="rounded-full bg-white/12 px-2 py-0.5 text-[11px] font-semibold ring-1 ring-white/15">
                {living.length} {living.length === 1 ? "child" : "children"} in the hostel
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Children */}
      <section>
        <SectionLabel>{kids.length === 1 ? "Your child" : "Your children"}</SectionLabel>
        <ListGroup>
          {kids.map((k) => (
            <Link key={k.id} href={`/parent?child=${k.id}`} className="flex min-h-[64px] items-center gap-3 px-4 py-3 transition active:bg-canvas">
              <StudentPhoto id={k.id} name={k.full_name} v={k.photo_v} size="md" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold text-body">{k.full_name}</p>
                <p className="truncate text-xs text-muted">
                  {k.room_number ? `Room ${k.room_number}${k.block_name ? ` · ${k.block_name}` : ""}` : (k.course ?? "Student")}
                  {k.year_of_study ? ` · ${ordinalYear(k.year_of_study)}` : ""}
                </p>
              </div>
              {k.status === "vacated" ? (
                <Pill tint="slate">Left</Pill>
              ) : k.out_since ? (
                <Pill tint="amber" dot>
                  Away
                </Pill>
              ) : (
                <Pill tint="lime" dot>
                  In hostel
                </Pill>
              )}
              <ChevronRight className="size-4 shrink-0 text-ink-300" />
            </Link>
          ))}
        </ListGroup>
      </section>

      {/* Contact details */}
      <section>
        <SectionLabel>My details</SectionLabel>
        <ListGroup>
          {[
            { icon: Phone, tint: "violet" as const, label: "Mobile", value: me?.mobile ?? "—" },
            { icon: MessageCircle, tint: "lime" as const, label: "WhatsApp", value: me?.whatsapp ?? me?.mobile ?? "—" },
            { icon: Mail, tint: "sky" as const, label: "Email", value: me?.email ?? "—" },
          ].map((r) => (
            <div key={r.label} className="flex min-h-[54px] items-center gap-3 px-4 py-2.5">
              <IconTile icon={r.icon} tint={r.tint} />
              <span className="w-20 shrink-0 text-[13px] text-muted">{r.label}</span>
              <span className="min-w-0 flex-1 truncate text-right text-[14.5px] font-medium text-body">{r.value}</span>
            </div>
          ))}
        </ListGroup>
        <p className="mt-2 flex items-start gap-1.5 px-1 text-[11.5px] text-muted">
          <BellRing className="mt-px size-3.5 shrink-0" /> Alerts reach you on this WhatsApp number and email, and here in the app. To change them, ask the hostel office.
        </p>
      </section>

      {/* Photo */}
      <section>
        <SectionLabel>My photo</SectionLabel>
        <AppCard className="p-4">
          <MyPhotoForm userId={session.uid} name={name} v={photoV} help="A clear photo helps the warden and gate staff recognise you when you visit or pick up your child." />
        </AppCard>
      </section>

      {/* Security */}
      <section>
        <SectionLabel>Security</SectionLabel>
        <ListGroup>
          <details className="group">
            <summary className="flex min-h-[54px] cursor-pointer list-none items-center gap-3 px-4 py-2.5 transition active:bg-canvas [&::-webkit-details-marker]:hidden">
              <IconTile icon={KeyRound} tint="violet" />
              <span className="flex-1 text-[15px] font-medium text-body">Change password</span>
              <ChevronDown className="size-4 text-ink-300 transition group-open:rotate-180" />
            </summary>
            <div className="border-t border-line/80 px-4 pb-4 pt-4">
              <PasswordForm />
            </div>
          </details>
          <div className="flex items-start gap-3 px-4 py-3">
            <IconTile icon={Smartphone} tint="sky" />
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-medium text-body">On your home screen</p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                Add this app from the sign-in page (Install, or Share → Add to Home Screen on iPhone). It opens full-screen and keeps the last pages when you&apos;re offline.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 px-4 py-3">
            <IconTile icon={ShieldCheck} tint="lime" />
            <p className="min-w-0 flex-1 pt-1.5 text-xs leading-relaxed text-muted">You stay signed in on this phone until you sign out. The hostel office will never ask for your password.</p>
          </div>
        </ListGroup>
      </section>

      <form action={logoutAction}>
        <button className="flex h-14 w-full items-center justify-center gap-2 rounded-[22px] bg-white text-[15px] font-semibold text-rose-600 shadow-sm ring-1 ring-rose-100 transition active:scale-[0.98] active:bg-rose-50">
          <LogOut className="size-[18px]" /> Sign out
        </button>
      </form>

      <div className={cn("flex flex-col items-center gap-1.5 pb-2 text-center")}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={BRAND.logo} alt={BRAND.short} className="size-9 rounded-xl opacity-90" />
        <p className="text-[11px] text-muted">{BRAND.name} · Parent app</p>
      </div>
    </div>
  );
}
