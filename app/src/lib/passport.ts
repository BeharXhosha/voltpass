/**
 * Battery passport lifecycle. Every operation is one Registry call:
 *   issue      → POST /TAR           (version 1, new DCAPv2 contract)
 *   addEvent   → PUT  /TAR/{id}      (version n+1, contract push)
 *   repurpose  → POST /TAR (new passport with predecessor) + PUT old (final version)
 *                + DCAPv2.replace(successor) on the old contract (frozen on-chain)
 */
import { getDb } from "./db";
import { newSalt, sealedDigest, tarChecksum } from "./canonical";
import { registry } from "./registry";
import { ensureProfiles } from "./profiles";
import { actorOf, getOrg, signEvent } from "./orgs";
import { linkSuccessor, readOnChain } from "./chain";
import type { BatteryPassport, EventType, PassportEvent, SealedRef } from "./types";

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

export type IssueInput = {
  serial: string;
  model: string;
  category: "EV" | "LMT" | "INDUSTRIAL";
  chemistry: string;
  ratedCapacityKWh: number;
  nominalVoltageV: number;
  weightKg: number;
  expectedLifetimeCycles: number;
  manufacturingPlace: string;
  carbonKgCO2ePerKWh: number;
  recycledContent: { cobaltPct: number; lithiumPct: number; nickelPct: number; leadPct: number };
  hazardousSubstances: string[];
  composition: Record<string, number>; // sealed: kg per material
  dismantling: string[]; // sealed: steps
  dueDiligence: Record<string, unknown>; // sealed: authorities only
};

function sealSection(passportId: string, section: SealedRef["section"], audience: SealedRef["audience"], data: unknown): SealedRef {
  const salt = newSalt();
  getDb()
    .prepare("INSERT OR REPLACE INTO sealed (passport_id, section, audience, salt, data) VALUES (?, ?, ?, ?, ?)")
    .run(passportId, section, audience, salt, JSON.stringify(data));
  return { section, audience, digest: sealedDigest(section, salt, data) };
}

function newPassportId() {
  return "VP-" + Math.random().toString(36).slice(2, 6).toUpperCase() + "-" + Date.now().toString(36).slice(-4).toUpperCase();
}

export async function issuePassport(manufacturerId: string, input: IssueInput, opts?: { predecessor?: string; issuedAt?: string; extraEvent?: { type: EventType; data: Record<string, unknown> } }) {
  const { battery: profile } = await ensureProfiles();
  const org = getOrg(manufacturerId);
  const actor = actorOf(org);
  const passportId = newPassportId();
  const now = opts?.issuedAt ?? new Date().toISOString();

  const sealed: SealedRef[] = [
    sealSection(passportId, "composition", "legitimate-interest", input.composition),
    sealSection(passportId, "dismantling", "legitimate-interest", input.dismantling),
    sealSection(passportId, "dueDiligence", "authorities", input.dueDiligence),
  ];

  const firstEvent = signEvent(org, {
    seq: 1,
    type: opts?.extraEvent?.type ?? "ISSUED",
    at: now,
    actor,
    data: opts?.extraEvent?.data ?? { note: "Passport issued at placing on the market" },
    prevChecksum: null,
  });

  const passport: BatteryPassport = {
    "@context": profile,
    "@type": "BatteryPassport",
    passportId,
    regulation: "Regulation (EU) 2023/1542, Art. 77 and Annex XIII",
    status: opts?.predecessor ? "repurposed" : "original",
    battery: {
      serial: input.serial,
      model: input.model,
      category: input.category,
      chemistry: input.chemistry,
      ratedCapacityKWh: input.ratedCapacityKWh,
      nominalVoltageV: input.nominalVoltageV,
      weightKg: input.weightKg,
      expectedLifetimeCycles: input.expectedLifetimeCycles,
      manufacturedAt: now.slice(0, 10),
      manufacturingPlace: input.manufacturingPlace,
    },
    manufacturer: actor,
    carbonFootprint: { kgCO2ePerKWh: input.carbonKgCO2ePerKWh, performanceClass: carbonClass(input.carbonKgCO2ePerKWh) },
    recycledContent: input.recycledContent,
    hazardousSubstances: input.hazardousSubstances,
    vehicle: null,
    stateOfHealth: null,
    sealed,
    links: { predecessor: opts?.predecessor ?? null, successor: null },
    events: [firstEvent],
  };

  const tar = await registry.create(passport, `issue passport ${passportId}`);
  getDb()
    .prepare("INSERT INTO passports (passport_id, tar_id, serial, model, vin, created_at) VALUES (?, ?, ?, ?, NULL, ?)")
    .run(passportId, tar.id, input.serial, input.model, now);
  return { passportId, tarId: tar.id, version: tar.version, checksum: tar.checksum };
}

function carbonClass(kg: number) {
  if (kg < 60) return "A";
  if (kg < 75) return "B";
  if (kg < 90) return "C";
  return "D";
}

