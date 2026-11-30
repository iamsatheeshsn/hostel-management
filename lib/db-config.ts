import type { PoolOptions } from "mysql2/promise";

/**
 * Database connection settings, from (first match wins):
 *  - DATABASE_URL  e.g. mysql://user:pass@host:4000/hostel_management
 *  - DATABASE_HOST / DATABASE_PORT / DATABASE_USER / DATABASE_PASSWORD / DATABASE_NAME
 *  - TIDB_HOST / TIDB_PORT / TIDB_USER / TIDB_PASSWORD / TIDB_DATABASE (TiDB Cloud's Vercel integration)
 * TLS is used for TiDB Cloud and whenever DATABASE_SSL=1. Keep in sync with db/config.mjs.
 */
export function dbOptions(): PoolOptions {
  const env = process.env;
  let host: string, port: number, user: string, password: string, database: string;
  if (env.DATABASE_URL) {
    const u = new URL(env.DATABASE_URL);
    host = u.hostname;
    port = Number(u.port || 3306);
    user = decodeURIComponent(u.username);
    password = decodeURIComponent(u.password);
    database = u.pathname.replace(/^\//, "") || env.DATABASE_NAME || "hostel_management";
  } else {
    host = env.DATABASE_HOST || env.TIDB_HOST || "localhost";
    port = Number(env.DATABASE_PORT || env.TIDB_PORT || 3306);
    user = env.DATABASE_USER || env.TIDB_USER || "root";
    password = env.DATABASE_PASSWORD ?? env.TIDB_PASSWORD ?? "";
    database = env.DATABASE_NAME || env.TIDB_DATABASE || "hostel_management";
  }
  const ssl = env.DATABASE_SSL === "1" || /tidbcloud\.com$/i.test(host);
  return { host, port, user, password, database, ...(ssl ? { ssl: { minVersion: "TLSv1.2", rejectUnauthorized: true } } : {}) };
}

/** Time zone for the database session, so NOW() and dates match the hostel's local time. */
export const DB_TIME_ZONE = process.env.DB_TIME_ZONE || "+05:30";
