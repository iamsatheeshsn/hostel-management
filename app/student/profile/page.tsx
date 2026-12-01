import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Bell,
  BedDouble,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  GraduationCap,
  KeyRound,
  Layers,
  LogOut,
  Mail,
  MessageCircle,
  Phone,
  QrCode,
  ShieldCheck,
  Smartphone,
  Wrench,
} from "lucide-react";
import { requireRole } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { BRAND } from "@/lib/brand";
import { unreadCount } from "@/lib/notify";
import { myStudent } from "@/lib/student";
import { cn, formatDate } from "@/lib/utils";
import { PasswordForm } from "@/app/account/password-form";
import { logoutAction } from "@/app/login/actions";
import { AppCard, IconTile, LargeTitle, ListGroup, SectionLabel } from "@/components/student/ui";
import { ordinalYear, stayLength } from "@/components/student/profile-ui";
import { PhotoAvatar, StudentPhoto, UserPhoto } from "@/components/student-photo";

export const metadata: Metadata = { title: "Profile" };

type Parent = { name: string; relation: string; mobile: string; whatsapp: string | null; photo_v: number | null; user_id: number | null };

const wa = (n: string) => `https://wa.me/${n.replace(/\D/g, "").replace(/^(?=\d{10}$)/, "91")}`;

