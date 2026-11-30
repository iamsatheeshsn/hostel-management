import mysql, { type Pool, type PoolConnection, type ResultSetHeader } from "mysql2/promise";
import { DB_TIME_ZONE, dbOptions } from "./db-config";
import { SNAPSHOT, snapshotPool } from "./snapshot-db";

type Params = (string | number | boolean | null | Date)[];

const globalForDb = globalThis as unknown as { __hmsPool?: Pool };

// DATA_SNAPSHOT=1: a bundled SQLite copy instead of a MySQL server (see lib/snapshot-db.ts)
export const pool: Pool =
  globalForDb.__hmsPool ??
  (SNAPSHOT ? (snapshotPool() as unknown as Pool) : null) ??
  mysql.createPool({
    ...dbOptions(),
    connectionLimit: process.env.VERCEL ? 3 : 10,
    dateStrings: true,
    decimalNumbers: true,
  });

// Every connection works in the hostel's time zone (servers such as Vercel run on UTC)
if (!globalForDb.__hmsPool && !SNAPSHOT) {
  (pool as unknown as { pool: { on: (e: string, cb: (c: { query: (sql: string) => void }) => void) => void } }).pool.on("connection", (c) => c.query(`SET time_zone = '${DB_TIME_ZONE.replace(/[^0-9:+-]/g, "")}'`));
}

if (process.env.NODE_ENV !== "production") globalForDb.__hmsPool = pool;

type Runner = Pool | PoolConnection;

export async function query<T>(sql: string, params: Params = [], db: Runner = pool): Promise<T[]> {
  const [rows] = await db.query(sql, params);
  return rows as T[];
}

export async function queryOne<T>(sql: string, params: Params = [], db: Runner = pool): Promise<T | null> {
  const rows = await query<T>(sql, params, db);
  return rows[0] ?? null;
}

export async function execute(sql: string, params: Params = [], db: Runner = pool): Promise<ResultSetHeader> {
  const [result] = await db.execute(sql, params);
  return result as ResultSetHeader;
}

export async function transaction<T>(fn: (conn: PoolConnection) => Promise<T>): Promise<T> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/** True when the error is a MySQL duplicate-key error, optionally for a specific index. */
export function isDuplicate(err: unknown, key?: string): boolean {
  const e = err as { code?: string; sqlMessage?: string };
  return e?.code === "ER_DUP_ENTRY" && (!key || (e.sqlMessage ?? "").includes(key));
}
