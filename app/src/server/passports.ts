/** Passport index, sealed sections and evidence files (the app's own off-chain data). */
import fs from "node:fs";
import { merkleRoot } from "@/core/merkle";
import path from "node:path";
import { getDb } from "./db";
import { config } from "./config";
import { newSalt, sealedDigest, sha256Bytes } from "@/core/canonical";
import type { Evidence, Role, SealedRef } from "@/core/types";

export type PassportRow = {
  passport_id: string; tar_id: string; serial: string; model: string; vin: string | null; created_at: string;
};

export function listPassports(): PassportRow[] {
  return getDb().prepare("SELECT * FROM passports ORDER BY created_at DESC").all() as PassportRow[];
}

export function getPassportRow(idOrTar: string): PassportRow | undefined {
  return getDb()
    .prepare("SELECT * FROM passports WHERE passport_id = ? OR tar_id = ? OR serial = ? OR vin = ?")
    .get(idOrTar, idOrTar, idOrTar, idOrTar) as PassportRow | undefined;
}

export function indexPassport(row: Omit<PassportRow, "created_at">) {
  getDb()
    .prepare("INSERT OR REPLACE INTO passports (passport_id, tar_id, serial, model, vin, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .run(row.passport_id, row.tar_id, row.serial, row.model, row.vin, new Date().toISOString());
}

export function setVin(tarId: string, vin: string) {
  getDb().prepare("UPDATE passports SET vin = ? WHERE tar_id = ?").run(vin, tarId);
}

export function newPassportId() {
  const r = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `VP-${r}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

// ---------------------------------------------------------------- sealed sections

export function sealSection(passportId: string, section: SealedRef["section"], audience: SealedRef["audience"], data: unknown): SealedRef {
  const salt = newSalt();
  getDb()
    .prepare("INSERT OR REPLACE INTO sealed (passport_id, section, audience, salt, data) VALUES (?, ?, ?, ?, ?)")
    .run(passportId, section, audience, salt, JSON.stringify(data));
  const { root, fields } = merkleRoot(section, salt, data);
  return { section, audience, digest: sealedDigest(section, salt, data), merkleRoot: root, fields };
}

export function sealedSectionsFor(passportId: string) {
  return getDb().prepare("SELECT section, audience, salt, data FROM sealed WHERE passport_id = ?").all(passportId) as {
    section: string; audience: string; salt: string; data: string;
  }[];
}

/** Annex XIII access levels: which roles may open which sealed audience. */
export function mayOpen(role: Role | undefined, audience: string) {
  if (!role) return false;
  if (audience === "legitimate-interest") return ["recycler", "repurposer", "workshop", "authority", "customs"].includes(role);
  if (audience === "authorities") return ["authority", "customs"].includes(role);
  return false;
}

// ---------------------------------------------------------------- evidence files

/** Stores a file content-addressed by its SHA-256 and returns the Evidence reference to anchor. */
export function storeEvidence(orgId: string, name: string, mediaType: string, bytes: Uint8Array): Evidence {
  const hash = sha256Bytes(bytes);
  fs.mkdirSync(config.evidenceDir, { recursive: true });
  fs.writeFileSync(path.join(config.evidenceDir, hash.slice(2)), bytes);
  getDb()
    .prepare("INSERT OR IGNORE INTO evidence (sha256, name, media_type, size, org_id, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .run(hash, name, mediaType, bytes.length, orgId, new Date().toISOString());
  return { name: name.slice(0, 200), mediaType: mediaType.slice(0, 100), size: bytes.length, sha256: hash, url: `/api/v1/evidence/${hash}` };
}

export function readEvidence(hash: string): { bytes: Buffer; name: string; mediaType: string } | null {
  if (!/^0x[0-9a-f]{64}$/.test(hash)) return null;
  const row = getDb().prepare("SELECT name, media_type FROM evidence WHERE sha256 = ?").get(hash) as { name: string; media_type: string } | undefined;
  const file = path.join(config.evidenceDir, hash.slice(2));
  if (!row || !fs.existsSync(file)) return null;
  return { bytes: fs.readFileSync(file), name: row.name, mediaType: row.media_type };
}

/** Contract addresses of every TAR this node created: passports, organisations and profiles (for the ledger). */
export function knownContracts(): string[] {
  const db = getDb();
  const ids = [
    ...(db.prepare("SELECT tar_id FROM passports").all() as { tar_id: string }[]).map((r) => r.tar_id),
    ...(db.prepare("SELECT tar_id FROM org_accounts WHERE tar_id IS NOT NULL").all() as { tar_id: string }[]).map((r) => r.tar_id),
    ...(db.prepare("SELECT value FROM settings WHERE key LIKE 'profile.%'").all() as { value: string }[]).map((r) => r.value),
  ];
  return [...new Set(ids.filter((i) => i && i.startsWith("urn:tar:")).map((i) => i.split(":").pop()!.toLowerCase()))];
}