/**
 * Appends a signed lifecycle event and anchors the result as a new TAR version.
 * Refuses to build on a version whose content no longer matches the chain.
 */
export async function addEvent(tarId: string, orgId: string, type: EventType, data: Record<string, unknown>) {
  const latest = await registry.get<BatteryPassport>(tarId, `read latest before ${type}`);
  if (!latest) throw new Error(`Passport ${tarId} not found in the Registry`);
  const chain = await readOnChain(tarId);
  if (chain.transferred) throw new Error("This passport was replaced by a successor and is frozen on-chain.");
  const onChain = chain.checksums[latest.version - 1];
  const recomputed = tarChecksum(latest.data);
  if (!onChain || recomputed.toLowerCase() !== onChain.toLowerCase()) {
    throw new Error(`Refusing to update: version ${latest.version} does not match its on-chain checksum (tampered).`);
  }

  const org = getOrg(orgId);
  const p: BatteryPassport = structuredClone(latest.data);
  const event: PassportEvent = signEvent(org, {
    seq: p.events.length + 1,
    type,
    at: (data.at as string) ?? new Date().toISOString(),
    actor: actorOf(org),
    data: Object.fromEntries(Object.entries(data).filter(([k]) => k !== "at")),
    prevChecksum: onChain,
  });
  p.events.push(event);

  // derived, human-friendly fields
  if (type === "SOH_TEST") {
    p.stateOfHealth = { pct: Number(data.sohPct), measuredAt: event.at, by: org.name, cycles: Number(data.cycles ?? 0) };
  }
  if (type === "INSTALLED" && data.vin) {
    p.vehicle = { vin: String(data.vin), make: String(data.make ?? ""), model: String(data.vehicleModel ?? "") };
    getDb().prepare("UPDATE passports SET vin = ? WHERE tar_id = ?").run(String(data.vin), tarId);
  }
  if (type === "REPURPOSED") {
    p.status = "repurposed";
    p.links.successor = String(data.successor);
  }
  if (type === "RECYCLED") p.status = "recycled";

  const tar = await registry.update(tarId, p, `${type} on ${p.passportId}`);
  return { tarId, version: tar.version, checksum: tar.checksum };
}

/** Second life: new passport linked to the original, original closed and frozen on-chain. */
export async function repurpose(oldTarId: string, repurposerId: string, spec: { model: string; ratedCapacityKWh: number; application: string; sohPct: number }) {
  const old = await registry.get<BatteryPassport>(oldTarId, "read original before repurposing");
  if (!old) throw new Error("Original passport not found");
  const o = old.data;
  const oldRow = getPassportRow(oldTarId);
  const sealedRows = getDb().prepare("SELECT section, data FROM sealed WHERE passport_id = ?").all(oldRow?.passport_id ?? "") as { section: string; data: string }[];
  const sealedData = Object.fromEntries(sealedRows.map((r) => [r.section, JSON.parse(r.data)]));

  const created = await issuePassport(
    repurposerId,
    {
      serial: `${o.battery.serial}-R1`,
      model: spec.model,
      category: "INDUSTRIAL",
      chemistry: o.battery.chemistry,
      ratedCapacityKWh: spec.ratedCapacityKWh,
      nominalVoltageV: o.battery.nominalVoltageV,
      weightKg: o.battery.weightKg + 35,
      expectedLifetimeCycles: 3000,
      manufacturingPlace: "Ferizaj, Kosovo",
      carbonKgCO2ePerKWh: Math.round(o.carbonFootprint.kgCO2ePerKWh * 0.25),
      recycledContent: o.recycledContent,
      hazardousSubstances: o.hazardousSubstances,
      composition: sealedData.composition ?? {},
      dismantling: sealedData.dismantling ?? [],
      dueDiligence: sealedData.dueDiligence ?? {},
    },
    {
      predecessor: oldTarId,
      extraEvent: {
        type: "REPURPOSED_FROM",
        data: { predecessor: oldTarId, predecessorPassport: o.passportId, application: spec.application, sohAtRepurposingPct: spec.sohPct },
      },
    },
  );

  // final version of the original, then freeze it on-chain with a successor link
  const closed = await addEvent(oldTarId, repurposerId, "REPURPOSED", {
    successor: created.tarId,
    successorPassport: created.passportId,
    application: spec.application,
  });
  const txHash = await linkSuccessor(oldTarId, created.tarId);
  return { newPassport: created, closedVersion: closed.version, replaceTx: txHash };
}

export function sealedSectionsFor(passportId: string) {
  return getDb().prepare("SELECT section, audience, salt, data FROM sealed WHERE passport_id = ?").all(passportId) as {
    section: string; audience: string; salt: string; data: string;
  }[];
}

/** Disclosure policy: which roles may open which sealed audience. */
export function mayOpen(role: string, audience: string) {
  if (audience === "legitimate-interest") return ["recycler", "repurposer", "workshop", "authority", "customs"].includes(role);
  if (audience === "authorities") return ["authority", "customs"].includes(role);
  return false;
}