export default async function ProfilePage() {
  const session = await requireRole("student");
  const me = await myStudent(session.uid);
  if (!me) redirect("/login/student");
  const [roommates, parents, since, complaints, unread] = await Promise.all([
    me.room_id
      ? query<{ id: number; full_name: string; course: string | null; year_of_study: number | null; bed_no: number }>(
          `SELECT s.id, s.full_name, s.course, s.year_of_study, bd.bed_no
             FROM room_allocations ra JOIN students s ON s.id = ra.student_id JOIN beds bd ON bd.id = ra.bed_id
            WHERE ra.room_id = ? AND ra.end_date IS NULL AND s.id <> ? ORDER BY bd.bed_no`,
          [me.room_id, me.id]
        )
      : Promise.resolve([]),
    query<Parent>(
      `SELECT p.name, p.relation, p.mobile, p.whatsapp, IF(pu.photo_path IS NULL, NULL, UNIX_TIMESTAMP(pu.photo_updated_at)) AS photo_v, p.user_id
         FROM parents p JOIN student_parents sp ON sp.parent_id = p.id LEFT JOIN users pu ON pu.id = p.user_id
        WHERE sp.student_id = ? ORDER BY sp.is_primary DESC`,
      [me.id]
    ),
    queryOne<{ first: string | null }>("SELECT MIN(start_date) AS first FROM room_allocations WHERE student_id = ?", [me.id]),
    queryOne<{ open: number }>("SELECT SUM(status IN ('submitted','in_review','assigned','in_progress','resolved')) AS open FROM complaints WHERE student_id = ?", [me.id]),
    unreadCount(session.uid),
  ]);
  const first = since?.first ?? null;
  const openComplaints = Number(complaints?.open ?? 0);

  return (
    <div className="space-y-6">
      <LargeTitle title="Profile" />

      {/* Student ID card */}
      <div className="animate-pop-in relative overflow-clip rounded-[28px] bg-gradient-to-br from-ink-900 via-brand-800 to-brand-600 text-white shadow-[0_24px_48px_-20px] shadow-brand-800/70">
        <div className="grain absolute inset-0 opacity-70" aria-hidden />
        <div className="dots absolute inset-0 opacity-40 [mask-image:linear-gradient(to_left,black,transparent_70%)]" aria-hidden />
        <div className="absolute -right-12 -top-12 size-44 rounded-full bg-saffron-400/20 blur-2xl" aria-hidden />
        <div className="relative flex items-center gap-2.5 border-b border-white/10 px-5 py-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={BRAND.logo} alt={BRAND.short} className="size-7 rounded-lg ring-1 ring-white/20" />
          <p className="min-w-0 flex-1 truncate text-[11.5px] font-semibold text-white/80">{BRAND.name}</p>
          <p className="shrink-0 text-[9.5px] font-bold uppercase tracking-[0.2em] text-white/50">Hostel ID</p>
        </div>
        <div className="relative px-5 pb-5 pt-4">
          <div className="flex items-center gap-4">
            <StudentPhoto id={me.id} name={me.full_name} v={me.photo_v} size="xl" square className="shadow-lg ring-2 ring-white/40" />
            <div className="min-w-0">
              <p className="font-display text-[1.45rem] font-semibold leading-tight">{me.full_name}</p>
              <p className="mt-0.5 truncate text-[13px] text-white/75">{me.course ?? "Student"}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {me.year_of_study ? <span className="rounded-full bg-white/12 px-2 py-0.5 text-[11px] font-semibold ring-1 ring-white/15">{ordinalYear(me.year_of_study)}</span> : null}
                <span className="rounded-full bg-saffron-400 px-2 py-0.5 text-[11px] font-bold text-ink-950">{me.food_preference === "veg" ? "Veg" : "Non-veg"}</span>
              </div>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-2">
            <div className="rounded-2xl bg-black/15 px-3 py-2.5 ring-1 ring-white/10">
              <p className="text-[9.5px] font-bold uppercase tracking-wider text-white/55">Reg. no</p>
              <p className="num mt-0.5 truncate font-mono text-[14.5px] font-semibold tracking-wider">{me.reg_no}</p>
            </div>
            <div className="rounded-2xl bg-black/15 px-3 py-2.5 ring-1 ring-white/10">
              <p className="text-[9.5px] font-bold uppercase tracking-wider text-white/55">Room</p>
              <p className="mt-0.5 truncate text-[14.5px] font-semibold">{me.room_number ? `${me.room_number} · Bed ${me.bed_no}` : "Not allocated"}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Shortcuts */}
      <div className="grid grid-cols-3 gap-2.5">
        {[
          { href: "/student/qr", label: "Meal QR", sub: me.device_id ? "Linked" : "Not linked", icon: QrCode, cls: "from-brand-400 to-brand-700" },
          { href: "/student/complaints", label: "Complaints", sub: openComplaints ? `${openComplaints} open` : "None open", icon: Wrench, cls: "from-amber-300 to-orange-500" },
          { href: "/student/alerts", label: "Alerts", sub: unread ? `${unread} new` : "All read", icon: Bell, cls: "from-rose-400 to-pink-600" },
        ].map((s) => (
          <Link key={s.href} href={s.href} className="block transition active:scale-[0.97]">
            <AppCard className="px-3 py-3">
              <span className={cn("grid size-9 place-items-center rounded-xl bg-gradient-to-br text-white shadow-sm", s.cls)}>
                <s.icon className="size-[18px]" />
              </span>
              <p className="mt-2 truncate text-[13.5px] font-semibold text-body">{s.label}</p>
              <p className="truncate text-[11px] text-muted">{s.sub}</p>
            </AppCard>
          </Link>
        ))}
      </div>

      {/* Room */}
      <section>
        <SectionLabel>My room</SectionLabel>
        <AppCard className="overflow-hidden">
          {me.room_number ? (
            <div className="flex items-center gap-4 p-4">
              <span className="grid size-16 shrink-0 place-items-center rounded-[20px] bg-gradient-to-br from-brand-50 to-brand-100 text-brand-700 ring-1 ring-brand-100">
                <span className="text-center leading-none">
                  <BedDouble className="mx-auto size-4 opacity-70" />
                  <span className="num mt-1 block font-display text-[17px] font-semibold">{me.room_number}</span>
                </span>
              </span>
              <div className="min-w-0 flex-1 space-y-1 text-[13px]">
                <p className="truncate font-semibold text-body">
                  {me.block_name ?? "—"} · Bed {me.bed_no}
                </p>
                <p className="flex items-center gap-1.5 truncate text-muted">
                  <Layers className="size-3.5 shrink-0" /> {me.floor_name ?? "—"}
                </p>
                {first && (
                  <p className="flex items-center gap-1.5 truncate text-muted">
                    <CalendarDays className="size-3.5 shrink-0" /> Since {formatDate(first)} · {stayLength(first)}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <p className="p-4 text-sm text-muted">You don&apos;t have a room yet. The hostel office will allocate one.</p>
          )}

          {me.warden_name && (
            <div className="flex items-center gap-3 border-t border-line/80 px-4 py-3">
              {me.warden_id ? <UserPhoto id={me.warden_id} name={me.warden_name} v={me.warden_photo_v} size="md" /> : null}
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Warden</p>
                <p className="truncate text-[15px] font-semibold text-body">{me.warden_name}</p>
              </div>
              {me.warden_mobile && (
                <a href={`tel:${me.warden_mobile}`} aria-label={`Call ${me.warden_name}`} className="grid size-10 place-items-center rounded-full bg-brand-600 text-white shadow-md shadow-brand-600/30 transition active:scale-90">
                  <Phone className="size-4" />
                </a>
              )}
            </div>
          )}

          {roommates.length > 0 && (
            <div className="border-t border-line/80 px-4 pb-3 pt-3">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted">Roommates · {roommates.length}</p>
              <ul className="space-y-2.5">
                {roommates.map((r) => (
                  <li key={r.id} className="flex items-center gap-3">
                    {/* Students can open only their own photo, so roommates show initials */}
                    <PhotoAvatar src={null} name={r.full_name} size="md" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14.5px] font-medium text-body">{r.full_name}</p>
                      <p className="truncate text-xs text-muted">
                        {r.course ?? "Student"}
                        {r.year_of_study ? ` · ${ordinalYear(r.year_of_study)}` : ""}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-canvas px-2.5 py-1 text-[11px] font-semibold text-muted ring-1 ring-line">Bed {r.bed_no}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </AppCard>
      </section>

      {/* Parents */}
      {parents.length > 0 && (
        <section>
          <SectionLabel>Parents</SectionLabel>
          <ListGroup>
            {parents.map((p) => (
              <div key={p.mobile + p.name} className="flex items-center gap-3 px-4 py-3">
                {p.user_id ? <UserPhoto id={p.user_id} name={p.name} v={p.photo_v} size="md" /> : <PhotoAvatar src={null} name={p.name} size="md" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold text-body">{p.name}</p>
                  <p className="truncate text-xs capitalize text-muted">
                    {p.relation} · <span className="num normal-case">{p.mobile}</span>
                  </p>
                </div>
                {p.whatsapp && (
                  <a href={wa(p.whatsapp)} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${p.name}`} className="grid size-9 place-items-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100 transition active:scale-90">
                    <MessageCircle className="size-4" />
                  </a>
                )}
                <a href={`tel:${p.mobile}`} aria-label={`Call ${p.name}`} className="grid size-9 place-items-center rounded-full bg-brand-50 text-brand-700 ring-1 ring-brand-100 transition active:scale-90">
                  <Phone className="size-4" />
                </a>
              </div>
            ))}
          </ListGroup>
          <p className="mt-2 px-1 text-[11.5px] text-muted">They get a message when you ask for leave, leave or return to the hostel, or miss a booked meal.</p>
        </section>
      )}

      {/* About me */}
      <section>
        <SectionLabel>My details</SectionLabel>
        <ListGroup>
          {[
            { icon: Phone, tint: "violet" as const, label: "Mobile", value: me.mobile },
            { icon: Mail, tint: "sky" as const, label: "Email", value: me.email ?? "—" },
            { icon: GraduationCap, tint: "lime" as const, label: "Course", value: [me.course, me.year_of_study ? ordinalYear(me.year_of_study) : null].filter(Boolean).join(" · ") || "—" },
          ].map((r) => (
            <div key={r.label} className="flex min-h-[54px] items-center gap-3 px-4 py-2.5">
              <IconTile icon={r.icon} tint={r.tint} />
              <span className="w-16 shrink-0 text-[13px] text-muted">{r.label}</span>
              <span className="min-w-0 flex-1 truncate text-right text-[14.5px] font-medium text-body">{r.value}</span>
            </div>
          ))}
        </ListGroup>
        <p className="mt-2 px-1 text-[11.5px] text-muted">Something wrong? Ask the hostel office to correct it.</p>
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
          <Link href="/student/qr" className="flex items-start gap-3 px-4 py-3 transition active:bg-canvas">
            <IconTile icon={me.device_id ? ShieldCheck : Smartphone} tint={me.device_id ? "lime" : "amber"} />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-[15px] font-medium text-body">
                Meal QR phone
                <span className={cn("rounded-full px-2 py-0.5 text-[10.5px] font-bold", me.device_id ? "bg-saffron-100 text-saffron-700" : "bg-amber-100 text-amber-700")}>{me.device_id ? "Linked" : "Not linked"}</span>
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                {me.device_id ? "Your meal QR works only on the phone you first opened it on. Changing phones? Ask the hostel office to reset it." : "Open Meal QR once on this phone to link it."}
              </p>
            </div>
            <ChevronRight className="mt-2.5 size-4 shrink-0 text-ink-300" />
          </Link>
        </ListGroup>
      </section>

      <form action={logoutAction}>
        <button className="flex h-14 w-full items-center justify-center gap-2 rounded-[22px] bg-white text-[15px] font-semibold text-rose-600 shadow-sm ring-1 ring-rose-100 transition active:scale-[0.98] active:bg-rose-50">
          <LogOut className="size-[18px]" /> Sign out
        </button>
      </form>

      <div className="flex flex-col items-center gap-1.5 pb-2 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={BRAND.logo} alt={BRAND.short} className="size-9 rounded-xl opacity-90" />
        <p className="text-[11px] text-muted">{BRAND.name} · Student app</p>
      </div>
    </div>
  );
}
