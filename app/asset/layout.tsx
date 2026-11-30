import { AppShell } from "@/components/shell/app-shell";

export default function AssetLayout({ children }: { children: React.ReactNode }) {
  return <AppShell roles={["asset", "admin"]}>{children}</AppShell>;
}
