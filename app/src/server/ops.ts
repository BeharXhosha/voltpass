/**
 * Two-step writes: PREPARE → client signs → COMMIT.
 *
 * The server builds the exact event draft (sequence number, actor, prevChecksum from the chain) and
 * returns the string to sign. The organisation signs it with its own key, on its own device. On
 * COMMIT the server checks the signature against the organisation's published keys, re-checks that
 * the passport did not change in between, and anchors the new version in the Compellio Registry.
 * The server never holds an organisation's private key.
 */
import { randomBytes } from "node:crypto";
import { getDb } from "./db";
import { chain, registry } from "./clients";
import { ensureProfiles } from "./profiles";
import { actorOf, keysOf, type OrgAccount } from "./orgs";
import { getPassportRow, indexPassport, newPassportId, sealSection, sealedSectionsFor, setVin } from "./passports";
import { sameHash, tarChecksum } from "@/core/canonical";
import { applyEvent, keyAllowed, recoverSigner, signingPayload } from "@/core/events";
import { EVENT_ROLES, HOST_LABEL, INSTALL_HOST, IssueInputSchema, validateEventData, type IssueInput } from "@/core/schema";
import type { BatteryPassport, EventDraft, EventType, PassportEvent, SigningRequest } from "@/core/types";

export class OpError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

type IssueState = { kind: "issue"; passport: Omit<BatteryPassport, "events">; draft: EventDraft; next?: { repurposeOld: string; application: string } };
type EventState = { kind: "event"; tarId: string; baseVersion: number; draft: EventDraft; linkSuccessor?: string };
type OpState = IssueState | EventState;

export type Prepared = { opId: string; request: SigningRequest };
export type Committed = { done: true; tarId: string; version: number; passportId?: string } | { done: false; next: Prepared; tarId: string };

const OP_TTL_MS = 15 * 60 * 1000;

