/**
 * Organisations (manufacturer, workshops, customs, repurposer, recycler).
 * The Registry signs every transaction with one wallet, so the chain alone cannot say WHO wrote a
 * passport event. Each organisation therefore has its own key; its public address is published in an
 * Organization TAR, and every lifecycle event carries the organisation's signature.
 */
import { Wallet, verifyMessage } from "ethers";
import { getDb } from "./db";
import { jcs } from "./canonical";
import { registry } from "./registry";
import { ensureProfiles } from "./profiles";
import type { Actor, OrgRow, PassportEvent, Role } from "./types";

export const DEMO_ORGS: { id: string; name: string; role: Role; country: string }[] = [
  { id: "cellforge", name: "CellForge Batteries GmbH", role: "manufacturer", country: "DE" },
  { id: "tuv-munich", name: "E-Check Diagnostics München", role: "workshop", country: "DE" },
  { id: "dogana", name: "Kosovo Customs – Prishtina terminal", role: "customs", country: "XK" },
  { id: "autotest-pr", name: "AutoTest EV Prishtina", role: "workshop", country: "XK" },
  { id: "diell", name: "Diell Storage Ferizaj", role: "repurposer", country: "XK" },
  { id: "rikthim", name: "Rikthim Recycling Mitrovicë", role: "recycler", country: "XK" },
];

export function listOrgs(): OrgRow[] {
  return getDb().prepare("SELECT * FROM orgs ORDER BY rowid").all() as OrgRow[];
}

export function getOrg(id: string): OrgRow {
  const row = getDb().prepare("SELECT * FROM orgs WHERE id = ?").get(id) as OrgRow | undefined;
  if (!row) throw new Error(`Unknown organisation ${id}`);
  return row;
}

/** Creates the demo organisations (once) and registers an Organization TAR for each. */
export async function ensureOrgs(): Promise<OrgRow[]> {
  const { battery } = await ensureProfiles();
  const db = getDb();
  for (const o of DEMO_ORGS) {
    let row = db.prepare("SELECT * FROM orgs WHERE id = ?").get(o.id) as OrgRow | undefined;
    if (!row) {
      const w = Wallet.createRandom();
      db.prepare("INSERT INTO orgs (id, name, role, country, address, private_key) VALUES (?, ?, ?, ?, ?, ?)")
        .run(o.id, o.name, o.role, o.country, w.address, w.privateKey);
      row = getOrg(o.id);
    }
    const exists = row.tar_id ? await registry.get(row.tar_id, `check org ${o.id}`) : null;
    if (!exists) {
      const tar = await registry.create(
        {
          "@context": battery,
          "@type": "Organization",
          "schema:name": row.name,
          "schema:addressCountry": row.country,
          role: row.role,
          "tar:organization_key": {
            "tar:public_key": `eip155:1:${row.address}`,
            "tar:issued": new Date().toISOString(),
          },
        },
        `register organisation ${o.id}`,
      );
      db.prepare("UPDATE orgs SET tar_id = ? WHERE id = ?").run(tar.id, o.id);
    }
  }
  return listOrgs();
}

export function actorOf(org: OrgRow): Actor {
  if (!org.tar_id) throw new Error(`Organisation ${org.id} has no TAR yet`);
  return { orgTar: org.tar_id, name: org.name, role: org.role, country: org.country };
}

export function signEvent(org: OrgRow, event: Omit<PassportEvent, "signature">): PassportEvent {
  const w = new Wallet(org.private_key);
  // signMessageSync: EIP-191 personal_sign over the canonical event
  const signature = w.signMessageSync(jcs(event));
  return { ...event, signature };
}

export function recoverSigner(event: PassportEvent): string | null {
  try {
    const { signature, ...rest } = event;
    return verifyMessage(jcs(rest), signature);
  } catch {
    return null;
  }
}
