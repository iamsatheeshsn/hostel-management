import type { PoolConnection } from "mysql2/promise";
import { execute, query, queryOne, transaction } from "./db";
import { audit } from "./audit";
import type { Tone } from "@/components/ui/badge";

export class AssetError extends Error {}

export const ASSET_STATUS: Record<string, { label: string; tone: Tone }> = {
  in_use: { label: "In use", tone: "green" },
  in_store: { label: "In store", tone: "sky" },
  repair: { label: "Under repair", tone: "amber" },
  damaged: { label: "Damaged", tone: "rose" },
  disposed: { label: "Disposed", tone: "slate" },
};
export const ASSET_STATUSES = Object.keys(ASSET_STATUS);

/** Asset numbers look like CHR-00012: the type's prefix and a running number. */
export const assetNo = (prefix: string, n: number) => `${prefix}-${String(n).padStart(5, "0")}`;

// ---------- Locations ----------
// A location is a room, a place (kitchen, store…), or nothing ("in store / not assigned").
export type Loc = { roomId: number | null; placeId: number | null };

/** Encodes a location for forms and URLs: "room-12", "place-3" or "store". */
export const locKey = (roomId: number | null | undefined, placeId: number | null | undefined) => (roomId ? `room-${roomId}` : placeId ? `place-${placeId}` : "store");

export function parseLoc(v: string | null | undefined): Loc | null {
  if (!v) return null;
  if (v === "store") return { roomId: null, placeId: null };
  const m = /^(room|place)-(\d+)$/.exec(v);
  if (!m) return null;
  return m[1] === "room" ? { roomId: Number(m[2]), placeId: null } : { roomId: null, placeId: Number(m[2]) };
}

/** SQL fragment for a readable location name, given joins r (rooms), b (blocks) and pl (places). */
export const LOCATION_SQL = "COALESCE(pl.name, IF(r.id IS NULL, NULL, CONCAT('Room ', r.room_number)))";

export type LocationOptions = {
  places: { id: number; name: string }[];
  blocks: { name: string; rooms: { id: number; room_number: string; floor: string }[] }[];
};

/** Everything an asset can be assigned to, for location pickers. */
export async function locationOptions(): Promise<LocationOptions> {
  const [places, rooms] = await Promise.all([
    query<{ id: number; name: string }>("SELECT id, name FROM places WHERE is_active = 1 ORDER BY sort_order, name"),
    query<{ id: number; room_number: string; floor: string; block: string }>(
      `SELECT r.id, r.room_number, f.name AS floor, b.name AS block FROM rooms r JOIN blocks b ON b.id = r.block_id JOIN floors f ON f.id = r.floor_id
        WHERE b.is_active = 1 ORDER BY b.code, f.level, r.room_number`
    ),
  ]);
  const blocks = new Map<string, LocationOptions["blocks"][number]>();
  for (const r of rooms) {
    if (!blocks.has(r.block)) blocks.set(r.block, { name: r.block, rooms: [] });
    blocks.get(r.block)!.rooms.push({ id: r.id, room_number: r.room_number, floor: r.floor });
  }
  return { places, blocks: [...blocks.values()] };
}

async function checkLoc(loc: Loc, conn?: PoolConnection) {
  if (loc.roomId && !(await queryOne("SELECT id FROM rooms WHERE id = ?", [loc.roomId], conn))) throw new AssetError("That room no longer exists.");
  if (loc.placeId && !(await queryOne("SELECT id FROM places WHERE id = ? AND is_active = 1", [loc.placeId], conn))) throw new AssetError("That place is not available.");
}

// ---------- Changes ----------
export type AssetDetails = { purchase_date: string | null; cost: number | null; supplier: string | null; warranty_until: string | null; notes: string | null };

/**
 * Adds `qty` assets of one type at one location. Each gets the next unique number for its type;
 * the type row is locked so two people adding at once can never get the same numbers.
 */
