import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";
import { getMeals } from "@/lib/meals";
import { PageHeader } from "@/components/ui/misc";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const [settings, meals] = await Promise.all([getSettings(), getMeals()]);
  return (
    <>
      <PageHeader title="Settings" description="Hostel name, meal timings, night headcount rules and alerts to parents." />
      <SettingsForm settings={settings} meals={meals} />
    </>
  );
}
