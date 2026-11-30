import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <p className="num text-8xl font-semibold text-brand-600">404</p>
        <h1 className="mt-3 font-display text-2xl font-semibold text-ink-900">This page isn&apos;t here</h1>
        <p className="mt-2 text-sm text-muted">It may have been moved, or the link is incorrect.</p>
        <Link href="/" className={buttonClass("primary", "md", "mt-6")}>Go to my dashboard</Link>
      </div>
    </div>
  );
}
