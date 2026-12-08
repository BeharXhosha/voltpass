/**
 * Organisations (manufacturer, workshops, customs, repurposer, recycler).
 *
 * The Registry signs every transaction with one wallet, so the chain alone cannot say WHO wrote an
 * event. Each organisation therefore publishes its own signing keys in an Organization TAR. A key is
 * created on the organisation's device (in the browser) and never leaves it; adding or revoking a
 * key is a new, anchored version of the Organization TAR.
 */
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { verifyMessage, Wallet } from "ethers";
import { getDb } from "./db";
import { registry } from "./clients";
import { ensureProfiles } from "./profiles";
import { config } from "./config";
import type { Actor, OrgKey, OrganizationRecord, Role } from "@/core/types";

export const DEMO_ORGS: { id: string; name: string; role: Role; country: string }[] = [
  { id: "cellforge", name: "CellForge Batteries GmbH", role: "manufacturer", country: "DE" },
  { id: "echeck-muc", name: "E-Check Diagnostics München", role: "workshop", country: "DE" },
  { id: "dogana", name: "Kosovo Customs – Prishtina terminal", role: "customs", country: "XK" },
  { id: "autotest-pr", name: "AutoTest EV Prishtina", role: "workshop", country: "XK" },
  { id: "diell", name: "Diell Storage Ferizaj", role: "repurposer", country: "XK" },
  { id: "rikthim", name: "Rikthim Recycling Mitrovicë", role: "recycler", country: "XK" },
];

export type OrgAccount = {
  id: string; name: string; role: Role; country: string;
  password_hash: string; tar_id: string | null; keys_json: string;
};

export function listOrgs(): OrgAccount[] {
  return getDb().prepare("SELECT * FROM org_accounts ORDER BY rowid").all() as OrgAccount[];
}

export function findOrg(id: string): OrgAccount | undefined {
  return getDb().prepare("SELECT * FROM org_accounts WHERE id = ?").get(id) as OrgAccount | undefined;
}

export function getOrg(id: string): OrgAccount {
  const o = findOrg(id);
  if (!o) throw new Error(`Unknown organisation ${id}`);
  return o;
}

export function keysOf(org: OrgAccount): OrgKey[] {
  return JSON.parse(org.keys_json) as OrgKey[];
}

export function actorOf(org: OrgAccount): Actor {
  if (!org.tar_id) throw new Error(`Organisation ${org.id} has no TAR yet`);
  return { orgTar: org.tar_id, name: org.name, role: org.role, country: org.country };
}

// ---------------------------------------------------------------- passwords

export function hashPassword(pw: string): string {
  const salt = randomBytes(16);
  return `scrypt:${salt.toString("hex")}:${scryptSync(pw, salt, 32).toString("hex")}`;
}

export function checkPassword(org: OrgAccount, pw: string): boolean {
  const [, saltHex, hashHex] = org.password_hash.split(":");
  const got = scryptSync(pw, Buffer.from(saltHex, "hex"), 32);
  return timingSafeEqual(got, Buffer.from(hashHex, "hex"));
}

// ---------------------------------------------------------------- Organization TARs

function record(org: OrgAccount, profile: string, keys: OrgKey[]): OrganizationRecord {
  const primary = keys.find((k) => !k.revokedAt) ?? keys[0];
  return {
    "@context": profile,
    "@type": "Organization",
    orgId: org.id,
    "schema:name": org.name,
    "schema:addressCountry": org.country,
    role: org.role,
    "tar:organization_key": {
      "tar:public_key": primary ? `eip155:1:${primary.address}` : "",
      "tar:issued": primary?.addedAt ?? new Date().toISOString(),
    },
    keys,
  };
}

/** Creates the demo organisation accounts (once) and registers an Organization TAR for each. */
export async function ensureOrgs(): Promise<OrgAccount[]> {
  const { battery } = await ensureProfiles();
  const db = getDb();
  for (const o of DEMO_ORGS) {
    if (!findOrg(o.id)) {
      db.prepare("INSERT INTO org_accounts (id, name, role, country, password_hash) VALUES (?, ?, ?, ?, ?)")
        .run(o.id, o.name, o.role, o.country, hashPassword(config.demoPassword));
    }
    const org = getOrg(o.id);
    const exists = org.tar_id ? await registry.get(org.tar_id, `check org ${o.id}`) : null;
    if (!exists) {
      const tar = await registry.create(record(org, battery, keysOf(org)), `register organisation ${o.id}`);
      db.prepare("UPDATE org_accounts SET tar_id = ? WHERE id = ?").run(tar.id, o.id);
    }
  }
  return listOrgs();
}

