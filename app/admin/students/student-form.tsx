"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Camera, GraduationCap, HeartHandshake, ListPlus, Phone, UserRound, UtensilsCrossed } from "lucide-react";
import { PhotoField } from "./photo-field";
import type { StudentExtraField } from "@/lib/masters";
import { Card } from "@/components/ui/card";
import { Field, FormAlert, Input, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { buttonClass } from "@/components/ui/button";
import type { FormState } from "@/lib/utils";

export type StudentValues = Partial<Record<string, string | number | null>>;

function Section({ icon, title, description, children }: { icon: React.ReactNode; title: string; description: string; children: React.ReactNode }) {
  return (
    <Card className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[240px_1fr]">
      <div>
        <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-600">{icon}</span>
        <h2 className="mt-3 font-semibold text-body">{title}</h2>
        <p className="mt-1 text-[13px] leading-relaxed text-muted">{description}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </Card>
  );
}

export function StudentForm({
  action,
  values = {},
  submitLabel,
  cancelHref,
  courses = [],
  departments = [],
  extras = [],
}: {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  values?: StudentValues;
  submitLabel: string;
  cancelHref: string;
  courses?: string[];
  departments?: string[];
  extras?: StudentExtraField[];
}) {
  const [state, formAction] = useActionState(action, null);
  const e = state?.errors ?? {};
  const v = (k: string) => (state?.values?.[k] ?? values[k] ?? "") as string;
  const f = (name: string, label: string, opts: { required?: boolean; type?: string; placeholder?: string; hint?: string; className?: string; inputMode?: "numeric" | "email" | "tel" } = {}) => (
    <Field label={label} htmlFor={name} required={opts.required} error={e[name]} hint={opts.hint} className={opts.className}>
      <Input id={name} name={name} type={opts.type ?? "text"} defaultValue={v(name)} placeholder={opts.placeholder} inputMode={opts.inputMode} invalid={!!e[name]} />
    </Field>
  );

  return (
    <form action={formAction} className="space-y-5">
      {values.id && <input type="hidden" name="id" value={String(values.id)} />}
      <FormAlert state={state} />

      <Section icon={<Camera className="size-5" />} title="Photo" description="Used to identify the student at the canteen counter and on their hostel ID.">
        <PhotoField id={values.id ? Number(values.id) : undefined} name={String(values.full_name ?? "")} v={values.photo_v as string | number | null} error={e.photo} />
      </Section>

      <Section icon={<UserRound className="size-5" />} title="Personal details" description="Basic identity details used across the hostel.">
        {f("full_name", "Full name", { required: true, placeholder: "e.g. Arjun Krishnan", className: "sm:col-span-2" })}
        {f("reg_no", "Register / roll no.", { required: true, placeholder: "e.g. HM2026001" })}
        <Field label="Gender" htmlFor="gender" required error={e.gender}>
          <Select id="gender" name="gender" defaultValue={v("gender")} invalid={!!e.gender}>
            <option value="">Select…</option>
            <option value="male">Male</option>
            <option value="female">Female</option>
            <option value="other">Other</option>
          </Select>
        </Field>
        {f("dob", "Date of birth", { type: "date" })}
        <Field label="Blood group" htmlFor="blood_group">
          <Select id="blood_group" name="blood_group" defaultValue={v("blood_group")}>
            <option value="">—</option>
            {["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"].map((b) => (
              <option key={b}>{b}</option>
            ))}
          </Select>
        </Field>
      </Section>

      <Section icon={<GraduationCap className="size-5" />} title="Academic" description="Course details help wardens and reports.">
        {(["course", "department"] as const).map((k) => {
          const list = k === "course" ? courses : departments;
          const cur = v(k);
          return (
            <Field key={k} label={k === "course" ? "Course" : "Department"} htmlFor={k} error={e[k]} hint={list.length ? undefined : "Add choices in Masters first"}>
              <Select id={k} name={k} defaultValue={cur} invalid={!!e[k]}>
                <option value="">—</option>
                {list.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
                {cur && !list.includes(cur) && <option value={cur}>{cur}</option>}
              </Select>
            </Field>
          );
        })}
        <Field label="Year of study" htmlFor="year_of_study" error={e.year_of_study}>
          <Select id="year_of_study" name="year_of_study" defaultValue={v("year_of_study") === "" ? "" : String(v("year_of_study"))}>
            <option value="">—</option>
            {[1, 2, 3, 4, 5, 6].map((y) => (
              <option key={y} value={y}>
                Year {y}
              </option>
            ))}
          </Select>
        </Field>
        {f("joined_on", "Hostel joining date", { required: true, type: "date" })}
      </Section>

      <Section icon={<Phone className="size-5" />} title="Contact" description="Mobile and email must be unique. They are also used for the student's meal QR code.">
        {f("mobile", "Mobile number", { required: true, placeholder: "10-digit number", inputMode: "tel" })}
        {f("email", "Email", { required: true, type: "email", placeholder: "name@college.edu", inputMode: "email" })}
        <Field label="Home address" htmlFor="address" className="sm:col-span-2">
          <Textarea id="address" name="address" defaultValue={v("address")} rows={2} />
        </Field>
      </Section>

      <Section icon={<UtensilsCrossed className="size-5" />} title="Food" description="Shown to the canteen when planning meals.">
        <Field label="Food preference" htmlFor="food_preference" required>
          <Select id="food_preference" name="food_preference" defaultValue={v("food_preference") || "non_veg"}>
            <option value="non_veg">Non-vegetarian</option>
            <option value="veg">Vegetarian</option>
          </Select>
        </Field>
        {f("allergies", "Allergies / diet notes", { placeholder: "e.g. Peanut allergy" })}
      </Section>

      {extras.length > 0 && (
        <Section icon={<ListPlus className="size-5" />} title="More details" description="Extra lists added by the admin in Masters.">
          {extras.map((x) => (
            <Field key={x.code} label={x.title} htmlFor={`x_${x.code}`} required={x.required} error={e[`x_${x.code}`]}>
              <Select id={`x_${x.code}`} name={`x_${x.code}`} defaultValue={v(`x_${x.code}`)} invalid={!!e[`x_${x.code}`]}>
                <option value="">—</option>
                {x.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </Field>
          ))}
        </Section>
      )}

      <Section icon={<HeartHandshake className="size-5" />} title="Parent / guardian" description="Receives alerts about leave, in/out and missed meals. A parent with two children in the hostel is linked automatically by mobile number.">
        {f("parent_name", "Name", { required: true })}
        <Field label="Relation" htmlFor="parent_relation" required>
          <Select id="parent_relation" name="parent_relation" defaultValue={v("parent_relation") || "father"}>
            <option value="father">Father</option>
            <option value="mother">Mother</option>
            <option value="guardian">Guardian</option>
          </Select>
        </Field>
        {f("parent_mobile", "Mobile number", { required: true, inputMode: "tel", placeholder: "10-digit number" })}
        {f("parent_whatsapp", "WhatsApp number", { inputMode: "tel", hint: "Leave empty if same as mobile" })}
        {f("parent_email", "Email", { type: "email", inputMode: "email", className: "sm:col-span-2" })}
      </Section>

      <div className="sticky bottom-4 z-10 flex items-center justify-end gap-2 rounded-2xl border border-line bg-white/90 p-3 shadow-pop backdrop-blur">
        <Link href={cancelHref} className={buttonClass("ghost")}>
          Cancel
        </Link>
        <SubmitButton pendingText="Saving…">{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}
