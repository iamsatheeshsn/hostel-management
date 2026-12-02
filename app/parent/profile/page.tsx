import type { Metadata } from "next";
import Link from "next/link";
import {
  Bell,
  CalendarCheck,
  Camera,
  ChevronDown,
  ChevronRight,
  House,
  KeyRound,
  LogOut,
  Mail,
  MapPin,
  MessagesSquare,
  Phone,
  ShieldCheck,
  Smartphone,
  UtensilsCrossed,
} from "lucide-react";
import { requireRole } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { BRAND } from "@/lib/brand";
import { unreadCount } from "@/lib/notify";
import { myChildren, type Child } from "@/lib/parent";
import { userPhotoV } from "@/lib/user-photo";
import { cn, formatDate } from "@/lib/utils";
import { PasswordForm } from "@/app/account/password-form";
import { logoutAction } from "@/app/login/actions";
import { MyPhotoForm } from "@/components/photo-forms";
import { AlertChannels } from "./alert-channels";
import { AppCard, IconTile, LargeTitle, ListGroup, Pill, SectionLabel } from "@/components/student/ui";
import { ordinalYear } from "@/components/student/profile-ui";
import { StudentPhoto, UserPhoto } from "@/components/student-photo";

export const metadata: Metadata = { title: "Profile" };

