/* End-to-end check of the whole lifecycle against a running Registry + chain. Run: npm run e2e */
import { Wallet } from "ethers";
import { seedDemo, seedCategories, tamperLatest, restoreAll, tamperAvailable, demoEvent, demoRepurpose } from "../src/server/demo";
import { verifyPassport, registry, chain, certificateFor, verifyHealthCertificate, verifySelectiveDisclosure } from "../src/server/clients";
import { merkleProof, merkleRoot } from "../src/core/merkle";
import { getOrg, registerDeviceKey, deviceRegistrationMessage, revokeKey } from "../src/server/orgs";
import { commit, prepareEvent } from "../src/server/ops";
import { getPassportRow, sealedSectionsFor } from "../src/server/passports";
import { sealedDigest } from "../src/core/canonical";
import { signDraft } from "../src/core/events";
import type { BatteryPassport } from "../src/core/types";

let passed = 0;
function assert(cond: unknown, msg: string) {
  if (!cond) { console.error("FAIL:", msg); process.exit(1); }
  passed++;
  console.log("ok  ", msg);
}
async function rejects(p: () => Promise<unknown>, msg: string, match?: RegExp) {
  try { await p(); } catch (e) {
    if (match && !match.test((e as Error).message)) { console.error("FAIL (wrong error):", msg, (e as Error).message); process.exit(1); }
    return assert(true, `${msg} → "${(e as Error).message.slice(0, 90)}"`);
  }
  assert(false, msg);
}

