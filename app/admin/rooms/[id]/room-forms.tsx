"use client";

import { useActionState } from "react";
import { Field, FormAlert, Input, Select } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { today } from "@/lib/utils";
import type { UnallocatedStudent } from "@/lib/hostel";
import { updateRoomAction } from "../actions";
import { allocateAction } from "../../students/actions";

export function RoomSettingsForm({ room }: { room: { id: number; capacity: number; status: string; room_type: string; notes: string | null } }) {
  const [state, action] = useActionState(updateRoomAction, null);
  const e = state?.errors ?? {};
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={room.id} />
      <FormAlert state={state} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Beds (max 3)" htmlFor="capacity" error={e.capacity}>
          <Select id="capacity" name="capacity" defaultValue={room.capacity} invalid={!!e.capacity}>
            <option value={1}>1 bed</option>
            <option value={2}>2 beds</option>
            <option value={3}>3 beds</option>
          </Select>
        </Field>
        <Field label="Type" htmlFor="room_type" error={e.room_type}>
          <Select id="room_type" name="room_type" defaultValue={room.room_type}>
            <option value="non_ac">Non-AC</option>
            <option value="ac">AC</option>
          </Select>
        </Field>
        <Field label="Status" htmlFor="status" error={e.status}>
          <Select id="status" name="status" defaultValue={room.status} invalid={!!e.status}>
            <option value="active">Active</option>
            <option value="maintenance">Maintenance</option>
            <option value="blocked">Blocked</option>
          </Select>
        </Field>
      </div>
      <Field label="Notes" htmlFor="notes">
        <Input id="notes" name="notes" defaultValue={room.notes ?? ""} placeholder="e.g. Fan replaced on 10 Nov" />
      </Field>
      <div className="flex justify-end">
        <SubmitButton pendingText="Saving…">Save room</SubmitButton>
      </div>
    </form>
  );
}

export function BedAllocateForm({ bedId, students }: { bedId: number; students: UnallocatedStudent[] }) {
  const [state, action] = useActionState(allocateAction, null);
  if (!students.length) return <p className="text-xs text-muted">No residents are waiting for a room in this block.</p>;
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="bed_id" value={bedId} />
      <input type="hidden" name="date" value={today()} />
      {state?.message && <FormAlert state={state} />}
      <div className="flex flex-col gap-2">
        <Select name="student_id" defaultValue="" required className="h-10 text-[13px]" aria-label="Student">
          <option value="" disabled>
            Choose a student…
          </option>
          {students.map((s) => (
            <option key={s.id} value={s.id}>
              {s.full_name} ({s.reg_no})
            </option>
          ))}
        </Select>
        <SubmitButton size="sm" className="h-9 w-full" pendingText="Allocating…">
          Allocate
        </SubmitButton>
      </div>
    </form>
  );
}
