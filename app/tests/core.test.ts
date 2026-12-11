/* Unit tests for the framework-free core. No network: Registry and chain are in-memory fakes. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { Wallet, type HDNodeWallet } from "ethers";
import { jcs, sealedDigest, sha256Hex, tarChecksum } from "../src/core/canonical";
import { applyEvent, keyAllowed, recoverSigner, signDraft } from "../src/core/events";
import { validateEventData, publishedSchemas, INSTALL_HOST } from "../src/core/schema";
import { verifyPassport } from "../src/core/verify";
import { parseTarId } from "../src/core/chain";
import type { RegistryClient, Tar } from "../src/core/registry";
import type { ChainClient, OnChainState } from "../src/core/chain";
import type { BatteryPassport, EventDraft, OrganizationRecord, PassportEvent } from "../src/core/types";

test("JCS sorts keys and the TAR checksum is SHA-256 of it", () => {
  assert.equal(jcs({ b: 1, a: [true, null, "x"] }), '{"a":[true,null,"x"],"b":1}');
  assert.equal(tarChecksum({ type: "Diploma", holder: "A. Krasniqi" }), "0xb4cdf1f8a2dcbb58806f08e4e1d026de09d35f124da5b527143d02b03cb3c367"); // value returned by the real Registry
  assert.equal(sha256Hex(""), "0xe3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
});

test("sealed digest changes with salt and data", () => {
  const a = sealedDigest("composition", "aa", { li: 1 });
  assert.notEqual(a, sealedDigest("composition", "ab", { li: 1 }));
  assert.notEqual(a, sealedDigest("composition", "aa", { li: 2 }));
});

test("TAR ids are parsed", () => {
  assert.deepEqual(parseTarId("urn:tar:eip155.31337:0x5fbdb2315678afecb367f032d93f642f64180aa3"), { chainId: 31337, address: "0x5fbdb2315678afecb367f032d93f642f64180aa3" });
  assert.throws(() => parseTarId("urn:tar:nope"));
});

test("schema rejects impossible values and accepts real ones", () => {
  assert.throws(() => validateEventData("SOH_TEST", { sohPct: 101, remainingKWh: 1, cycles: 1, method: "m", reportRef: "r" }));
  assert.throws(() => validateEventData("INSTALLED", { vin: "SHORT", make: "a", vehicleModel: "b" }));
  assert.equal(validateEventData("INSTALLED", { vin: "xkvp0ev23a0000417", make: "a", vehicleModel: "b" }).vin, "XKVP0EV23A0000417");
  assert.ok(publishedSchemas().eventData.SOH_TEST);
});

test("installation covers all three Art. 77 categories: vehicle (VIN), e-bike (frame no.), site (site ID)", () => {
  assert.equal(validateEventData("INSTALLED", { vin: "XKVP0EV23A0000417", make: "a", vehicleModel: "b" }).host, "vehicle");
  assert.throws(() => validateEventData("INSTALLED", { host: "vehicle", make: "a", vehicleModel: "b" }), /vin/);
  assert.throws(() => validateEventData("INSTALLED", { host: "lmt", make: "a", vehicleModel: "b" }), /hostId/);
  assert.equal(validateEventData("INSTALLED", { host: "lmt", hostId: "RB-C28-1", make: "a", vehicleModel: "b" }).hostId, "RB-C28-1");
  assert.equal(validateEventData("INSTALLED", { host: "site", hostId: "SITE-1", make: "a", vehicleModel: "b", location: "Prishtina" }).location, "Prishtina");
  assert.deepEqual(INSTALL_HOST, { EV: "vehicle", LMT: "lmt", INDUSTRIAL: "site" });
});

test("signatures recover the signer; revoked keys stop at revocation time", async () => {
  const w = Wallet.createRandom();
  const draft: EventDraft = { seq: 1, type: "ISSUED", at: "2025-01-01T00:00:00.000Z", actor: { orgTar: "t", name: "n", role: "manufacturer", country: "DE" }, data: { note: "x" }, prevChecksum: null };
  const ev = { ...draft, signature: await signDraft(w, draft) };
  assert.equal(recoverSigner(ev), w.address.toLowerCase());
  assert.equal(recoverSigner({ ...ev, data: { note: "changed" } }) === w.address.toLowerCase(), false);
  const keys = [{ address: w.address, label: "d", addedAt: "2024-01-01T00:00:00Z", revokedAt: "2025-06-01T00:00:00Z" }];
  assert.equal(keyAllowed(keys, w.address, "2025-01-01T00:00:00Z"), true);
  assert.equal(keyAllowed(keys, w.address, "2025-07-01T00:00:00Z"), false);
});

// ---------------------------------------------------------------- verifier with in-memory fakes

const ORG = "urn:tar:eip155.31337:0x00000000000000000000000000000000000000aa";
const PASS = "urn:tar:eip155.31337:0x00000000000000000000000000000000000000bb";

function fakes() {
  const versions = new Map<string, unknown[]>();
  const anchored = new Map<string, string[]>();
  const put = (id: string, data: unknown) => {
    versions.set(id, [...(versions.get(id) ?? []), structuredClone(data)]);
    anchored.set(id, [...(anchored.get(id) ?? []), tarChecksum(data)]);
  };
  const tar = (id: string, v: number): Tar<never> | null => {
    const all = versions.get(id);
    if (!all || !all[v - 1]) return null;
    return { id, receipt: "r", data: structuredClone(all[v - 1]) as never, checksum: anchored.get(id)![v - 1], version: v, _sdHashes: null };
  };
  const registry = {
    get: async (id: string) => tar(id, versions.get(id)?.length ?? 0),
    getVersion: async (id: string, v: number) => tar(id, v),
  } as unknown as RegistryClient;
  const chain = {
    read: async (id: string): Promise<OnChainState> => ({ address: id.split(":").pop()!, chainId: 31337, owner: "0x", totalVersions: anchored.get(id)?.length ?? 0, checksums: anchored.get(id) ?? [], predecessor: "", successor: "", transferred: false }),
  } as unknown as ChainClient;
  return { put, registry, chain, versions };
}

async function buildPassport(f: ReturnType<typeof fakes>, w: Wallet | HDNodeWallet) {
  const org: OrganizationRecord = { "@context": "p", "@type": "Organization", orgId: "o", "schema:name": "Workshop", "schema:addressCountry": "XK", role: "workshop", "tar:organization_key": { "tar:public_key": `eip155:1:${w.address}`, "tar:issued": "2024-01-01" }, keys: [{ address: w.address, label: "d", addedAt: "2024-01-01" }] };
  f.put(ORG, org);
  const actor = { orgTar: ORG, name: "Workshop", role: "workshop" as const, country: "XK" };
  const base = { "@context": "p", "@type": "BatteryPassport", passportId: "VP-1", regulation: "Regulation (EU) 2023/1542, Art. 77 and Annex XIII", status: "original", battery: {}, manufacturer: actor, carbonFootprint: {}, recycledContent: {}, hazardousSubstances: [], vehicle: null, stateOfHealth: null, sealed: [], links: { predecessor: null, successor: null }, events: [] } as unknown as BatteryPassport;
  const d1: EventDraft = { seq: 1, type: "ISSUED", at: "2024-02-01T00:00:00Z", actor, data: { note: "n" }, prevChecksum: null };
  let p = applyEvent(base, { ...d1, signature: await signDraft(w, d1) } as PassportEvent);
  f.put(PASS, p);
  const d2: EventDraft = { seq: 2, type: "SOH_TEST", at: "2024-03-01T00:00:00Z", actor, data: { sohPct: 91, remainingKWh: 70, cycles: 100, method: "m", reportRef: "r" }, prevChecksum: tarChecksum(p) };
  p = applyEvent(p, { ...d2, signature: await signDraft(w, d2) } as PassportEvent);
  f.put(PASS, p);
}

test("verifier accepts an untouched passport", async () => {
  const f = fakes();
  await buildPassport(f, Wallet.createRandom());
  const v = await verifyPassport(PASS, f);
  assert.equal(v.ok, true, v.problems.join("; "));
  assert.equal(v.latest?.stateOfHealth?.pct, 91);
});

test("verifier catches an off-chain edit", async () => {
  const f = fakes();
  await buildPassport(f, Wallet.createRandom());
  const v2 = f.versions.get(PASS)![1] as BatteryPassport;
  v2.stateOfHealth!.pct = 99; // edit stored JSON, chain untouched
  const v = await verifyPassport(PASS, f);
  assert.equal(v.ok, false);
  assert.equal(v.versions[1].matchesChain, false);
});

test("verifier rejects events signed by a key the organisation never published", async () => {
  const f = fakes();
  await buildPassport(f, Wallet.createRandom());
  // replace the org record (as a new anchored version) with a different key
  f.put(ORG, { ...(f.versions.get(ORG)![0] as object), keys: [{ address: Wallet.createRandom().address, label: "other", addedAt: "2024-01-01" }] });
  const v = await verifyPassport(PASS, f);
  assert.equal(v.ok, false);
  assert.ok(v.problems.some((p) => p.includes("not signed")));
});

test("Merkle selective disclosure: every field proves, edits and wrong roots fail, other fields stay hidden", async () => {
  const { merkleRoot, merkleProof, verifyFieldProof } = await import("../src/core/merkle");
  const composition = { lithium_kg: 7.1, nickel_kg: 38.4, cobalt_kg: 4.8, manganese_kg: 4.5, graphite_kg: 52, aluminium_kg: 101.2, copper_kg: 29.7 };
  const { root, fields } = merkleRoot("composition", "s4lt", composition);
  assert.equal(fields, 7);
  for (const k of Object.keys(composition)) assert.ok(verifyFieldProof(merkleProof("composition", "s4lt", composition, k), root), k);
  const p = merkleProof("composition", "s4lt", composition, "cobalt_kg");
  assert.equal(JSON.stringify(p).includes("38.4"), false, "a proof reveals no other value");
  assert.equal(verifyFieldProof({ ...p, value: 3.9 }, root), false, "edited value");
  assert.equal(verifyFieldProof(p, merkleRoot("composition", "other-salt", composition).root), false, "other passport's root");
  assert.equal(verifyFieldProof({ ...p, key: "nickel_kg" }, root), false, "relabelled field");
  const steps = ["Discharge", "Remove cover", "Disconnect BMS"];
  const r2 = merkleRoot("dismantling", "x", steps).root;
  assert.ok(verifyFieldProof(merkleProof("dismantling", "x", steps, "2"), r2));
});
