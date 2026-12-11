import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { config } from "./config";

let db: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (db) return db;
  fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
  db = new DatabaseSync(config.dbPath);
  db.exec("PRAGMA journal_mode = WAL");
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS anchor_blocks (tar_id TEXT NOT NULL, block INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS anchor_blocks_tar ON anchor_blocks (tar_id);
    CREATE TABLE IF NOT EXISTS org_accounts (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL, country TEXT NOT NULL,
      password_hash TEXT NOT NULL, tar_id TEXT, keys_json TEXT NOT NULL DEFAULT '[]'
    );
    CREATE TABLE IF NOT EXISTS api_keys (
      id TEXT PRIMARY KEY, org_id TEXT NOT NULL, hash TEXT NOT NULL UNIQUE, label TEXT NOT NULL,
      last4 TEXT NOT NULL, created_at TEXT NOT NULL, revoked_at TEXT
    );
    -- keys of the demo seed's simulated clients (each one stands in for an organisation's own device)
    CREATE TABLE IF NOT EXISTS sim_keys (org_id TEXT PRIMARY KEY, private_key TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS pending_ops (
      id TEXT PRIMARY KEY, org_id TEXT NOT NULL, kind TEXT NOT NULL, state TEXT NOT NULL, created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS evidence (
      sha256 TEXT PRIMARY KEY, name TEXT NOT NULL, media_type TEXT NOT NULL, size INTEGER NOT NULL,
      org_id TEXT NOT NULL, created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS passports (
      passport_id TEXT PRIMARY KEY, tar_id TEXT NOT NULL UNIQUE, serial TEXT NOT NULL,
      model TEXT NOT NULL, vin TEXT, created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sealed (
      passport_id TEXT NOT NULL, section TEXT NOT NULL, audience TEXT NOT NULL,
      salt TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (passport_id, section)
    );
    CREATE TABLE IF NOT EXISTS listings (
      id INTEGER PRIMARY KEY AUTOINCREMENT, passport_id TEXT NOT NULL, dealer TEXT NOT NULL,
      title TEXT NOT NULL, price_eur INTEGER NOT NULL, claimed_soh REAL NOT NULL, created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS api_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL, target TEXT NOT NULL,
      method TEXT NOT NULL, path TEXT NOT NULL, status INTEGER, ms INTEGER, note TEXT
    );
  `);
  return db;
}

export function getSetting(key: string): string | undefined {
  const row = getDb().prepare("SELECT value FROM settings WHERE key = ?").get(key) as
    | { value: string }
    | undefined;
  return row?.value;
}

export function setSetting(key: string, value: string) {
  getDb()
    .prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .run(key, value);
}

export function logCall(entry: {
  target: "registry" | "chain";
  method: string;
  path: string;
  status?: number;
  ms?: number;
  note?: string;
}) {
  getDb()
    .prepare("INSERT INTO api_log (ts, target, method, path, status, ms, note) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(new Date().toISOString(), entry.target, entry.method, entry.path, entry.status ?? null, entry.ms ?? null, entry.note ?? null);
}

export type ApiLogRow = {
  id: number; ts: string; target: string; method: string; path: string;
  status: number | null; ms: number | null; note: string | null;
};

export function recentCalls(limit = 60): ApiLogRow[] {
  return getDb().prepare("SELECT * FROM api_log ORDER BY id DESC LIMIT ?").all(limit) as ApiLogRow[];
}

/** Block number seen right after each write: lets the proof explorer find anchoring transactions in a few
 * small eth_getLogs windows on public chains, whose RPC nodes cap the block range of one call. */
export function recordAnchorBlock(tarId: string, block: number) {
  getDb().prepare("INSERT INTO anchor_blocks (tar_id, block) VALUES (?, ?)").run(tarId.toLowerCase(), block);
}
export function anchorHints(tarId?: string): number[] {
  const rows = tarId
    ? getDb().prepare("SELECT block FROM anchor_blocks WHERE tar_id = ?").all(tarId.toLowerCase())
    : getDb().prepare("SELECT DISTINCT block FROM anchor_blocks").all();
  return (rows as { block: number }[]).map((r) => r.block);
}
