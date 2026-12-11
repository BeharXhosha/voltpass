/**
 * Lifecycle events: what gets signed, how a signer is recovered, and how an event changes the
 * passport. Pure functions, shared by the server, the seed's simulated clients and the browser.
 */
import { verifyMessage, type Wallet, type HDNodeWallet } from "ethers";
import { jcs } from "./canonical";
import type { BatteryPassport, EventDraft, OrgKey, OrganizationRecord, PassportEvent } from "./types";

/** The exact string a client signs (EIP-191 personal_sign). */
export function signingPayload(draft: EventDraft): string {
  return jcs(draft);
}

export async function signDraft(wallet: Wallet | HDNodeWallet, draft: EventDraft): Promise<string> {
  return wallet.signMessage(signingPayload(draft));
}

export function recoverSigner(event: PassportEvent | (EventDraft & { signature: string })): string | null {
  try {
    const { signature, ...draft } = event;
    return verifyMessage(signingPayload(draft as EventDraft), signature).toLowerCase();
  } catch {
    return null;
  }
}

/** A key may sign an event if it is listed for the organisation and was not revoked before the event. */
export function keyAllowed(keys: OrgKey[], signer: string | null, at: string): boolean {
  if (!signer) return false;
  const k = keys.find((x) => x.address.toLowerCase() === signer.toLowerCase());
  if (!k) return false;
  return !k.revokedAt || new Date(k.revokedAt).getTime() > new Date(at).getTime();
}

export function orgKeys(org: OrganizationRecord | Record<string, unknown>): OrgKey[] {
  const o = org as OrganizationRecord;
  if (Array.isArray(o.keys) && o.keys.length) return o.keys;
  // v0.1 records: a single key in tar:organization_key
  const pk = o["tar:organization_key"]?.["tar:public_key"];
  return pk ? [{ address: pk.split(":").pop()!, label: "primary", addedAt: o["tar:organization_key"]["tar:issued"] }] : [];
}

/** Applies a signed event to a passport and updates the derived, human-friendly fields. */
export function applyEvent(passport: BatteryPassport, event: PassportEvent): BatteryPassport {
  const p: BatteryPassport = structuredClone(passport);
  p.events.push(event);
  const d = event.data;
  switch (event.type) {
    case "SOH_TEST":
      p.stateOfHealth = {
        pct: Number(d.sohPct), measuredAt: event.at, by: event.actor.name, cycles: Number(d.cycles ?? 0),
        ...(d.socPct !== undefined ? { socPct: Number(d.socPct) } : {}),
        ...(d.method ? { method: String(d.method) } : {}),
      };
      break;
    case "REPURPOSED_FROM":
      // the repurposer assesses the battery's health when it starts its second life (Art. 14)
      p.stateOfHealth = { pct: Number(d.sohAtRepurposingPct), measuredAt: event.at, by: event.actor.name, cycles: 0 };
      break;
    case "INSTALLED":
    {
      const kind = (d.host ?? "vehicle") as "vehicle" | "lmt" | "site";
      const id = kind === "vehicle" ? String(d.vin) : String(d.hostId);
      p.installedIn = { kind, id, make: String(d.make), model: String(d.vehicleModel), ...(d.location ? { location: String(d.location) } : {}) };
      if (kind === "vehicle") p.vehicle = { vin: id, make: String(d.make), model: String(d.vehicleModel) };
    }
      break;
    case "OWNERSHIP_TRANSFER":
      p.holder = String(d.toHolder);
      break;
    case "REPURPOSED":
      p.status = "repurposed";
      p.links.successor = String(d.successor);
      break;
    case "RECYCLED":
      p.status = "recycled";
      break;
  }
  return p;
}