export async function addAssets(typeId: number, qty: number, loc: Loc, d: AssetDetails, byUser: number) {
  if (!Number.isInteger(qty) || qty < 1 || qty > 1000) throw new AssetError("Enter a quantity from 1 to 1000.");
  return transaction(async (conn) => {
    const type = await queryOne<{ prefix: string; next_no: number; name: string; is_active: number }>(
      "SELECT prefix, next_no, name, is_active FROM asset_types WHERE id = ? FOR UPDATE",
      [typeId],
      conn
    );
    if (!type || !type.is_active) throw new AssetError("Choose an asset type.");
    await checkLoc(loc, conn);
    const status = loc.roomId || loc.placeId ? "in_use" : "in_store";
    const numbers = Array.from({ length: qty }, (_, i) => assetNo(type.prefix, type.next_no + i));
    const rows = numbers.map((no) => [no, typeId, loc.roomId, loc.placeId, status, d.purchase_date, d.cost, d.supplier, d.warranty_until, d.notes, byUser]);
    const [res] = await conn.query(
      "INSERT INTO assets (asset_no, asset_type_id, room_id, place_id, status, purchase_date, cost, supplier, warranty_until, notes, created_by) VALUES ?",
      [rows]
    );
    const firstId = (res as { insertId: number }).insertId;
    await conn.query(
      "INSERT INTO asset_moves (asset_id, action, to_room_id, to_place_id, to_status, moved_by) VALUES ?",
      [numbers.map((_, i) => [firstId + i, "added", loc.roomId, loc.placeId, status, byUser])]
    );
    await execute("UPDATE asset_types SET next_no = next_no + ? WHERE id = ?", [qty, typeId], conn);
    await audit(byUser, "create", "asset", firstId, { type: type.name, count: qty, from: numbers[0], to: numbers[numbers.length - 1] }, conn);
    return { first: numbers[0], last: numbers[numbers.length - 1], count: qty, firstId };
  });
}

/** Moves assets to another room / place (or back to the store), keeping a history line for each. */
export async function moveAssets(ids: number[], loc: Loc, note: string | null, byUser: number) {
  if (!ids.length) throw new AssetError("Select at least one asset.");
  return transaction(async (conn) => {
    await checkLoc(loc, conn);
    const items = await query<{ id: number; room_id: number | null; place_id: number | null; status: string }>(
      `SELECT id, room_id, place_id, status FROM assets WHERE id IN (${ids.map(() => "?").join(",")}) FOR UPDATE`,
      ids,
      conn
    );
    let moved = 0;
    for (const a of items) {
      if (a.room_id === loc.roomId && a.place_id === loc.placeId) continue;
      if (a.status === "disposed") continue;
      // Going to the store marks it "in store"; leaving the store puts it back in use
      const status = !loc.roomId && !loc.placeId ? (a.status === "in_use" ? "in_store" : a.status) : a.status === "in_store" ? "in_use" : a.status;
      await execute("UPDATE assets SET room_id = ?, place_id = ?, status = ? WHERE id = ?", [loc.roomId, loc.placeId, status, a.id], conn);
      await execute(
        `INSERT INTO asset_moves (asset_id, action, from_room_id, from_place_id, to_room_id, to_place_id, from_status, to_status, note, moved_by)
         VALUES (?, 'moved', ?, ?, ?, ?, ?, ?, ?, ?)`,
        [a.id, a.room_id, a.place_id, loc.roomId, loc.placeId, a.status, status, note, byUser],
        conn
      );
      moved++;
    }
    await audit(byUser, "move", "asset", ids.length === 1 ? ids[0] : null, { count: moved, to: locKey(loc.roomId, loc.placeId) }, conn);
    return moved;
  });
}

/** Changes an asset's condition (in use, under repair, damaged, disposed…). */
export async function setAssetStatus(id: number, status: string, note: string | null, byUser: number) {
  if (!ASSET_STATUSES.includes(status)) throw new AssetError("Choose a status.");
  await transaction(async (conn) => {
    const a = await queryOne<{ status: string; room_id: number | null; place_id: number | null }>("SELECT status, room_id, place_id FROM assets WHERE id = ? FOR UPDATE", [id], conn);
    if (!a) throw new AssetError("Asset not found.");
    if (a.status === status) return;
    await execute("UPDATE assets SET status = ? WHERE id = ?", [status, id], conn);
    await execute(
      `INSERT INTO asset_moves (asset_id, action, from_room_id, from_place_id, to_room_id, to_place_id, from_status, to_status, note, moved_by)
       VALUES (?, 'status', ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, a.room_id, a.place_id, a.room_id, a.place_id, a.status, status, note, byUser],
      conn
    );
    await audit(byUser, "status", "asset", id, { from: a.status, to: status }, conn);
  });
}

/** Assets kept in one room, for the room pages and the complaint form. */
export async function roomAssets(roomId: number) {
  return query<{ id: number; asset_no: string; type: string; category: string; status: string }>(
    `SELECT a.id, a.asset_no, t.name AS type, t.category, a.status FROM assets a JOIN asset_types t ON t.id = a.asset_type_id
      WHERE a.room_id = ? AND a.status <> 'disposed' ORDER BY t.name, a.asset_no`,
    [roomId]
  );
}
