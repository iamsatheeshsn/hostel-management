"use client";

import { useActionState, useState } from "react";
import { Plus } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input, Select } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { addRoomsAction, createBlockAction, updateBlockAction } from "./actions";

type Warden = { id: number; name: string };

function WardenSelect({ wardens, value }: { wardens: Warden[]; value?: number | null }) {
  return (
    <Select id="warden_user_id" name="warden_user_id" defaultValue={value ?? ""}>
      <option value="">Not assigned</option>
      {wardens.map((w) => (
        <option key={w.id} value={w.id}>
          {w.name}
        </option>
      ))}
    </Select>
  );
}

function GenderSelect({ value, invalid }: { value?: string; invalid?: boolean }) {
  return (
    <Select id="gender" name="gender" defaultValue={value ?? "boys"} invalid={invalid}>
      <option value="boys">Boys</option>
      <option value="girls">Girls</option>
      <option value="mixed">Mixed</option>
    </Select>
  );
}

export function NewBlockButton({ wardens }: { wardens: Warden[] }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(createBlockAction, null);
  const e = state?.errors ?? {};
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus className="size-4" /> New block
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="New hostel block" description="Floors are created for you. Add rooms on the next screen.">
        <form action={action} className="space-y-4">
          <FormAlert state={state} />
          <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
            <Field label="Block name" htmlFor="name" required error={e.name}>
              <Input id="name" name="name" placeholder="e.g. Aryabhata Block" invalid={!!e.name} />
            </Field>
            <Field label="Code" htmlFor="code" required error={e.code}>
              <Input id="code" name="code" placeholder="A" maxLength={10} className="uppercase" invalid={!!e.code} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Residents" htmlFor="gender" required error={e.gender}>
              <GenderSelect invalid={!!e.gender} />
            </Field>
            <Field label="Number of floors" htmlFor="floors" required error={e.floors} hint="Including ground floor">
              <Input id="floors" name="floors" type="number" min={1} max={20} defaultValue={3} invalid={!!e.floors} />
            </Field>
          </div>
          <Field label="Warden in charge" htmlFor="warden_user_id">
            <WardenSelect wardens={wardens} />
          </Field>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <SubmitButton pendingText="Creating…">Create block</SubmitButton>
          </div>
        </form>
      </Dialog>
    </>
  );
}

export function BlockSettingsForm({
  block,
  wardens,
}: {
  block: { id: number; name: string; gender: string; description: string | null; warden_user_id: number | null };
  wardens: Warden[];
}) {
  const [state, action] = useActionState(updateBlockAction, null);
  const e = state?.errors ?? {};
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={block.id} />
      <FormAlert state={state} />
      <Field label="Block name" htmlFor="name" required error={e.name}>
        <Input id="name" name="name" defaultValue={block.name} invalid={!!e.name} />
      </Field>
      <Field label="Residents" htmlFor="gender" error={e.gender}>
        <GenderSelect value={block.gender} invalid={!!e.gender} />
      </Field>
      <Field label="Warden in charge" htmlFor="warden_user_id">
        <WardenSelect wardens={wardens} value={block.warden_user_id} />
      </Field>
      <Field label="Description" htmlFor="description">
        <Input id="description" name="description" defaultValue={block.description ?? ""} />
      </Field>
      <div className="flex justify-end">
        <SubmitButton pendingText="Saving…">Save block</SubmitButton>
      </div>
    </form>
  );
}

export function AddRoomsForm({ blockId, blockCode, floors }: { blockId: number; blockCode: string; floors: { id: number; name: string; level: number }[] }) {
  const [state, action] = useActionState(addRoomsAction, null);
  const [floorId, setFloorId] = useState(floors[0]?.id ?? 0);
  const level = floors.find((f) => f.id === floorId)?.level ?? 0;
  const [prefix, setPrefix] = useState(`${blockCode}${level}`);
  const [start, setStart] = useState(1);
  const [count, setCount] = useState(8);
  const e = state?.errors ?? {};
  const preview = count > 0 ? `${prefix}${String(start).padStart(2, "0")}${count > 1 ? ` … ${prefix}${String(start + count - 1).padStart(2, "0")}` : ""}` : "";

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="block_id" value={blockId} />
      <FormAlert state={state} />
      <Field label="Floor" htmlFor="floor_id" error={e.floor_id}>
        <Select
          id="floor_id"
          name="floor_id"
          value={floorId}
          onChange={(ev) => {
            const id = Number(ev.target.value);
            setFloorId(id);
            setPrefix(`${blockCode}${floors.find((f) => f.id === id)?.level ?? 0}`);
          }}
        >
          {floors.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Prefix" htmlFor="prefix" error={e.prefix}>
          <Input id="prefix" name="prefix" value={prefix} onChange={(ev) => setPrefix(ev.target.value.toUpperCase())} className="uppercase" />
        </Field>
        <Field label="Start no." htmlFor="start" error={e.start}>
          <Input id="start" name="start" type="number" min={0} value={start} onChange={(ev) => setStart(Number(ev.target.value))} />
        </Field>
        <Field label="How many" htmlFor="count" error={e.count}>
          <Input id="count" name="count" type="number" min={1} max={50} value={count} onChange={(ev) => setCount(Number(ev.target.value))} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Beds per room" htmlFor="capacity" error={e.capacity}>
          <Select id="capacity" name="capacity" defaultValue={3}>
            <option value={3}>3 beds</option>
            <option value={2}>2 beds</option>
            <option value={1}>1 bed</option>
          </Select>
        </Field>
        <Field label="Type" htmlFor="room_type" error={e.room_type}>
          <Select id="room_type" name="room_type" defaultValue="non_ac">
            <option value="non_ac">Non-AC</option>
            <option value="ac">AC</option>
          </Select>
        </Field>
      </div>
      {preview && (
        <p className="rounded-xl bg-canvas px-3.5 py-2.5 text-xs text-muted">
          Creates <b className="text-body">{preview}</b>. Existing room numbers are skipped.
        </p>
      )}
      <SubmitButton className="w-full" pendingText="Adding…">
        <Plus className="size-4" /> Add rooms
      </SubmitButton>
    </form>
  );
}
