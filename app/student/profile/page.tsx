import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BedDouble, Building2, ChevronDown, KeyRound, Layers, LogOut, Mail, Phone, ShieldCheck, Smartphone, UserRound } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { query } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { myStudent } from "@/lib/student";
import { initials } from "@/lib/utils";
import { PasswordForm } from "@/app/account/password-form";
import { logoutAction } from "@/app/login/actions";
import { AppCard, IconTile, LargeTitle, ListGroup, ListRow, SectionLabel } from "@/components/student/ui";
import { StudentPhoto } from "@/components/student-photo";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage() {
  const session = await requireRole("student");
  const me = await myStudent(session.uid);
  if (!me) redirect("/login/student");
  const [settings, roommates] = await Promise.all([
    getSettings(),
    me.room_id
      ? query<{ full_name: string; course: string | null; bed_no: number }>(
          `SELECT s.full_name, s.course, bd.bed_no FROM room_allocations ra JOIN students s ON s.id = ra.student_id JOIN beds bd ON bd.id = ra.bed_id
            WHERE ra.room_id = ? AND ra.end_date IS NULL AND s.id <> ? ORDER BY bd.bed_no`,
          [me.room_id, me.id]
        )
      : Promise.resolve([]),
  ]);

  return (
    <div className="space-y-6">
      <LargeTitle title="Profile" />

      {/* Student ID card */}
      <div className="animate-pop-in relative overflow-clip rounded-[28px] bg-gradient-to-br from-ink-800 via-brand-800 to-brand-600 p-5 text-white shadow-[0_24px_48px_-20px] shadow-brand-800/70">
        <div className="grain absolute inset-0 opacity-70" aria-hidden />
        <div className="dots absolute inset-0 opacity-40 [mask-image:linear-gradient(to_left,black,transparent_70%)]" aria-hidden />
        <div className="absolute -right-10 -top-10 size-40 rounded-full bg-saffron-400/20 blur-2xl" aria-hidden />
        <div className="relative">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/60">Hostel ID</p>
            <p className="max-w-[60%] truncate text-[11px] font-semibold text-white/70">{settings.college_name || "College Hostel"}</p>
          </div>
          <div className="mt-4 flex items-center gap-4">
            <StudentPhoto id={me.id} name={me.full_name} v={me.photo_v} size="xl" square className="ring-2 ring-white/40 shadow-lg" />
            <div className="min-w-0">
              <p className="font-display text-[1.45rem] font-semibold leading-tight">{me.full_name}</p>
              <p className="mt-0.5 truncate text-[13px] text-white/75">
                {me.course ?? "Student"}
                {me.year_of_study ? ` · Year ${me.year_of_study}` : ""}
              </p>
            </div>
          </div>
          <div className="mt-5 flex items-end justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/55">Reg. no</p>
              <p className="num font-mono text-[15px] font-semibold tracking-wider">{me.reg_no}</p>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/55">Room</p>
              <p className="text-[15px] font-semibold">{me.room_number ? `${me.room_number} · Bed ${me.bed_no}` : "—"}</p>
            </div>
            <span className="rounded-full bg-saffron-400 px-2.5 py-1 text-[11px] font-bold text-ink-950">{me.food_preference === "veg" ? "Veg" : "Non-veg"}</span>
          </div>
        </div>
      </div>

      <section>
        <SectionLabel>Room</SectionLabel>
        <ListGroup>
          <ListRow icon={BedDouble} label="Room" value={me.room_number ? `${me.room_number} · Bed ${me.bed_no}` : "Not allocated"} />
          <ListRow icon={Building2} tint="sky" label="Block" value={me.block_name ?? "—"} />
          <ListRow icon={Layers} tint="lime" label="Floor" value={me.floor_name ?? "—"} />
          {me.warden_name && <ListRow icon={Phone} tint="amber" label="Warden" value={me.warden_name} href={me.warden_mobile ? `tel:${me.warden_mobile}` : undefined} />}
        </ListGroup>
      </section>

      {roommates.length > 0 && (
        <section>
          <SectionLabel>Roommates</SectionLabel>
          <ListGroup>
            {roommates.map((r) => (
              <div key={r.full_name} className="flex min-h-[58px] items-center gap-3 px-4 py-2.5">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-saffron-200 to-saffron-400 text-xs font-bold text-ink-950">{initials(r.full_name)}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-medium text-body">{r.full_name}</p>
                  {r.course && <p className="truncate text-xs text-muted">{r.course}</p>}
                </div>
                <span className="rounded-full bg-canvas px-2.5 py-1 text-[11px] font-semibold text-muted ring-1 ring-line">Bed {r.bed_no}</span>
              </div>
            ))}
          </ListGroup>
        </section>
      )}

      <section>
        <SectionLabel>Contact</SectionLabel>
        <ListGroup>
          <ListRow icon={UserRound} tint="violet" label="Mobile" value={me.mobile} />
          <ListRow icon={Mail} tint="sky" label="Email" value={me.email} />
        </ListGroup>
      </section>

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
            <IconTile icon={me.device_id ? ShieldCheck : Smartphone} tint={me.device_id ? "lime" : "amber"} />
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-medium text-body">Meal QR phone</p>
              <p className="text-xs leading-relaxed text-muted">
                {me.device_id ? "Linked to the phone you first used. Changing phones? Ask the hostel office to reset it." : "Open Meal QR once to link it to this phone."}
              </p>
            </div>
          </div>
        </ListGroup>
      </section>

      <AppCard className="overflow-hidden">
        <form action={logoutAction}>
          <button className="flex min-h-[54px] w-full items-center gap-3 px-4 py-2.5 text-left transition active:bg-rose-50">
            <IconTile icon={LogOut} tint="rose" />
            <span className="flex-1 text-[15px] font-semibold text-rose-600">Sign out</span>
          </button>
        </form>
      </AppCard>

      <p className="pb-2 text-center text-[11px] text-muted">College of Architecture Trivandrum · Student app</p>
    </div>
  );
}
