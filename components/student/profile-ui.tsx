import Link from "next/link";
import { Mail, MessageCircle, Phone } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { UserPhoto } from "@/components/student-photo";

// Building blocks of the student profile page, shared by the Admin Console and the Hostel Staff portal.

/** "4 months", "12 days", "1.5 years" */
export function stayLength(from: string | null, to?: string | null) {
  if (!from) return "";
  const days = Math.max(0, Math.round(((to ? new Date(to) : new Date()).getTime() - new Date(from).getTime()) / 86_400_000));
  if (days < 31) return `${days} day${days === 1 ? "" : "s"}`;
  const months = Math.round(days / 30.4);
  if (months < 12) return `${months} month${months === 1 ? "" : "s"}`;
  const years = (days / 365).toFixed(1).replace(/\.0$/, "");
  return `${years} year${years === "1" ? "" : "s"}`;
}

export const ordinalYear = (y: number) => `${y}${["th", "st", "nd", "rd"][y] ?? "th"} year`;

/** A small label on the dark profile header. */
export function HeroChip({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-white/90 ring-1 ring-white/15">{children}</span>;
}

/** Call / Email / WhatsApp button on the profile header. */
export function QuickLink({ href, icon, external, children }: { href: string; icon: React.ReactNode; external?: boolean; children: React.ReactNode }) {
  return (
    <a
      href={href}
      {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white/10 px-3.5 text-sm font-semibold text-white ring-1 ring-white/20 backdrop-blur transition hover:bg-white/20"
    >
      {icon}
      {children}
    </a>
  );
}

export type ProfileFact = { label: string; value: string; sub?: string; icon: React.ComponentType<{ className?: string }>; href?: string; alert?: boolean };

/** The strip of key facts at the bottom of the profile header: one per row on phones, 2 × 2, then one row. */
export function ProfileFacts({ facts }: { facts: ProfileFact[] }) {
  return (
    <div className="grid grid-cols-1 border-t border-white/10 bg-black/15 sm:grid-cols-2 xl:grid-cols-4">
      {facts.map((f, i) => {
        const body = (
          <>
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-white/10 text-saffron-300 ring-1 ring-white/10">
              <f.icon className="size-[18px]" />
            </span>
            <span className="min-w-0">
              <span className="block text-[10.5px] font-bold uppercase tracking-[0.12em] text-white/55">{f.label}</span>
              <span className="block truncate text-[15px] font-semibold">{f.value}</span>
              {f.sub && <span className={cn("block truncate text-[11px]", f.alert ? "font-semibold text-rose-200" : "text-white/60")}>{f.sub}</span>}
            </span>
          </>
        );
        const cls = cn("flex items-center gap-3 border-white/10 px-5 py-4 sm:px-6", i > 0 && "border-t", i === 1 && "sm:border-t-0", i % 2 === 1 && "sm:border-l", i > 0 && "xl:border-l xl:border-t-0");
        return f.href ? (
          <Link key={f.label} href={f.href} className={cn(cls, "transition hover:bg-white/5")}>
            {body}
          </Link>
        ) : (
          <div key={f.label} className={cls}>
            {body}
          </div>
        );
      })}
    </div>
  );
}

export type ParentRow = { name: string; relation: string; mobile: string; whatsapp: string | null; email: string | null; is_primary?: number; siblings?: number; photo_v: number | null; user_id: number | null };

/** Parent / guardian card with one-tap call and WhatsApp. `action` adds a button per parent (e.g. set photo). */
export function ParentCards({ parents, action }: { parents: ParentRow[]; action?: (p: ParentRow) => React.ReactNode }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader title="Parent / guardian" description={parents.length > 1 ? `${parents.length} linked` : undefined} />
      <div className="divide-y divide-line">
        {parents.length === 0 && <p className="px-5 py-4 text-sm text-muted">No parent linked.</p>}
        {parents.map((p) => (
          <div key={p.mobile} className="px-5 py-4">
            <div className="flex items-center gap-3">
              {p.user_id ? <UserPhoto id={p.user_id} name={p.name} v={p.photo_v} size="lg" /> : null}
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-body">{p.name}</p>
                <p className="text-xs text-muted">
                  <span className="capitalize">{p.relation}</span>
                  {p.is_primary ? " · main contact" : ""}
                </p>
              </div>
              {action?.(p)}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <a href={`tel:${p.mobile}`} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-canvas text-xs font-semibold text-body ring-1 ring-line hover:text-brand-700">
                <Phone className="size-3.5" /> {p.mobile}
              </a>
              {p.whatsapp ? (
                <a href={`https://wa.me/91${p.whatsapp}`} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#e7f8ee] text-xs font-semibold text-[#128c4a] ring-1 ring-[#bfe9cf] hover:brightness-95">
                  <MessageCircle className="size-3.5" /> WhatsApp
                </a>
              ) : (
                <span className="inline-flex h-9 items-center justify-center rounded-xl bg-canvas text-xs text-muted ring-1 ring-line">No WhatsApp</span>
              )}
            </div>
            {p.email && (
              <a href={`mailto:${p.email}`} className="mt-2 flex items-center gap-2 break-all text-xs text-muted hover:text-brand-700">
                <Mail className="size-3.5 shrink-0" /> {p.email}
              </a>
            )}
            {!!p.siblings && p.siblings > 0 && <p className="mt-2 text-xs font-medium text-saffron-700">Also parent of {p.siblings} other resident{p.siblings > 1 ? "s" : ""}</p>}
          </div>
        ))}
      </div>
    </Card>
  );
}

/** Label / value rows (personal details). Empty values show a dash. */
export function DetailRows({ title, rows }: { title: string; rows: [string, React.ReactNode][] }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader title={title} />
      <dl className="divide-y divide-line text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex gap-4 px-5 py-3">
            <dt className="w-28 shrink-0 text-muted">{k}</dt>
            <dd className="min-w-0 flex-1 break-words font-medium text-body">{v || "—"}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
