import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { query } from "@/lib/db";
import { getMeals, localDate } from "@/lib/meals";
import { isoWeekday } from "@/lib/waste";
import { PageHeader } from "@/components/ui/misc";
import { MenuForm } from "./menu-form";

export const metadata: Metadata = { title: "Weekly menu" };

export default async function MenuPage() {
  await requireRole("canteen", "admin");
  const [meals, rows] = await Promise.all([getMeals(), query<{ weekday: number; meal_code: string; dishes: string }>("SELECT weekday, meal_code, dishes FROM weekly_menu")]);
  const menu = Object.fromEntries(rows.map((r) => [`${r.weekday}_${r.meal_code}`, r.dishes]));
  return (
    <>
      <PageHeader title="Weekly menu" description="The dishes for each meal. Students see today's menu, and the waste form starts with these dishes." />
      <MenuForm meals={meals.map((m) => ({ code: m.code, name: m.name }))} menu={menu} todayIdx={isoWeekday(localDate())} />
    </>
  );
}