/** The parent's own screen in the Parent App: their card, children, how alerts reach them, settings and sign out. */
export default async function ParentProfile() {
  const session = await requireRole("parent");
  const [me, kids, photoV, unread] = await Promise.all([
    queryOne<{ name: string; relation: string | null; mobile: string | null; whatsapp: string | null; email: string | null; address: string | null; since: string | null; alert_channels: "both" | "whatsapp" | "email" | null }>(
      `SELECT COALESCE(p.name, u.name) AS name, p.relation, COALESCE(p.mobile, u.mobile) AS mobile, p.whatsapp, COALESCE(p.email, u.email) AS email,
              p.address, COALESCE(p.created_at, u.created_at) AS since, p.alert_channels
         FROM users u LEFT JOIN parents p ON p.user_id = u.id WHERE u.id = ? LIMIT 1`,
      [session.uid]
    ),
    myChildren(session.uid),
    userPhotoV(session.uid),
    unreadCount(session.uid),
  ]);
  const ids = kids.map((k) => k.id);
  const ack = ids.length
    ? await queryOne<{ n: number | null }>(
        `SELECT COUNT(*) AS n FROM leave_requests WHERE student_id IN (${ids.map(() => "?").join(",")}) AND status IN ('pending','approved') AND parent_ack_at IS NULL`,
        ids
      )
    : null;
  const toAck = Number(ack?.n ?? 0);
  const q = await queryOne<{ open: number | null; answered: number | null }>(
    "SELECT SUM(status = 'open') AS open, SUM(status = 'answered') AS answered FROM parent_queries WHERE parent_user_id = ?",
    [session.uid]
  );
  const openQ = Number(q?.open ?? 0);
  const answeredQ = Number(q?.answered ?? 0);
  const name = me?.name ?? session.name;
  const living = kids.filter((k) => k.status !== "vacated");
  const whatsapp = me?.whatsapp ?? me?.mobile ?? null;
  const relation = me?.relation ? me.relation[0].toUpperCase() + me.relation.slice(1) : "Parent";
  const unreadN = Number(unread);

  return (
    <div className="space-y-6">
      <LargeTitle title="Profile" />

      {/* Parent card */}
      <section className="animate-pop-in relative overflow-clip rounded-[28px] bg-gradient-to-br from-ink-900 via-brand-800 to-brand-600 text-white shadow-[0_24px_48px_-20px] shadow-brand-800/70">
        <div className="grain absolute inset-0 opacity-70" aria-hidden />
        <div className="dots absolute inset-0 opacity-40 [mask-image:linear-gradient(to_left,black,transparent_70%)]" aria-hidden />
        <div className="absolute -right-12 -top-12 size-44 rounded-full bg-saffron-400/20 blur-2xl" aria-hidden />
        <div className="relative flex items-center gap-2.5 border-b border-white/10 px-5 py-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={BRAND.logo} alt={BRAND.short} className="size-7 rounded-lg ring-1 ring-white/20" />
          <p className="min-w-0 flex-1 truncate text-[11.5px] font-semibold text-white/80">{BRAND.name}</p>
          <p className="shrink-0 text-[9.5px] font-bold uppercase tracking-[0.2em] text-white/50">Parent</p>
        </div>
        <div className="relative px-5 pb-5 pt-4">
          <div className="flex items-center gap-4">
            <a href="#photo" className="relative shrink-0" aria-label="Change my photo">
              <UserPhoto id={session.uid} name={name} v={photoV} size="xl" square className="shadow-lg ring-2 ring-white/40" />
              <span className="absolute -bottom-1.5 -right-1.5 grid size-8 place-items-center rounded-full bg-white text-brand-700 shadow-md ring-2 ring-brand-700">
                <Camera className="size-4" />
              </span>
            </a>
            <div className="min-w-0">
              <p className="font-display text-[1.45rem] font-semibold leading-tight">{name}</p>
              <p className="mt-0.5 truncate text-[13px] text-white/75">
                {relation} of {kids.map((k) => k.full_name.split(" ")[0]).join(" & ") || "—"}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <span className="rounded-full bg-white/12 px-2 py-0.5 text-[11px] font-semibold ring-1 ring-white/15">
                  {living.length} {living.length === 1 ? "child" : "children"} in the hostel
                </span>
                {me?.since && <span className="rounded-full bg-white/12 px-2 py-0.5 text-[11px] font-semibold ring-1 ring-white/15">Since {formatDate(me.since, { month: "short", year: "numeric" })}</span>}
              </div>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-2">
            <div className="min-w-0 rounded-2xl bg-black/15 px-3 py-2.5 ring-1 ring-white/10">
              <p className="text-[9.5px] font-bold uppercase tracking-wider text-white/55">Mobile</p>
              <p className="num mt-0.5 truncate text-[14.5px] font-semibold tracking-wide">{me?.mobile ?? "—"}</p>
            </div>
            <div className="min-w-0 rounded-2xl bg-black/15 px-3 py-2.5 ring-1 ring-white/10">
              <p className="text-[9.5px] font-bold uppercase tracking-wider text-white/55">WhatsApp</p>
              <p className="num mt-0.5 truncate text-[14.5px] font-semibold tracking-wide">{whatsapp ?? "—"}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Shortcuts */}
      <div className="grid grid-cols-3 gap-2.5">
        {[
          { href: "/parent/leave", label: "Leave", sub: toAck ? `${toAck} to confirm` : "Up to date", hot: toAck > 0, icon: CalendarCheck, cls: "from-sky-400 to-blue-600" },
          { href: "/parent/meals", label: "Meals", sub: "Last 14 days", hot: false, icon: UtensilsCrossed, cls: "from-emerald-400 to-teal-600" },
          { href: "/parent/alerts", label: "Alerts", sub: unreadN ? `${unreadN} new` : "All read", hot: unreadN > 0, icon: Bell, cls: "from-rose-400 to-pink-600" },
        ].map((s) => (
          <Link key={s.href} href={s.href} className="block transition active:scale-[0.97]">
            <AppCard className="px-3 py-3">
              <span className={cn("grid size-9 place-items-center rounded-xl bg-gradient-to-br text-white shadow-sm", s.cls)}>
                <s.icon className="size-[18px]" />
              </span>
              <p className="mt-2 truncate text-[13.5px] font-semibold text-body">{s.label}</p>
              <p className={cn("truncate text-[11px]", s.hot ? "font-semibold text-rose-600" : "text-muted")}>{s.sub}</p>
            </AppCard>
          </Link>
        ))}
      </div>

      {/* Children */}
      <section>
        <SectionLabel>{kids.length === 1 ? "Your child" : `Your children · ${kids.length}`}</SectionLabel>
        <div className="space-y-3">
          {kids.map((k) => (
            <ChildCard key={k.id} k={k} />
          ))}
        </div>
      </section>

      {/* How alerts reach the parent (PP-09) */}
      <section>
        <SectionLabel>How you get alerts</SectionLabel>
        <AppCard className="p-3">
          <AlertChannels value={me?.alert_channels ?? "both"} whatsapp={whatsapp} email={me?.email ?? null} />
          {me?.address && (
            <p className="mt-3 flex items-start gap-2 border-t border-line/70 px-1 pt-3 text-[12.5px] text-muted">
              <MapPin className="mt-0.5 size-3.5 shrink-0 text-brand-600" />
              <span className="min-w-0">{me.address}</span>
            </p>
          )}
          <p className="mt-2 px-1 text-[11.5px] leading-snug text-muted">To change your number, email or address, ask the hostel office.</p>
        </AppCard>
      </section>

      {/* Questions to the office (PP-08) */}
      <Link href="/parent/questions" className="block transition active:scale-[0.99]">
        <AppCard className="flex items-center gap-3 p-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-violet-400 to-fuchsia-600 text-white shadow-sm">
            <MessagesSquare className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold text-body">Ask the hostel office</span>
            <span className="block truncate text-xs text-muted">{openQ ? `${openQ} question${openQ === 1 ? "" : "s"} waiting for a reply` : answeredQ ? `${answeredQ} answered` : "Send a question about fees, leave, food or anything else"}</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-ink-300" />
        </AppCard>
      </Link>

      {/* Settings */}
      <section>
        <SectionLabel>Settings</SectionLabel>
        <ListGroup>
          <details className="group">
            <summary className="flex min-h-[56px] cursor-pointer list-none items-center gap-3 px-4 py-2.5 transition active:bg-canvas [&::-webkit-details-marker]:hidden">
              <IconTile icon={Camera} tint="sky" />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-medium text-body">My photo</span>
                <span className="block text-xs text-muted">{photoV ? "Helps staff recognise you" : "No photo yet"}</span>
              </span>
              <ChevronDown className="size-4 text-ink-300 transition group-open:rotate-180" />
            </summary>
            <div id="photo" className="scroll-mt-28 border-t border-line/80 p-4">
              <MyPhotoForm userId={session.uid} name={name} v={photoV} help="A clear photo helps the warden and gate staff recognise you when you visit or pick up your child." />
            </div>
          </details>
          <details className="group">
            <summary className="flex min-h-[56px] cursor-pointer list-none items-center gap-3 px-4 py-2.5 transition active:bg-canvas [&::-webkit-details-marker]:hidden">
              <IconTile icon={KeyRound} tint="violet" />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-medium text-body">Change password</span>
                <span className="block text-xs text-muted">8+ characters, a letter and a number</span>
              </span>
              <ChevronDown className="size-4 text-ink-300 transition group-open:rotate-180" />
            </summary>
            <div className="border-t border-line/80 p-4">
              <PasswordForm />
            </div>
          </details>
          <details className="group">
            <summary className="flex min-h-[56px] cursor-pointer list-none items-center gap-3 px-4 py-2.5 transition active:bg-canvas [&::-webkit-details-marker]:hidden">
              <IconTile icon={Smartphone} tint="lime" />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-medium text-body">Add to home screen</span>
                <span className="block text-xs text-muted">Open the app with one tap, even offline</span>
              </span>
              <ChevronDown className="size-4 text-ink-300 transition group-open:rotate-180" />
            </summary>
            <ol className="space-y-2 border-t border-line/80 p-4 text-[13px] text-body">
              {[
                ["Android", "Open the sign-in page in Chrome and tap Install (or ⋮ → Install app)."],
                ["iPhone", "Open the sign-in page in Safari, tap Share, then Add to Home Screen."],
                ["Then", "The C.A.T Parent icon opens the app full-screen and keeps the last pages for when you're offline."],
              ].map(([k, v]) => (
                <li key={k} className="flex gap-2.5">
                  <span className="w-16 shrink-0 text-[12px] font-bold uppercase tracking-wide text-muted">{k}</span>
                  <span className="min-w-0 leading-snug">{v}</span>
                </li>
              ))}
            </ol>
          </details>
          <div className="flex items-start gap-3 px-4 py-3">
            <IconTile icon={ShieldCheck} tint="amber" />
            <p className="min-w-0 flex-1 pt-0.5 text-xs leading-relaxed text-muted">You stay signed in on this phone until you sign out. The hostel office will never ask for your password.</p>
          </div>
        </ListGroup>
      </section>

      <form action={logoutAction}>
        <button className="flex h-14 w-full items-center justify-center gap-2 rounded-[22px] bg-white text-[15px] font-semibold text-rose-600 shadow-sm ring-1 ring-rose-100 transition active:scale-[0.98] active:bg-rose-50">
          <LogOut className="size-[18px]" /> Sign out
        </button>
      </form>

      <div className="flex flex-col items-center gap-1.5 pb-1 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={BRAND.logo} alt={BRAND.short} className="size-9 rounded-xl opacity-90" />
        <p className="text-[11px] text-muted">{BRAND.name} · Parent app</p>
      </div>
    </div>
  );
}

