import { Boxes, ChefHat, GraduationCap, HeartHandshake, MoonStar, ShieldCheck, Smartphone } from "lucide-react";
import type { Role } from "@/lib/session";

export const PORTAL_ICONS: Record<Role, React.ComponentType<{ className?: string; strokeWidth?: number }>> = {
  admin: ShieldCheck,
  warden: MoonStar,
  canteen: ChefHat,
  staff: GraduationCap,
  asset: Boxes,
  student: Smartphone,
  parent: HeartHandshake,
};
