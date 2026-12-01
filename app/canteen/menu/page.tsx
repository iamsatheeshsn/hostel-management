import type { Metadata } from "next";
import { requirePage } from "@/lib/rbac";
import { query } from "@/lib/db";
import { getMeals, localDate } from "@/lib/meals";
import { isoWeekday } from "@/lib/waste";
import { PageHeader } from "@/components/ui/misc";
import { MenuForm } from "./menu-form";
import { perms } from "@/lib/rbac";
import { ReadOnly } from "@/components/ui/read-only";

export const metadata: Metadata = { title: "Weekly menu" };

export default async function MenuPage() {
  await requirePage("meals");
  const may = await perms("meals");
  const [meals, rows] = await Promise.all([getMeals(), query<{ weekday: number; meal_code: string; dishes: string }>("SELECT weekday, meal_code, dishes FROM weekly_menu")]);
  const menu = Object.fromEntries(rows.map((r) => [`${r.weekday}_${r.meal_code}`, r.dishes]));
  return (
    <>
      <PageHeader title="Weekly menu" description="The dishes for each meal. Students see today's menu, and the waste form starts with these dishes." />
      <ReadOnly when={!may.edit}>
      <MenuForm meals={meals.map((m) => ({ code: m.code, name: m.name }))} menu={menu} todayIdx={isoWeekday(localDate())} />
      </ReadOnly>
    </>
  );
}
