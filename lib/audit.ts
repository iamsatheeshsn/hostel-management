import type { PoolConnection } from "mysql2/promise";
import { execute, pool } from "./db";

export async function audit(
  userId: number | null,
  action: string,
  entity: string,
  entityId: string | number | null,
  details?: Record<string, unknown>,
  db: PoolConnection | typeof pool = pool
) {
  await execute(
    "INSERT INTO audit_logs (user_id, action, entity, entity_id, details) VALUES (?, ?, ?, ?, ?)",
    [userId, action, entity, entityId === null ? null : String(entityId), details ? JSON.stringify(details) : null],
    db
  );
}
