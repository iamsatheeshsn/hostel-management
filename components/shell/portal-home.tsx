import { BedDouble, Bell, ClipboardCheck, DoorOpen, MoonStar, Package, QrCode, Scale, UtensilsCrossed } from "lucide-react";
import type { Role } from "@/lib/session";
import { requireRole } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { Card } from "@/components/ui/card";

const CONTENT: Record<Exclude<Role, "admin" | "staff" | "asset">, { title: string; intro: string; items: { icon: React.ComponentType<{ className?: string }>; label: string; hint: string }[] }> = {
  warden: {
    title: "Warden desk",
    intro: "Your night round and check-in tools are being built. They will appear here as soon as they are ready.",
    items: [
      { icon: MoonStar, label: "Night round", hint: "Mark room presence and tomorrow's meals, room by room." },
      { icon: DoorOpen, label: "Check-out / check-in", hint: "Record when students leave and return." },
      { icon: BedDouble, label: "Students out", hint: "See who is outside the hostel right now." },
    ],
  },
  canteen: {
    title: "Canteen desk",
    intro: "Meal scanning, stock and waste tools are being built and will appear here.",
    items: [
      { icon: QrCode, label: "Meal scanner", hint: "Scan student QR codes at the counter." },
      { icon: Package, label: "Inventory", hint: "Purchases, bills and available stock." },
      { icon: Scale, label: "Food waste", hint: "Prepared vs used, in kg." },
    ],
  },
  parent: {
    title: "Parent portal",
    intro: "Soon you will see your child's leave requests, meals and alerts here.",
    items: [
      { icon: ClipboardCheck, label: "Leave requests", hint: "Requests and approvals." },
      { icon: UtensilsCrossed, label: "Meals", hint: "Meals taken and missed." },
      { icon: Bell, label: "Alerts", hint: "Every message sent to you." },
    ],
  },
  student: {
    title: "Student app",
    intro: "Your meal QR code, leave requests and room details are coming soon.",
    items: [
      { icon: QrCode, label: "My meal QR", hint: "Show it at the counter." },
      { icon: DoorOpen, label: "Leave requests", hint: "Apply and track approvals." },
      { icon: UtensilsCrossed, label: "Meal history", hint: "Meals booked and taken." },
    ],
  },
};

export async function PortalHome({ role }: { role: Exclude<Role, "admin" | "staff" | "asset"> }) {
  const session = await requireRole(role);
  const c = CONTENT[role];
  let room: { room_number: string; block_name: string; bed_no: number } | null = null;
  if (role === "student") {
    room = await queryOne(
      `SELECT r.room_number, b.name AS block_name, bd.bed_no FROM students s
         JOIN room_allocations ra ON ra.student_id = s.id AND ra.end_date IS NULL
         JOIN rooms r ON r.id = ra.room_id JOIN blocks b ON b.id = r.block_id JOIN beds bd ON bd.id = ra.bed_id
        WHERE s.user_id = ?`,
      [session.uid]
    );
  }
  return (
    <div className="space-y-6">
      <section className="hero-mesh isolate relative animate-fade-up overflow-clip rounded-[28px] px-6 py-8 text-white sm:px-8 shadow-[0_24px_50px_-24px] shadow-brand-900/50"><div className="mesh-grid pointer-events-none absolute inset-0 -z-10" aria-hidden /><div className="pointer-events-none absolute -right-10 -top-16 -z-10 size-56 rounded-full bg-white/10 blur-3xl" aria-hidden />
        <p className="text-sm text-ink-300">Hello, {session.name.split(" ")[0]}</p>
        <h1 className="mt-2 font-display text-3xl font-medium tracking-tight sm:text-4xl">{c.title}</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-300">{c.intro}</p>
        {room && (
          <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm font-semibold">
            <BedDouble className="size-4 text-saffron-300" /> Room {room.room_number} · Bed {room.bed_no} · {room.block_name}
          </p>
        )}
      </section>
      <div className="grid gap-4 sm:grid-cols-3">
        {c.items.map(({ icon: Icon, label, hint }) => (
          <Card key={label} className="p-5">
            <span className="grid size-10 place-items-center rounded-xl bg-canvas text-ink-400">
              <Icon className="size-5" />
            </span>
            <p className="mt-4 font-semibold text-body">{label}</p>
            <p className="mt-1 text-sm text-muted">{hint}</p>
            <p className="mt-4 inline-block rounded-md bg-saffron-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-saffron-700">Coming soon</p>
          </Card>
        ))}
      </div>
    </div>
  );
}
