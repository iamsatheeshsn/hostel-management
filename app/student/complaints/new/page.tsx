import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { masterOptions } from "@/lib/masters";
import { myStudent } from "@/lib/student";
import { roomAssets } from "@/lib/assets";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { LargeTitle } from "@/components/student/ui";
import { ComplaintForm } from "./complaint-form";

export const metadata: Metadata = { title: "New complaint" };

export default async function NewComplaint({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const session = await requireRole("student");
  const me = await myStudent(session.uid);
  if (!me) redirect("/login/student");
  const sp = await searchParams;
  const [categories, assets] = await Promise.all([masterOptions("complaint_category"), me.room_id ? roomAssets(me.room_id) : Promise.resolve([])]);

  return (
    <div className="space-y-5">
      <Link href="/student/complaints" className="-ml-1 inline-flex items-center gap-0.5 pt-2 text-[15px] font-semibold text-brand-600 transition active:opacity-60">
        <ChevronLeft className="size-5" /> Complaints
      </Link>
      <LargeTitle title="New complaint" sub="Tell the warden what's broken. Four quick steps." />
      <ComplaintForm
        categories={categories.map((c) => ({ value: c.value, label: c.label }))}
        room={me.room_id ? { number: me.room_number ?? "", block: me.block_name ?? "" } : null}
        assets={assets.map((a) => ({ id: a.id, label: `${a.type} · ${a.asset_no}`, category: a.category, broken: a.status === "damaged" || a.status === "repair" }))}
        disabled={me.status !== "active"}
        initialCategory={categories.some((c) => c.value === sp.category) ? sp.category : ""}
      />
    </div>
  );
}
