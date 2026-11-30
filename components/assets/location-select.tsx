import type { LocationOptions } from "@/lib/assets";
import { Select } from "@/components/ui/form";

/** Drop-down of every place an asset can be: places first, then rooms grouped by block. */
export function LocationSelect({
  name = "loc",
  id,
  options,
  defaultValue,
  includeStore = true,
  allLabel,
  invalid,
  required,
  className,
}: {
  name?: string;
  id?: string;
  options: LocationOptions;
  defaultValue?: string;
  includeStore?: boolean;
  /** Adds an "all locations" first option (for filters). */
  allLabel?: string;
  invalid?: boolean;
  required?: boolean;
  className?: string;
}) {
  return (
    <Select id={id ?? name} name={name} defaultValue={defaultValue ?? ""} invalid={invalid} required={required} className={className}>
      {allLabel ? <option value="">{allLabel}</option> : <option value="">Choose a location…</option>}
      {includeStore && <option value="store">In store (not assigned)</option>}
      <optgroup label="Places">
        {options.places.map((p) => (
          <option key={p.id} value={`place-${p.id}`}>
            {p.name}
          </option>
        ))}
      </optgroup>
      {options.blocks.map((b) => (
        <optgroup key={b.name} label={`Rooms · ${b.name}`}>
          {b.rooms.map((r) => (
            <option key={r.id} value={`room-${r.id}`}>
              Room {r.room_number} · {r.floor}
            </option>
          ))}
        </optgroup>
      ))}
    </Select>
  );
}
