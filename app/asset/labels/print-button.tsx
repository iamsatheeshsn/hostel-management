"use client";

import { Printer } from "lucide-react";
import { buttonClass } from "@/components/ui/button";

export function PrintButton({ count, size = "md", className }: { count: number; size?: "sm" | "md" | "lg"; className?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className={buttonClass("primary", size, className)}>
      <Printer className="size-4" /> Print {count} label{count === 1 ? "" : "s"}
    </button>
  );
}
