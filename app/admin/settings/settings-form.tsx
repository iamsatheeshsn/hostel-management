"use client";

import { useActionState } from "react";
import { BellRing, Building2, CalendarCheck, Clock, MessageSquareWarning, QrCode, UtensilsCrossed } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Field, FormAlert, Input, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { saveSettingsAction } from "./actions";

type Meal = { code: string; name: string; start_time: string; end_time: string };

function Section({ icon, title, description, children }: { icon: React.ReactNode; title: string; description: string; children: React.ReactNode }) {
  return (
    <Card className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[240px_1fr]">
      <div>
        <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-600">{icon}</span>
        <h2 className="mt-3 font-semibold text-body">{title}</h2>
        <p className="mt-1 text-[13px] leading-relaxed text-muted">{description}</p>
      </div>
      <div className="space-y-4">{children}</div>
    </Card>
  );
}

export function SettingsForm({ settings, meals }: { settings: Record<string, string>; meals: Meal[] }) {
  const [state, action] = useActionState(saveSettingsAction, null);
  const e = state?.errors ?? {};
  return (
    <form action={action} className="space-y-5">
      <FormAlert state={state} />
      <Section icon={<Building2 className="size-5" />} title="Hostel" description="Name and office contacts. The contacts appear at the bottom of emails to parents and on the parent app's Ask the office screen.">
        <Field label="College / hostel name" htmlFor="college_name" error={e.college_name}>
          <Input id="college_name" name="college_name" defaultValue={settings.college_name} invalid={!!e.college_name} />
        </Field>
        <Field label="Office address" htmlFor="college_address" hint="Optional">
          <Textarea id="college_address" name="college_address" rows={2} maxLength={300} defaultValue={settings.college_address ?? ""} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Office phone" htmlFor="college_phone" error={e.college_phone} hint="Optional">
            <Input id="college_phone" name="college_phone" inputMode="tel" defaultValue={settings.college_phone ?? ""} invalid={!!e.college_phone} />
          </Field>
          <Field label="Office email" htmlFor="college_email" error={e.college_email} hint="Optional">
            <Input id="college_email" name="college_email" type="email" defaultValue={settings.college_email ?? ""} invalid={!!e.college_email} />
          </Field>
        </div>
        <p className="text-xs text-muted">The logo is the college&apos;s C.A.T logo, built into the apps and their home-screen icons.</p>
      </Section>

      <Section icon={<UtensilsCrossed className="size-5" />} title="Meals" description="Names and serving times. The scanner picks the meal automatically during these times and warns when a meal is scanned outside them. Students missing a booked meal are counted after the time ends.">
        {meals.map((m) => (
          <div key={m.code} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-end gap-3">
            <Field label="Name" htmlFor={`${m.code}_name`} error={e[`${m.code}_name`]}>
              <Input id={`${m.code}_name`} name={`${m.code}_name`} defaultValue={m.name} maxLength={40} invalid={!!e[`${m.code}_name`]} />
            </Field>
            <Field label="From" htmlFor={`${m.code}_start`} error={e[`${m.code}_start`]}>
              <Input id={`${m.code}_start`} name={`${m.code}_start`} type="time" defaultValue={m.start_time} className="w-32" invalid={!!e[`${m.code}_start`]} />
            </Field>
            <Field label="To" htmlFor={`${m.code}_end`}>
              <Input id={`${m.code}_end`} name={`${m.code}_end`} type="time" defaultValue={m.end_time} className="w-32" />
            </Field>
          </div>
        ))}
      </Section>

      <Section icon={<QrCode className="size-5" />} title="Meal QR code" description="The student's meal QR changes on its own every few seconds, so a screenshot or a forwarded photo stops working.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="New code every (seconds)" htmlFor="qr_slot_seconds" error={e.qr_slot_seconds} hint="10 to 60. Shorter means a screenshot becomes useless sooner.">
            <Input id="qr_slot_seconds" name="qr_slot_seconds" type="number" min={10} max={60} defaultValue={settings.qr_slot_seconds || "10"} invalid={!!e.qr_slot_seconds} />
          </Field>
          <Field label="Clock tolerance (codes either side)" htmlFor="qr_skew_slots" error={e.qr_skew_slots} hint="1 to 3 earlier or later codes. Higher helps phones with a slightly wrong clock, but an old code works a little longer.">
            <Input id="qr_skew_slots" name="qr_skew_slots" type="number" min={1} max={3} defaultValue={settings.qr_skew_slots || "2"} invalid={!!e.qr_skew_slots} />
          </Field>
        </div>
      </Section>

      <Section icon={<Clock className="size-5" />} title="Night headcount" description="Wardens mark tomorrow's meals during the night round. After the cut-off only admins can change them.">
        <Field label="Cut-off time" htmlFor="headcount_cutoff" error={e.headcount_cutoff} hint="Tomorrow's numbers are final for the canteen after this time.">
          <Input id="headcount_cutoff" name="headcount_cutoff" type="time" defaultValue={settings.headcount_cutoff || "22:30"} className="w-40" invalid={!!e.headcount_cutoff} />
        </Field>
        <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-line p-4">
          <input type="checkbox" name="student_premark" defaultChecked={settings.student_premark !== "0"} className="mt-0.5 size-4 accent-brand-600" />
          <span>
            <span className="block text-sm font-semibold text-body">Let students pre-mark tomorrow&apos;s meals</span>
            <span className="block text-xs text-muted">Their choice shows to the warden, who confirms or changes it during the round.</span>
          </span>
        </label>
      </Section>

      <Section icon={<BellRing className="size-5" />} title="Alerts to parents" description="Email is always sent automatically when SMTP is set up. Every alert also appears in the parent app.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="WhatsApp" htmlFor="whatsapp_mode" error={e.whatsapp_mode} hint="Automatic sending needs a WhatsApp Business API account">
            <Select id="whatsapp_mode" name="whatsapp_mode" defaultValue={settings.whatsapp_mode || "click_to_chat"}>
              <option value="click_to_chat">Click-to-chat: staff send with one tap (free)</option>
              <option value="api">Automatic: WhatsApp Business API</option>
              <option value="off">Off</option>
            </Select>
          </Field>
          <Field label="API template name" htmlFor="whatsapp_template" hint="Approved template with one text variable ({{1}})">
            <Input id="whatsapp_template" name="whatsapp_template" defaultValue={settings.whatsapp_template || "hostel_alert"} />
          </Field>
          <Field label="Missed-meal alerts" htmlFor="notify_missed_meal" error={e.notify_missed_meal}>
            <Select id="notify_missed_meal" name="notify_missed_meal" defaultValue={settings.notify_missed_meal || "instant"}>
              <option value="instant">After each meal</option>
              <option value="digest">One summary after dinner (fewer messages)</option>
              <option value="off">Don&apos;t send</option>
            </Select>
          </Field>
          <Field label="Late-return grace (minutes)" htmlFor="leave_grace_minutes" error={e.leave_grace_minutes} hint="Alert if not back this long after the return time">
            <Input id="leave_grace_minutes" name="leave_grace_minutes" type="number" min={0} max={720} defaultValue={settings.leave_grace_minutes || "60"} />
          </Field>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {[
            ["notify_leave", "Leave requested / approved / rejected", settings.notify_leave !== "0"],
            ["notify_movement", "Left / returned to the hostel", settings.notify_movement !== "0"],
            ["notify_overdue", "Not back on time", settings.notify_overdue !== "0"],
            ["notify_absent_parent", "Absent from room at night (also to parents)", settings.notify_absent_parent === "1"],
          ].map(([k, label, on]) => (
            <label key={k as string} className="flex cursor-pointer items-center gap-3 rounded-xl border border-line px-3.5 py-3 text-sm">
              <input type="checkbox" name={k as string} defaultChecked={on as boolean} className="size-4 accent-brand-600" />
              {label as string}
            </label>
          ))}
        </div>
      </Section>

      <Section icon={<CalendarCheck className="size-5" />} title="Leave rules" description="Checked when a student asks for leave and when it is approved. Who may approve is set in Roles & permissions (Leave & movement, Edit: approve or reject).">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Longest leave (days)" htmlFor="leave_max_days" error={e.leave_max_days} hint="0 means no limit">
            <Input id="leave_max_days" name="leave_max_days" type="number" min={0} max={120} defaultValue={settings.leave_max_days || "0"} invalid={!!e.leave_max_days} />
          </Field>
          <Field label="Ask at least (hours before leaving)" htmlFor="leave_min_notice_hours" error={e.leave_min_notice_hours} hint="0 means students can ask right before leaving">
            <Input id="leave_min_notice_hours" name="leave_min_notice_hours" type="number" min={0} max={168} defaultValue={settings.leave_min_notice_hours || "0"} invalid={!!e.leave_min_notice_hours} />
          </Field>
        </div>
        <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-line p-4">
          <input type="checkbox" name="leave_parent_ack_required" defaultChecked={settings.leave_parent_ack_required === "1"} className="mt-0.5 size-4 accent-brand-600" />
          <span>
            <span className="block text-sm font-semibold text-body">Parent must confirm before approval</span>
            <span className="block text-xs text-muted">Leave can be approved only after a parent taps &ldquo;I&apos;m aware of this leave&rdquo; in the Parent App (students without a parent login are not held up).</span>
          </span>
        </label>
      </Section>

      <Section icon={<MessageSquareWarning className="size-5" />} title="Complaints" description="When staff mark a complaint resolved, the student is asked to confirm the fix.">
        <Field label="Close resolved complaints automatically after (days)" htmlFor="complaint_autoclose_days" error={e.complaint_autoclose_days} hint="1 to 30. If the student neither confirms nor reopens it in this time, the complaint is closed.">
          <Input id="complaint_autoclose_days" name="complaint_autoclose_days" type="number" min={1} max={30} defaultValue={settings.complaint_autoclose_days || "3"} className="w-40" invalid={!!e.complaint_autoclose_days} />
        </Field>
      </Section>

      <div className="sticky bottom-4 z-10 flex justify-end rounded-2xl border border-line bg-white/90 p-3 shadow-pop backdrop-blur">
        <SubmitButton pendingText="Saving…">Save settings</SubmitButton>
      </div>
    </form>
  );
}
