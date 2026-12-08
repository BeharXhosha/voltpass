/* HTTP API smoke test against a running app: API key auth, prepare → sign → commit, verify, sealed access, OpenAPI.
   Run: DB_PATH=<same db as the app> BASE=http://localhost:3000 npx tsx scripts/api-smoke.ts */
import { Wallet } from "ethers";
import { createApiKey, ensureOrgs } from "../src/server/orgs";
import { listPassports } from "../src/server/passports";
import { seedDemo } from "../src/server/demo";

const BASE = (process.env.BASE ?? "http://localhost:3000") + "/api/v1";
let n = 0;
const ok = (c: unknown, m: string) => { if (!c) { console.error("FAIL:", m); process.exit(1); } n++; console.log("ok  ", m); };

async function call(method: string, path: string, token?: string, body?: unknown) {
  const r = await fetch(BASE + path, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, json: await r.json().catch(() => null) };
}

(async () => {
  await ensureOrgs();
  // an open (not repurposed / recycled) demo passport; seed one if there is none
  let tarId: string | undefined;
  for (const p of listPassports().filter((x) => x.vin)) {
    const t = await call("GET", `/passports/${encodeURIComponent(p.tar_id)}`);
    if (t.json?.data?.status === "original") { tarId = p.tar_id; break; }
  }
  tarId ??= (await seedDemo()).tarId;
  const id = encodeURIComponent(tarId);
  const token = createApiKey("autotest-pr", "api smoke");

  const spec = await call("GET", "/openapi.json");
  ok(spec.status === 200 && spec.json.openapi === "3.0.3" && Object.keys(spec.json.paths).length >= 10, "OpenAPI spec served");

  const found = await call("GET", "/passports?q=XKVP0EV23A0000417");
  ok(found.status === 200 && found.json.tarId, "public search by VIN");

  ok((await call("POST", `/passports/${id}/events`, undefined, { type: "REPAIR", data: { work: "x" } })).status === 401, "write without credentials → 401");
  ok((await call("POST", `/passports/${id}/events`, "vp_bogus", { type: "REPAIR", data: { work: "x" } })).status === 401, "bogus API key → 401");

  const me = await call("GET", "/me", token);
  ok(me.status === 200 && me.json.id === "autotest-pr", "API key identifies the organisation");

  const bench = Wallet.createRandom();
  const ts = new Date().toISOString();
  const msg = `VoltPass signing key registration\norganisation: autotest-pr\nkey: ${bench.address.toLowerCase()}\ntime: ${ts}`;
  const reg = await call("POST", "/me/keys", token, { address: bench.address, label: "bench #2", timestamp: ts, proof: await bench.signMessage(msg) });
  ok(reg.status === 201, "bench registers its own signing key");

  const before = (await call("GET", `/passports/${id}`)).json.version;
  const prep = await call("POST", `/passports/${id}/events`, token, { type: "SOH_TEST", data: { sohPct: 86.1, remainingKWh: 66.3, cycles: 702, method: "OBD BMS read-out", reportRef: "BENCH-2-0412" } });
  ok(prep.status === 201 && typeof prep.json.request.payload === "string", "PREPARE returns the payload to sign");
  const bad = await call("POST", `/ops/${prep.json.opId}/commit`, token, { signature: await Wallet.createRandom().signMessage(prep.json.request.payload) });
  ok(bad.status === 401, "commit signed by a foreign key → 401");
  const done = await call("POST", `/ops/${prep.json.opId}/commit`, token, { signature: await bench.signMessage(prep.json.request.payload) });
  ok(done.status === 200 && done.json.done && done.json.version === before + 1, `COMMIT anchors v${before + 1}`);

  const v = await call("GET", `/passports/${id}/verify`);
  ok(v.json.ok && v.json.latest.stateOfHealth.pct === 86.1, "public verification passes with the new test");

  ok((await call("POST", `/passports/${id}/events`, token, { type: "IMPORTED", data: { origin: "DE", declaration: "x" } })).status === 403, "workshop may not record an import → 403");
  ok((await call("GET", `/passports/${id}/sealed/composition`)).status === 401, "sealed section closed to the public");
  ok((await call("GET", `/passports/${id}/sealed/dueDiligence`, token)).status === 403, "workshop may not open due-diligence (authorities only)");
  const comp = await call("GET", `/passports/${id}/sealed/composition`, token);
  ok(comp.status === 200 && comp.json.salt, "workshop (legitimate interest) opens composition");

  console.log(`\nALL ${n} API CHECKS PASSED`);
})().catch((e) => { console.error(e); process.exit(1); });