function save(org: OrgAccount, state: OpState): Prepared {
  const opId = randomBytes(12).toString("hex");
  getDb().prepare("INSERT INTO pending_ops (id, org_id, kind, state, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(opId, org.id, state.kind, JSON.stringify(state), new Date().toISOString());
  return { opId, request: { id: opId, draft: state.draft, payload: signingPayload(state.draft) } };
}

function load(org: OrgAccount, opId: string): OpState {
  const row = getDb().prepare("SELECT * FROM pending_ops WHERE id = ?").get(opId) as { org_id: string; state: string; created_at: string } | undefined;
  if (!row) throw new OpError("Unknown or already used operation", 404);
  if (row.org_id !== org.id) throw new OpError("This operation belongs to another organisation", 403);
  if (Date.now() - new Date(row.created_at).getTime() > OP_TTL_MS) throw new OpError("Operation expired, prepare it again", 410);
  return JSON.parse(row.state) as OpState;
}

const done = (opId: string) => getDb().prepare("DELETE FROM pending_ops WHERE id = ?").run(opId);

function checkSignature(org: OrgAccount, draft: EventDraft, signature: string): PassportEvent {
  const event = { ...draft, signature } as PassportEvent;
  const signer = recoverSigner(event);
  if (!keyAllowed(keysOf(org), signer, draft.at)) {
    throw new OpError(`Signature is not from a registered key of ${org.name}. Register this device's key first.`, 401);
  }
  return event;
}

function eventTime(at: unknown): string {
  if (at === undefined || at === null || at === "") return new Date().toISOString();
  const t = new Date(String(at));
  if (isNaN(t.getTime()) || t.getTime() > Date.now() + 60_000) throw new OpError("Event time must be a valid date, not in the future");
  return t.toISOString();
}

/** Loads the latest version and refuses to build on anything that does not match the chain. */
async function loadVerifiedLatest(tarId: string) {
  const latest = await registry.get<BatteryPassport>(tarId, "read latest before append");
  if (!latest || latest.data["@type"] !== "BatteryPassport") throw new OpError(`Passport ${tarId} not found in the Registry`, 404);
  const st = await chain.read(tarId);
  if (st.transferred) throw new OpError("This passport was replaced by a successor and is frozen on-chain.", 409);
  const onChain = st.checksums[latest.version - 1];
  if (!onChain || !sameHash(tarChecksum(latest.data), onChain) || st.totalVersions !== latest.version) {
    throw new OpError(`Refusing to write: version ${latest.version} does not match its on-chain checksum (the record was tampered with).`, 409);
  }
  return { latest, onChain };
}

// ---------------------------------------------------------------- PREPARE

export async function prepareEvent(org: OrgAccount, tarId: string, type: EventType, rawData: Record<string, unknown>, opts?: { linkSuccessor?: string }): Promise<Prepared> {
  if (type === "ISSUED" || type === "REPURPOSED_FROM") throw new OpError(`${type} is created by issuing or repurposing, not appended`);
  if (!EVENT_ROLES[type]?.includes(org.role)) throw new OpError(`A ${org.role} may not record ${type}`, 403);
  if (type === "REPURPOSED" && !opts?.linkSuccessor) throw new OpError("Use the repurpose operation to repurpose a battery");
  const { at, ...rest } = rawData;
  const data = validateEventData(type, rest);
  const { latest, onChain } = await loadVerifiedLatest(tarId);
  if (latest.data.status === "recycled") throw new OpError("This battery has been recycled; its passport is closed.", 409);
  if (type === "INSTALLED") {
    const cat = latest.data.battery.category;
    const want = INSTALL_HOST[cat];
    if (data.host !== want) throw new OpError(`A battery of category ${cat} is installed in a ${HOST_LABEL[want]} (host "${want}"), not "${data.host}"`);
  }
  const draft: EventDraft = {
    seq: latest.data.events.length + 1,
    type,
    at: eventTime(at),
    actor: actorOf(org),
    data,
    prevChecksum: onChain,
  };
  return save(org, { kind: "event", tarId, baseVersion: latest.version, draft, linkSuccessor: opts?.linkSuccessor });
}

function buildPassport(org: OrgAccount, profile: string, passportId: string, input: IssueInput, at: string, predecessor: string | null): Omit<BatteryPassport, "events"> {
  return {
    "@context": profile,
    "@type": "BatteryPassport",
    passportId,
    regulation: "Regulation (EU) 2023/1542, Art. 77 and Annex XIII",
    status: predecessor ? "repurposed" : "original",
    battery: {
      serial: input.serial,
      model: input.model,
      category: input.category,
      chemistry: input.chemistry,
      ratedCapacityKWh: input.ratedCapacityKWh,
      nominalVoltageV: input.nominalVoltageV,
      weightKg: input.weightKg,
      expectedLifetimeCycles: input.expectedLifetimeCycles,
      manufacturedAt: at.slice(0, 10),
      manufacturingPlace: input.manufacturingPlace,
    },
    ...(input.sourcing ? { sourcing: input.sourcing } : {}),
    manufacturer: actorOf(org),
    carbonFootprint: { kgCO2ePerKWh: input.carbonKgCO2ePerKWh, performanceClass: carbonClass(input.carbonKgCO2ePerKWh) },
    recycledContent: input.recycledContent,
    hazardousSubstances: input.hazardousSubstances,
    vehicle: null,
    stateOfHealth: null,
    sealed: [
      sealSection(passportId, "composition", "legitimate-interest", input.composition),
      sealSection(passportId, "dismantling", "legitimate-interest", input.dismantling),
      sealSection(passportId, "dueDiligence", "authorities", input.dueDiligence),
    ],
    links: { predecessor, successor: null },
  };
}

function carbonClass(kg: number) {
  if (kg < 60) return "A";
  if (kg < 75) return "B";
  if (kg < 90) return "C";
  return "D";
}

export async function prepareIssue(org: OrgAccount, rawInput: unknown, opts?: { at?: string }): Promise<Prepared> {
  if (org.role !== "manufacturer") throw new OpError("Only a manufacturer may issue a passport", 403);
  const parsed = IssueInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    throw new OpError(`Invalid passport: ${i.path.join(".")} ${i.message}`);
  }
  if (getPassportRow(parsed.data.serial)) throw new OpError(`A passport for serial ${parsed.data.serial} already exists`, 409);
  const { battery: profile } = await ensureProfiles();
  const at = eventTime(opts?.at);
  const passportId = newPassportId();
  const passport = buildPassport(org, profile, passportId, parsed.data, at, null);
  const draft: EventDraft = { seq: 1, type: "ISSUED", at, actor: actorOf(org), data: { note: "Passport issued at placing on the market" }, prevChecksum: null };
  return save(org, { kind: "issue", passport, draft });
}