async function publishKeys(org: OrgAccount, keys: OrgKey[], note: string) {
  const { battery } = await ensureProfiles();
  if (!org.tar_id) throw new Error("Organisation has no TAR");
  await registry.update(org.tar_id, record(org, battery, keys), note);
  getDb().prepare("UPDATE org_accounts SET keys_json = ? WHERE id = ?").run(JSON.stringify(keys), org.id);
}

export function deviceRegistrationMessage(orgId: string, address: string, timestamp: string) {
  return `VoltPass signing key registration\norganisation: ${orgId}\nkey: ${address.toLowerCase()}\ntime: ${timestamp}`;
}

/**
 * Registers a key generated on the organisation's device. The device proves it holds the key by
 * signing the registration message; the key is then published as a new Organization TAR version.
 */
export async function registerDeviceKey(orgId: string, input: { address: string; label: string; timestamp: string; proof: string }) {
  const org = getOrg(orgId);
  const age = Date.now() - new Date(input.timestamp).getTime();
  if (!(age >= -60_000 && age < 10 * 60_000)) throw new Error("Registration expired, try again");
  const signer = verifyMessage(deviceRegistrationMessage(orgId, input.address, input.timestamp), input.proof);
  if (signer.toLowerCase() !== input.address.toLowerCase()) throw new Error("Proof of key possession is invalid");
  const keys = keysOf(org);
  if (keys.some((k) => k.address.toLowerCase() === input.address.toLowerCase())) return keys;
  const next = [...keys, { address: input.address, label: input.label.slice(0, 60) || "device", addedAt: new Date().toISOString() }];
  await publishKeys(org, next, `add signing key for ${orgId}`);
  return next;
}

export async function revokeKey(orgId: string, address: string) {
  const org = getOrg(orgId);
  const next = keysOf(org).map((k) => (k.address.toLowerCase() === address.toLowerCase() && !k.revokedAt ? { ...k, revokedAt: new Date().toISOString() } : k));
  await publishKeys(org, next, `revoke signing key for ${orgId}`);
  return next;
}

// ---------------------------------------------------------------- simulated clients (demo seed only)

/** The demo seed plays each organisation's client. Its keys live here, registered like any device key. */
export async function simulatedWallet(orgId: string): Promise<Wallet> {
  const db = getDb();
  let row = db.prepare("SELECT private_key FROM sim_keys WHERE org_id = ?").get(orgId) as { private_key: string } | undefined;
  if (!row) {
    const w = Wallet.createRandom();
    db.prepare("INSERT INTO sim_keys (org_id, private_key) VALUES (?, ?)").run(orgId, w.privateKey);
    row = { private_key: w.privateKey };
  }
  const wallet = new Wallet(row.private_key);
  const org = getOrg(orgId);
  if (!keysOf(org).some((k) => k.address.toLowerCase() === wallet.address.toLowerCase())) {
    const ts = new Date().toISOString();
    await registerDeviceKey(orgId, {
      address: wallet.address,
      label: "demo seed client",
      timestamp: ts,
      proof: await wallet.signMessage(deviceRegistrationMessage(orgId, wallet.address, ts)),
    });
  }
  return wallet;
}

// ---------------------------------------------------------------- API keys (for integrations)

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export function createApiKey(orgId: string, label: string): string {
  const token = `vp_${orgId}_${randomBytes(24).toString("base64url")}`;
  getDb()
    .prepare("INSERT INTO api_keys (id, org_id, hash, label, last4, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .run(randomBytes(8).toString("hex"), orgId, sha(token), label.slice(0, 60) || "integration", token.slice(-4), new Date().toISOString());
  return token;
}

export function orgForApiKey(token: string): OrgAccount | undefined {
  const row = getDb().prepare("SELECT org_id FROM api_keys WHERE hash = ? AND revoked_at IS NULL").get(sha(token)) as { org_id: string } | undefined;
  return row ? findOrg(row.org_id) : undefined;
}

export function listApiKeys(orgId: string) {
  return getDb().prepare("SELECT id, label, last4, created_at, revoked_at FROM api_keys WHERE org_id = ? ORDER BY created_at DESC").all(orgId) as {
    id: string; label: string; last4: string; created_at: string; revoked_at: string | null;
  }[];
}

export function revokeApiKey(orgId: string, id: string) {
  getDb().prepare("UPDATE api_keys SET revoked_at = ? WHERE id = ? AND org_id = ?").run(new Date().toISOString(), id, orgId);
}
