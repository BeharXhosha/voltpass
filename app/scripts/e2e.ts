/* End-to-end check of the whole lifecycle against a running Registry + chain. */
import { seedDemo, tamperLatest, restoreAll, tamperAvailable } from "../src/lib/demo";
import { verifyPassport } from "../src/lib/verify";
import { repurpose, addEvent, sealedSectionsFor, getPassportRow } from "../src/lib/passport";
import { sealedDigest } from "../src/lib/canonical";
import { registry } from "../src/lib/registry";
import type { BatteryPassport } from "../src/lib/types";

function assert(cond: unknown, msg: string) {
  if (!cond) { console.error("FAIL:", msg); process.exit(1); }
  console.log("ok  ", msg);
}

(async () => {
  const issued = await seedDemo();
  console.log("passport", issued.passportId, issued.tarId);
  let v = await verifyPassport(issued.tarId);
  assert(v.ok && v.versions.length === 6, `clean passport verifies (${v.summary})`);
  assert(v.latest?.stateOfHealth?.pct === 86.9, "latest SoH is 86.9");

  // VIN lookup through /TAR/find
  const found = await registry.find<BatteryPassport>("XKVP0EV23A0000417");
  assert(found.some((t) => t.id === issued.tarId), "find by VIN returns the passport");

  if (tamperAvailable()) {
    const t = tamperLatest(issued.tarId, 96);
    v = await verifyPassport(issued.tarId);
    assert(!v.ok && v.versions[t.version - 1].matchesChain === false, `tampered v${t.version} detected: ${v.problems[0]}`);
    let refused = false;
    try { await addEvent(issued.tarId, "autotest-pr", "SOH_TEST", { sohPct: 86.5 }); } catch { refused = true; }
    assert(refused, "update on top of tampered version is refused");
    restoreAll();
    v = await verifyPassport(issued.tarId);
    assert(v.ok, "restored passport verifies again");
  } else console.log("skip tamper (REGISTRY_DATA_DIR not set)");

  // sealed section disclosure
  const row = getPassportRow(issued.tarId)!;
  const comp = sealedSectionsFor(row.passport_id).find((s) => s.section === "composition")!;
  const anchored = v.latest!.sealed.find((s) => s.section === "composition")!.digest;
  assert(sealedDigest("composition", comp.salt, JSON.parse(comp.data)) === anchored, "sealed composition matches anchored digest");

  // second life
  const r = await repurpose(issued.tarId, "diell", { model: "Diell Home 60 (second-life storage)", ratedCapacityKWh: 60, application: "Residential solar storage", sohPct: 86.9 });
  const vOld = await verifyPassport(issued.tarId);
  const vNew = await verifyPassport(r.newPassport.tarId);
  assert(vOld.ok && vOld.chain?.transferred && vOld.chain.successor === r.newPassport.tarId, "original frozen on-chain with successor link");
  assert(vNew.ok && vNew.latest?.links.predecessor === issued.tarId, "new passport verifies and points to predecessor");
  let frozen = false;
  try { await addEvent(issued.tarId, "autotest-pr", "SOH_TEST", { sohPct: 80 }); } catch { frozen = true; }
  assert(frozen, "frozen original refuses further updates");

  await addEvent(r.newPassport.tarId, "rikthim", "RECYCLED", { recovered: { lithium_kg: 6.2, nickel_kg: 36.5, cobalt_kg: 4.6 } });
  const vEnd = await verifyPassport(r.newPassport.tarId);
  assert(vEnd.ok && vEnd.latest?.status === "recycled", "second-life passport closed as recycled and verifies");
  console.log("\nALL CHECKS PASSED");
})().catch((e) => { console.error(e); process.exit(1); });
