import type { Role } from "./session";

/** Name, look and sign-in copy for each portal. */
export const PORTALS: Record<
  Role,
  { title: string; who: string; theme: string; headline: [string, string]; description: string; highlights: string[]; identifierHint: string }
> = {
  admin: {
    title: "Admin Console",
    who: "hostel administrators",
    theme: "Emerald & gold",
    headline: ["Every room, every meal, every student,", "in one calm place."],
    description: "Allocate rooms, approve leave, keep an eye on the kitchen and keep parents informed, without registers or phone calls.",
    highlights: ["Rooms & beds", "Students & parents", "Leave approvals", "Reports & backups"],
    identifierHint: "you@college.edu",
  },
  warden: {
    title: "Warden Desk",
    who: "wardens",
    theme: "Midnight indigo",
    headline: ["Your night round,", "room by room."],
    description: "Mark who is in, book tomorrow's meals in a few taps, and record every student who leaves or comes back.",
    highlights: ["Night round", "Tomorrow's meals", "Check-out / check-in", "WhatsApp to parents"],
    identifierHint: "warden email or mobile",
  },
  canteen: {
    title: "Canteen Kitchen",
    who: "canteen staff",
    theme: "Spice & turmeric",
    headline: ["Cook right, serve fast,", "waste less."],
    description: "Scan meal QR codes at the counter, keep the store stocked with bills attached, and see how much food goes to waste.",
    highlights: ["QR meal scanner", "Stock & bills", "Weekly menu", "Food waste in kg"],
    identifierHint: "canteen email or mobile",
  },
  staff: {
    title: "Staff Desk",
    who: "hostel staff",
    theme: "Ocean teal",
    headline: ["Every trip in and out,", "on record."],
    description: "Check students out and back in at the gate, look up any student or room, and send parent alerts on WhatsApp.",
    highlights: ["Gate check-out / in", "Students & rooms", "Late-return alerts", "WhatsApp to parents"],
    identifierHint: "staff email or mobile",
  },
  asset: {
    title: "Asset Desk",
    who: "asset managers",
    theme: "Slate & copper",
    headline: ["Every chair, plate and fan,", "numbered and in its place."],
    description: "Add hostel assets in bulk with their own numbers, assign them to rooms or the kitchen, move them, and print tag labels.",
    highlights: ["Unique asset numbers", "Rooms & kitchen", "Moves & history", "QR tag labels"],
    identifierHint: "asset manager email or mobile",
  },
  student: {
    title: "Student App",
    who: "students",
    theme: "Aurora violet",
    headline: ["Your meals, room and leave,", "in your pocket."],
    description: "Show your live meal QR at the counter, book tomorrow's meals, ask for leave and follow it until you're back.",
    highlights: ["Meal QR", "Leave requests", "Meal history", "Alerts"],
    identifierHint: "college email or mobile",
  },
  parent: {
    title: "Parent Portal",
    who: "parents and guardians",
    theme: "Dawn blue",
    headline: ["Know your child is", "safe and well fed."],
    description: "See leave requests and approvals, when your child left and came back, and which meals they had, any time.",
    highlights: ["Leave & approvals", "In & out times", "Meals taken", "Alerts history"],
    identifierHint: "your email or mobile",
  },
};
