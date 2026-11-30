"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Send } from "lucide-react";
import { markWhatsappSentAction } from "@/app/leave-actions";
import { cn } from "@/lib/utils";

/** Opens WhatsApp with the message typed in, then marks the alert as sent. */
export function WhatsAppSendButton({ id, href, className }: { id: number; href: string; className?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        window.open(href, "_blank", "noopener,noreferrer");
        start(async () => {
          await markWhatsappSentAction(id);
          router.refresh();
        });
      }}
      className={cn(
        "inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#25d366] px-4 text-sm font-bold text-[#073b1f] shadow-sm shadow-[#25d366]/30 transition hover:brightness-95 active:scale-[0.98] disabled:opacity-50 sm:h-9",
        className
      )}
    >
      {pending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} Send
    </button>
  );
}
