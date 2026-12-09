import { Pool } from "pg";

const connectionString =
  process.env.DATABASE_URL ?? "postgresql://clipforge:clipforge@localhost:5432/clipforge";

const needsSsl = /sslmode=require/.test(connectionString) || process.env.DATABASE_SSL === "true";

const globalForPg = globalThis as unknown as {
  clipforgePool?: Pool;
  clipforgeBoundPools?: WeakSet<Pool>;
};

export const pool =
  globalForPg.clipforgePool ??
  new Pool({
    connectionString,
    max: 8,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 8_000,
    ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
  });

// Idle clients can be dropped by Postgres, a proxy or a restart. Without a
// listener that surfaces as an uncaughtException and takes the whole server
// down; the pool itself reconnects on the next query.
if (!globalForPg.clipforgeBoundPools) globalForPg.clipforgeBoundPools = new WeakSet();
if (!globalForPg.clipforgeBoundPools.has(pool)) {
  pool.on("error", (error) => {
    console.error("[db] idle Postgres client error:", error.message);
  });
  globalForPg.clipforgeBoundPools.add(pool);
}

if (process.env.NODE_ENV !== "production") {
  globalForPg.clipforgePool = pool;
}

export async function query<T extends Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const result = await pool.query<T>(text, params);
  return result.rows;
}

export async function queryOne<T extends Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows[0] ?? null;
}
