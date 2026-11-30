import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { WhatsAppQueue } from "@/components/whatsapp-queue";

export const metadata: Metadata = { title: "WhatsApp to send" };

export default async function WardenWhatsApp({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireRole("warden");
  return (
    <>
      <PageHeader title="WhatsApp to send" description="Tap Send to open WhatsApp with the message ready, then press send in WhatsApp." />
      <Card className="overflow-hidden">
        <WhatsAppQueue path="/warden/whatsapp" params={await searchParams} />
      </Card>
    </>
  );
}
