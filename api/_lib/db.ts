/**
 * One SQL code path for every environment:
 *  - DATABASE_URL set  → Neon serverless Postgres over HTTP (production)
 *  - not set           → PGlite, a real Postgres compiled to WASM, in memory (local dev / quick demo)
 */
type Row = Record<string, unknown>
type Query = (text: string, params?: unknown[]) => Promise<Row[]>

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS devices (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     roll TEXT NOT NULL,
     building TEXT NOT NULL,
     demo BOOLEAN NOT NULL DEFAULT FALSE,
     created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
     last_seen TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE IF NOT EXISTS alerts (
     id SERIAL PRIMARY KEY,
     title TEXT NOT NULL,
     message TEXT NOT NULL,
     severity TEXT NOT NULL CHECK (severity IN ('info','warning','critical')),
     zone TEXT NOT NULL DEFAULT 'All campus',
     status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','resolved')),
     created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
     resolved_at TIMESTAMPTZ
   )`,
  `CREATE TABLE IF NOT EXISTS checkins (
     id SERIAL PRIMARY KEY,
     alert_id INTEGER REFERENCES alerts(id) ON DELETE CASCADE,
     device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
     status TEXT NOT NULL CHECK (status IN ('safe','help','sos')),
     note TEXT,
     lat DOUBLE PRECISION,
     lng DOUBLE PRECISION,
     accuracy DOUBLE PRECISION,
     photo TEXT,
     handled BOOLEAN NOT NULL DEFAULT FALSE,
     created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
     updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS checkins_one_per_alert
     ON checkins (alert_id, device_id) WHERE alert_id IS NOT NULL`,
  `CREATE TABLE IF NOT EXISTS push_subs (
     endpoint TEXT PRIMARY KEY,
     device_id TEXT NOT NULL,
     sub JSONB NOT NULL,
     created_at TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  // v2: Thapar sign-in, auto-location of non-responders, reminder cadence
  `ALTER TABLE devices
     ADD COLUMN IF NOT EXISTS email TEXT,
     ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'student',
     ADD COLUMN IF NOT EXISTS loc_lat DOUBLE PRECISION,
     ADD COLUMN IF NOT EXISTS loc_lng DOUBLE PRECISION,
     ADD COLUMN IF NOT EXISTS loc_acc DOUBLE PRECISION,
     ADD COLUMN IF NOT EXISTS loc_at TIMESTAMPTZ`,
  `ALTER TABLE alerts ADD COLUMN IF NOT EXISTS nudged_at TIMESTAMPTZ`,
  // Help/SOS that security marked handled: when the student confirmed they're safe, and the last reminder
  `ALTER TABLE checkins ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMPTZ`,
  `ALTER TABLE checkins ADD COLUMN IF NOT EXISTS nudged_at TIMESTAMPTZ`,
  `CREATE TABLE IF NOT EXISTS otps (
     email TEXT PRIMARY KEY,
     code_hash TEXT NOT NULL,
     attempts INTEGER NOT NULL DEFAULT 0,
     sent_count INTEGER NOT NULL DEFAULT 1,
     window_start TIMESTAMPTZ NOT NULL DEFAULT now(),
     expires_at TIMESTAMPTZ NOT NULL,
     created_at TIMESTAMPTZ NOT NULL DEFAULT now()
   )`
]

let query: Query
let ready: Promise<void> | undefined

async function init() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL
  if (url) {
    const { neon } = await import('@neondatabase/serverless')
    const sql = neon(url)
    query = (text, params = []) => sql.query(text, params) as Promise<Row[]>
  } else {
    const { PGlite } = await import('@electric-sql/pglite')
    // Cache on globalThis so dev hot-reloads keep the same in-memory database
    const g = globalThis as { __pglite?: InstanceType<typeof PGlite> }
    g.__pglite ??= new PGlite()
    const db = g.__pglite
    query = async (text, params = []) => (await db.query<Row>(text, params)).rows
  }
  for (const stmt of SCHEMA) await query(stmt)
}

export async function sql<T = Row>(text: string, params: unknown[] = []): Promise<T[]> {
  ready ??= init().catch((e) => {
    ready = undefined
    throw e
  })
  await ready
  return query(text, params) as Promise<T[]>
}

export const storageMode = () => (process.env.DATABASE_URL || process.env.POSTGRES_URL ? 'postgres' : 'in-memory')
