import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Fraunces } from "next/font/google";
import "./globals.css";
import { FormValidation } from "@/components/form-validation";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" });
const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", display: "swap", axes: ["opsz"] });

export const metadata: Metadata = {
  title: { default: "Hostel Management", template: "%s · Hostel Management" },
  description: "Rooms, students, food and parents: one calm place for the whole hostel.",
};

export const viewport: Viewport = { themeColor: "#0d1b18" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${jakarta.variable} ${fraunces.variable}`}>
      <body className="min-h-dvh">
        {children}
        <FormValidation />
      </body>
    </html>
  );
}
