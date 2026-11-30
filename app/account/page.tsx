import type { Metadata } from "next";
import { CheckCircle2, Clock, Mail, Phone, ShieldCheck } from "lucide-react";
import { getSession } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { formatDate } from "@/lib/utils";
import { AppShell } from "@/components/shell/app-shell";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { UserPhoto } from "@/components/student-photo";
import { MyPhotoForm } from "@/components/photo-forms";
import { userPhotoV } from "@/lib/user-photo";
import { ROLE_LABEL, Badge } from "@/components/ui/badge";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "My account" };

const TIPS = [
  "Use at least 8 characters: longer is stronger.",
  "Mix letters and numbers; add a symbol if you can.",
  "Don't reuse a password from email, banking or social media.",
  "Never share it. The hostel office will never ask for it.",
];

export default async function AccountPage() {
  const session = await getSession();
  const me = session
    ? await queryOne<{ name: string; email: string | null; mobile: string | null; role: string; last_login_at: string | null }>(
        "SELECT name, email, mobile, role, last_login_at FROM users WHERE id = ?",
        [session.uid]
      )
    : null;
  const role = me ? ROLE_LABEL[me.role] : null;
  const photoV = session ? await userPhotoV(session.uid) : null;
  const PHOTO_HELP: Record<string, string> = {
    parent: "A clear photo helps the warden and gate staff recognise you when you visit or pick up your child.",
    warden: "Students and parents see it next to your name and phone number.",
  };

  return (
    <AppShell roles={["admin", "warden", "canteen", "staff", "asset", "student", "parent"]}>
      <PageHeader title="My account" description="Your photo and password." />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-6">
        {session && me && (
          <Card>
            <CardHeader title="Your photo" description={me.role === "student" ? "Set by the hostel office" : "Shown in the top bar and to the people you work with"} />
            <div className="p-5 sm:p-6">
              {me.role === "student" ? (
                <div className="flex items-center gap-4">
                  <UserPhoto id={session.uid} name={me.name} v={photoV} size="2xl" square />
                  <p className="text-sm text-muted">Your photo is used at the canteen counter to check it&apos;s really you, so only the hostel office can change it. Ask them if it needs updating.</p>
                </div>
              ) : (
                <MyPhotoForm userId={session.uid} name={me.name} v={photoV} help={PHOTO_HELP[me.role] ?? "A clear, front-facing photo, so colleagues and students can recognise you."} />
              )}
            </div>
          </Card>
        )}
        <Card>
          <CardHeader title="Password" description="At least 8 characters, with a letter and a number." />
          <div className="p-5 sm:p-6">
            <PasswordForm />
          </div>
        </Card>
        </div>

        <div className="space-y-6">
          {me && (
            <Card className="overflow-hidden">
              <CardHeader title="Your account" />
              <div className="flex items-center gap-4 p-5">
                {session && <UserPhoto id={session.uid} name={me.name} v={photoV} size="lg" />}
                <div className="min-w-0">
                  <p className="truncate font-semibold text-ink-900">{me.name}</p>
                  {role && (
                    <Badge tone={role.tone} className="mt-1">
                      {role.label}
                    </Badge>
                  )}
                </div>
              </div>
              <ul className="divide-y divide-line border-t border-line text-sm">
                {[
                  { icon: Mail, label: "Email", value: me.email },
                  { icon: Phone, label: "Mobile", value: me.mobile },
                  { icon: Clock, label: "Last sign-in", value: me.last_login_at ? formatDate(me.last_login_at, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : null },
                ].map(({ icon: Icon, label, value }) => (
                  <li key={label} className="flex items-center gap-3 px-5 py-3">
                    <span className="grid size-8 place-items-center rounded-xl bg-brand-50 text-brand-600">
                      <Icon className="size-4" />
                    </span>
                    <span className="w-24 shrink-0 text-muted">{label}</span>
                    <span className="min-w-0 truncate font-medium text-body">{value || "—"}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card className="overflow-hidden">
            <CardHeader title="Tips for a strong password" />
            <ul className="space-y-3 p-5">
              {TIPS.map((t) => (
                <li key={t} className="flex items-start gap-3 text-sm text-body">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" />
                  {t}
                </li>
              ))}
            </ul>
            <p className="flex items-center gap-2 border-t border-line bg-brand-50/50 px-5 py-3 text-xs text-muted">
              <ShieldCheck className="size-4 shrink-0 text-brand-600" />
              Forgot it later? The hostel office can set a temporary password for you.
            </p>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
