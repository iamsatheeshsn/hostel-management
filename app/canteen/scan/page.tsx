import type { Metadata } from "next";
import { requirePage } from "@/lib/rbac";
import { currentMeal, getMeals } from "@/lib/meals";
import { PageHeader } from "@/components/ui/misc";
import { Scanner } from "./scanner";

export const metadata: Metadata = { title: "Meal scanner" };

export default async function ScanPage() {
  await requirePage("scanner");
  const meals = await getMeals();
  const cur = currentMeal(meals);
  return (
    <>
      <PageHeader title="Meal scanner" description="Scan each student's live QR from their phone. Green means serve; anything else, read the message." />
      <Scanner meals={meals} defaultMeal={cur?.code ?? null} />
    </>
  );
}