/** One child: photo, course, room and status, with shortcuts to their screens and the warden. */
function ChildCard({ k }: { k: Child }) {
  const first = k.full_name.split(" ")[0];
  const q = `?child=${k.id}`;
  return (
    <AppCard className="overflow-hidden">
      <Link href={`/parent${q}`} className="flex items-center gap-3 p-4 transition active:bg-canvas">
        <StudentPhoto id={k.id} name={k.full_name} v={k.photo_v} size="lg" square />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15.5px] font-semibold text-body">{k.full_name}</p>
          <p className="truncate text-xs text-muted">
            {k.course ?? "Student"}
            {k.year_of_study ? ` · ${ordinalYear(k.year_of_study)}` : ""}
          </p>
          <p className="truncate text-xs text-muted">{k.room_number ? `Room ${k.room_number}${k.block_name ? ` · ${k.block_name}` : ""}` : "No room yet"}</p>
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
      </Link>
      <div className="grid grid-cols-4 divide-x divide-line/70 border-t border-line/70 text-center">
        {[
          { href: `/parent${q}`, label: "Home", icon: House },
          { href: `/parent/leave${q}`, label: "Leave", icon: CalendarCheck },
          { href: `/parent/meals${q}`, label: "Meals", icon: UtensilsCrossed },
        ].map((l) => (
          <Link key={l.label} href={l.href} className="flex flex-col items-center gap-0.5 py-2.5 text-[11.5px] font-semibold text-brand-700 transition active:bg-canvas">
            <l.icon className="size-4" /> {l.label}
          </Link>
        ))}
        {k.warden_mobile ? (
          <a href={`tel:${k.warden_mobile}`} aria-label={`Call ${k.warden_name ?? "the warden"} about ${first}`} className="flex flex-col items-center gap-0.5 py-2.5 text-[11.5px] font-semibold text-brand-700 transition active:bg-canvas">
            <Phone className="size-4" /> Warden
          </a>
        ) : (
          <span className="flex flex-col items-center gap-0.5 py-2.5 text-[11.5px] font-semibold text-ink-300">
            <Phone className="size-4" /> Warden
          </span>
        )}
      </div>
    </AppCard>
  );
}
