import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";
import { getMeals } from "@/lib/meals";
import { PageHeader } from "@/components/ui/misc";
import { SettingsForm } from "./settings-form";
import { requirePage } from "@/lib/rbac";
import { perms } from "@/lib/rbac";
import { ReadOnly } from "@/components/ui/read-only";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requirePage("settings");
  const may = await perms("settings");
  const [settings, meals] = await Promise.all([getSettings(), getMeals()]);
  return (
    <>
      <PageHeader title="Settings" description="Hostel name, meal timings and QR, night headcount rules, complaints and alerts to parents." />
      <ReadOnly when={!may.edit}>
        <SettingsForm settings={settings} meals={meals} />
      </ReadOnly>
    </>
  );
}
