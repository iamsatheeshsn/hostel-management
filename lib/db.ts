import mysql, { type Pool, type PoolConnection, type ResultSetHeader } from "mysql2/promise";

type Params = (string | number | boolean | null | Date)[];

const globalForDb = globalThis as unknown as { __hmsPool?: Pool };

export const pool: Pool =
  globalForDb.__hmsPool ??
  mysql.createPool({
    host: process.env.DATABASE_HOST || "localhost",
    port: Number(process.env.DATABASE_PORT || 3306),
    user: process.env.DATABASE_USER || "root",
    password: process.env.DATABASE_PASSWORD || "",
    database: process.env.DATABASE_NAME || "hostel_management",
    connectionLimit: 10,
    dateStrings: true,
    decimalNumbers: true,
  });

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