/** Second life (Art. 77(6)): a new passport linked to the original. Two signatures: new passport, then closing the original. */
export async function prepareRepurpose(org: OrgAccount, oldTarId: string, spec: { model: string; ratedCapacityKWh: number; application: string }): Promise<Prepared> {
  if (org.role !== "repurposer") throw new OpError("Only a repurposer may repurpose a battery", 403);
  const { latest } = await loadVerifiedLatest(oldTarId);
  const o = latest.data;
  if (o.status !== "original") throw new OpError(`This battery is already ${o.status}`, 409);
  const sealedData = Object.fromEntries(sealedSectionsFor(o.passportId).map((r) => [r.section, JSON.parse(r.data)]));
  const { battery: profile } = await ensureProfiles();
  const at = eventTime(undefined);
  const passportId = newPassportId();
  const input: IssueInput = {
    serial: `${o.battery.serial}-R${Date.now().toString(36).slice(-3).toUpperCase()}`,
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
    ...(o.sourcing ? { sourcing: o.sourcing } : {}),
  };
  const parsed = IssueInputSchema.parse(input);
  const passport = buildPassport(org, profile, passportId, parsed, at, oldTarId);
  const data = validateEventData("REPURPOSED_FROM", {
    predecessor: oldTarId,
    predecessorPassport: o.passportId,
    application: spec.application,
    sohAtRepurposingPct: o.stateOfHealth?.pct ?? 0,
  });
  const draft: EventDraft = { seq: 1, type: "REPURPOSED_FROM", at, actor: actorOf(org), data, prevChecksum: null };
  return save(org, { kind: "issue", passport, draft, next: { repurposeOld: oldTarId, application: spec.application } });
}

// ---------------------------------------------------------------- COMMIT

export async function commit(org: OrgAccount, opId: string, signature: string): Promise<Committed> {
  const state = load(org, opId);
  const event = checkSignature(org, state.draft, signature);

  if (state.kind === "issue") {
    const passport = applyEvent({ ...state.passport, events: [] } as BatteryPassport, event);
    const tar = await registry.create(passport, `${event.type} ${passport.passportId}`);
    indexPassport({ passport_id: passport.passportId, tar_id: tar.id, serial: passport.battery.serial, model: passport.battery.model, vin: null });
    done(opId);
    if (state.next) {
      // second signature: close the original passport, pointing at the new one
      const next = await prepareEvent(org, state.next.repurposeOld, "REPURPOSED", {
        successor: tar.id,
        successorPassport: passport.passportId,
        application: state.next.application,
      }, { linkSuccessor: tar.id });
      return { done: false, next, tarId: tar.id };
    }
    return { done: true, tarId: tar.id, version: tar.version, passportId: passport.passportId };
  }

  // event: the passport must not have changed since PREPARE
  const latest = await registry.get<BatteryPassport>(state.tarId, "read latest before commit");
  if (!latest || latest.version !== state.baseVersion) throw new OpError("The passport changed since this event was prepared. Prepare it again.", 409);
  const st = await chain.read(state.tarId);
  if (!sameHash(st.checksums[latest.version - 1], state.draft.prevChecksum) || !sameHash(tarChecksum(latest.data), state.draft.prevChecksum)) {
    throw new OpError("The passport no longer matches the chain. Refusing to write.", 409);
  }
  const updated = applyEvent(latest.data, event);
  const tar = await registry.update(state.tarId, updated, `${event.type} on ${updated.passportId}`);
  if (event.type === "INSTALLED") setVin(state.tarId, String(event.data.vin ?? event.data.hostId));
  done(opId);
  if (state.linkSuccessor) {
    // freeze the original on-chain: DCAPv2.replace(successor)
    await chain.linkSuccessor(state.tarId, state.linkSuccessor);
    return { done: true, tarId: state.linkSuccessor, version: 1 };
  }
  return { done: true, tarId: state.tarId, version: tar.version };
}