(async () => {
  const issued = await seedDemo();
  const id = issued.tarId;
  console.log("passport", issued.passportId, id);

  let v = await verifyPassport(id);
  assert(v.ok && v.versions.length === 6, `clean passport verifies (${v.summary})`);
  assert(v.events.every((e) => e.signatureValid && e.schemaValid && e.prevLinkValid), "all 6 events: signature, schema and hash-chain valid");
  assert(v.latest?.stateOfHealth?.pct === 86.9, "latest SoH is 86.9");
  assert(v.latest?.stateOfHealth?.socPct === 62 && v.latest?.sourcing?.cellOriginCountry === "DE", "SoC at test and cell origin are anchored");

  const cert = await certificateFor(id);
  const cv = await verifyHealthCertificate(cert);
  assert(cv.ok && cert.anchor.tarVersion === 6 && cert.result.sohPct === 86.9, `health certificate for v6 verifies (${cv.checks.length} checks: signature, Registry record, on-chain checksum, signer key)`);
  const forged = JSON.parse(JSON.stringify(cert)); forged.result.sohPct = 95;
  const forged2 = JSON.parse(JSON.stringify(cert)); forged2.event.data.sohPct = 95; forged2.result.sohPct = 95;
  assert(!(await verifyHealthCertificate(forged)).ok && !(await verifyHealthCertificate(forged2)).ok, "edited certificate (printed value, or value and signed event) is rejected");

  const found = await registry.find<BatteryPassport>("XKVP0EV23A0000417");
  assert(found.some((t) => t.id === id), "find by VIN returns the passport");

  // a new device of AutoTest registers its own key (as the browser does) and signs a test
  const device = Wallet.createRandom();
  const ts = new Date().toISOString();
  await registerDeviceKey("autotest-pr", { address: device.address, label: "e2e laptop", timestamp: ts, proof: await device.signMessage(deviceRegistrationMessage("autotest-pr", device.address, ts)) });
  const org = getOrg("autotest-pr");
  const prep = await prepareEvent(org, id, "REPAIR", { work: "Balanced module 3", partsReplaced: "none" });
  const r = await commit(org, prep.opId, await signDraft(device, prep.request.draft));
  assert(r.done && r.version === 7, "event signed by a freshly registered device key is anchored as v7");

  // security checks
  const stranger = Wallet.createRandom();
  const p2 = await prepareEvent(org, id, "REPAIR", { work: "x" });
  await rejects(async () => commit(org, p2.opId, await signDraft(stranger, p2.request.draft)), "signature from an unregistered key is rejected", /registered key/);
  await rejects(() => prepareEvent(getOrg("dogana"), id, "SOH_TEST", { sohPct: 99, remainingKWh: 70, cycles: 1, method: "m", reportRef: "r" }), "customs may not record a SoH test", /may not/);
  await rejects(() => prepareEvent(org, id, "SOH_TEST", { sohPct: 140, remainingKWh: 70, cycles: 1, method: "m", reportRef: "r" }), "SoH of 140 % fails schema validation", /Invalid/);
  const p3 = await prepareEvent(org, id, "REPAIR", { work: "y" });
  await demoEvent("autotest-pr", id, "REPAIR", { work: "concurrent write" });
  await rejects(async () => commit(org, p3.opId, await signDraft(device, p3.request.draft)), "stale prepared event is rejected after a concurrent write", /changed/);
  await revokeKey("autotest-pr", device.address);
  const p4 = await prepareEvent(getOrg("autotest-pr"), id, "REPAIR", { work: "z" });
  await rejects(async () => commit(getOrg("autotest-pr"), p4.opId, await signDraft(device, p4.request.draft)), "revoked key can no longer sign", /registered key/);
  v = await verifyPassport(id);
  assert(v.ok, "events signed before the revocation still verify");

  await demoEvent("autotest-pr", id, "OWNERSHIP_TRANSFER", { fromHolder: "Auto Import Prishtina", toHolder: "Private owner", reason: "sale", odometerKm: 121900 });
  v = await verifyPassport(id);
  assert(v.ok && v.latest?.holder === "Private owner", "ownership transfer is signed, anchored and verifies");
  await rejects(() => prepareEvent(getOrg("rikthim"), id, "OWNERSHIP_TRANSFER", { fromHolder: "a", toHolder: "b", reason: "sale" }), "a recycler may not record an ownership transfer", /may not/);

  if (tamperAvailable()) {
    const t = tamperLatest(id, 96);
    v = await verifyPassport(id);
    assert(!v.ok && v.versions[t.version - 1].matchesChain === false, `tampered v${t.version} detected`);
    await rejects(() => prepareEvent(getOrg("autotest-pr"), id, "REPAIR", { work: "after tamper" }), "writing on top of a tampered version is refused", /tampered/);
    restoreAll();
    v = await verifyPassport(id);
    assert(v.ok, "restored passport verifies again");
  } else console.log("skip tamper (REGISTRY_DATA_DIR not set)");

  const row = getPassportRow(id)!;
  const comp = sealedSectionsFor(row.passport_id).find((s) => s.section === "composition")!;
  const anchored = v.latest!.sealed.find((s) => s.section === "composition")!.digest;
  assert(sealedDigest("composition", comp.salt, JSON.parse(comp.data)) === anchored, "sealed composition matches anchored digest");
  const compData = JSON.parse(comp.data);
  const fp = merkleProof("composition", comp.salt, compData, "cobalt_kg");
  const disclosure = { type: "SelectiveDisclosureProof" as const, tarId: id, passportId: row.passport_id, root: merkleRoot("composition", comp.salt, compData).root, disclosedBy: "e2e", disclosedAt: new Date().toISOString(), ...fp };
  const dv = await verifySelectiveDisclosure(disclosure);
  const dBad = await verifySelectiveDisclosure({ ...disclosure, value: 2.1 });
  assert(dv.ok && !dBad.ok, "selective disclosure: one sealed field (cobalt) proves against the anchored Merkle root; an edited value does not");

  const rp = await demoRepurpose(id, { model: "Diell Home 60", ratedCapacityKWh: 60, application: "Residential solar storage" });
  const vOld = await verifyPassport(id);
  const vNew = await verifyPassport(rp.tarId);
  assert(vOld.ok && vOld.chain?.transferred && vOld.chain.successor === rp.tarId, "original closed, verified, and frozen on-chain with successor link");
  assert(vNew.ok && vNew.latest?.links.predecessor === id, "second-life passport verifies and points to predecessor");
  const hist = await chain.history(id);
  const hv = hist.filter((h) => h.kind === "version");
  assert(hv.length === vOld.versions.length && hv.every((h) => h.checksum === vOld.versions[h.version! - 1].onChain?.toLowerCase()) && hist.some((h) => h.kind === "transfer" && h.successor === rp.tarId),
    `contract event log: ${hv.length} Updated events match getChecksum, plus the Transferred(successor) event`);
  await rejects(() => demoEvent("autotest-pr", id, "REPAIR", { work: "after freeze" }), "frozen original refuses further events", /frozen/);

  await demoEvent("rikthim", rp.tarId, "RECYCLED", { process: "Hydrometallurgy", recovered: { lithium_kg: 6.2, nickel_kg: 36.5, cobalt_kg: 4.6 } });
  const vEnd = await verifyPassport(rp.tarId);
  assert(vEnd.ok && vEnd.latest?.status === "recycled", "second-life passport closed as recycled and verifies");
  await rejects(() => demoEvent("autotest-pr", rp.tarId, "REPAIR", { work: "after recycling" }), "recycled passport is closed", /recycled/);

  // the other two Art. 77 categories run on the same Registry, contracts and verifier
  const { bike, store } = await seedCategories();
  const vBike = await verifyPassport(bike.tarId), vStore = await verifyPassport(store.tarId);
  assert(vBike.ok && vBike.latest?.battery.category === "LMT" && vBike.latest.installedIn?.kind === "lmt" && vBike.latest.stateOfHealth?.pct === 91.5 && !vBike.latest.vehicle,
    "LMT (e-bike) passport: installed in a frame, SoH anchored, verifies on-chain");
  assert(vStore.ok && vStore.latest?.battery.category === "INDUSTRIAL" && vStore.latest.installedIn?.kind === "site" && vStore.latest.installedIn.location === "Prishtina, XK",
    "industrial storage passport: installed at a site, verifies on-chain");
  assert(getPassportRow(bike.tarId)?.vin?.startsWith("RB-C28-"), "e-bike frame number is searchable like a VIN");
  await rejects(() => demoEvent("autotest-pr", store.tarId, "INSTALLED", { host: "vehicle", vin: "XKVP0EV23A0000999", make: "a", vehicleModel: "b" }),
    "industrial battery cannot be recorded as installed in a vehicle", /INDUSTRIAL/);

  console.log(`\nALL ${passed} CHECKS PASSED`);
})().catch((e) => { console.error(e); process.exit(1); });
