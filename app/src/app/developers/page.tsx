import Link from "next/link";
import { config } from "@/server/config";

export const metadata = { title: "API · VoltPass" };

const ENDPOINTS: [string, string, string, string][] = [
  ["GET", "/passports?q={vin|serial|tar}", "public", "Find a passport (searches the Compellio Registry, so it also finds passports from other issuers)"],
  ["GET", "/passports/{tarId}", "public", "Latest passport version, as stored in the Registry"],
  ["GET", "/passports/{tarId}/verify", "public", "Full independent verification against the TAR contract"],
  ["GET", "/passports/{tarId}/chain", "public", "On-chain history: tx, block, time and gas of every anchored version"],
  ["GET", "/ledger", "public", "Latest anchoring transactions across all TAR contracts"],
  ["GET", "/passports/{tarId}/certificate", "public", "Battery Health Certificate (JSON) for a SoH test, ?version=n"],
  ["POST", "/certificates/verify", "public", "Verify a certificate: signature, Registry record, on-chain checksum"],
  ["POST", "/passports", "manufacturer", "PREPARE issuing a passport"],
  ["POST", "/passports/{tarId}/events", "by role", "PREPARE a lifecycle event (SOH_TEST, REPAIR, INSTALLED, OWNERSHIP_TRANSFER, IMPORTED, EXPORTED, RECYCLED)"],
  ["POST", "/passports/{tarId}/repurpose", "repurposer", "PREPARE a second-life passport (commit returns a second draft that closes the original)"],
  ["POST", "/ops/{opId}/commit", "org", "COMMIT: send the signature over request.payload; the server verifies it and anchors"],
  ["GET", "/passports/{tarId}/sealed/{section}", "by role", "Open a sealed section (Annex XIII access levels), with its salt"],
  ["POST", "/evidence", "org", "Upload a test report or certificate; returns its SHA-256 reference"],
  ["GET", "/evidence/{sha256}", "public", "Download an evidence file"],
  ["GET", "/me", "org", "Your organisation and published signing keys"],
  ["POST", "/me/keys", "org", "Register a signing key (proof of possession)"],
  ["DELETE", "/me/keys/{address}", "org", "Revoke a signing key"],
];

const SAMPLE = `import { Wallet } from "ethers";

const API = "${config.publicUrl}/api/v1";
const headers = { "content-type": "application/json", authorization: "Bearer " + process.env.VOLTPASS_API_KEY };
const key = new Wallet(process.env.SIGNING_KEY);        // registered once via POST /me/keys
const tarId = encodeURIComponent("urn:tar:eip155.31337:0x…");

// 1. PREPARE: the server validates role + schema and returns the exact payload to sign
const prep = await fetch(\`\${API}/passports/\${tarId}/events\`, { method: "POST", headers,
  body: JSON.stringify({ type: "SOH_TEST", data: { sohPct: 86.1, remainingKWh: 66.3, cycles: 702,
    method: "OBD BMS read-out", reportRef: "BENCH-2-0412" } }) }).then(r => r.json());

// 2. SIGN locally (EIP-191). The key never leaves your system.
const signature = await key.signMessage(prep.request.payload);

// 3. COMMIT: anchored as a new TAR version in the Compellio Registry
const done = await fetch(\`\${API}/ops/\${prep.opId}/commit\`, { method: "POST", headers,
  body: JSON.stringify({ signature }) }).then(r => r.json());
console.log(done); // { done: true, tarId, version }`;

export default function Developers() {
  return (
    <div className="space-y-6">
      <div>
        <p className="label">Integrations</p>
        <h1 className="h1">VoltPass API v1</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          Workshop diagnostic benches, dealer sites and recycler ERPs write to battery passports through this API. Reading and verification are
          public. Writes are two-step so the server never holds your keys: <b>PREPARE</b> returns a draft and the exact payload,
          your system <b>signs</b> it with a key published in your Organization TAR, then <b>COMMIT</b>s the signature.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <a className="btn" href="/api/v1/openapi.json">OpenAPI 3 spec</a>
          <Link className="btn-ghost" href="/account">Create an API key</Link>
          <a className="btn-ghost" href={config.publicRegistryUrl + "/swagger"} target="_blank">Compellio Registry Swagger</a>
        </div>
      </div>
      <section className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-slate-500"><tr><th className="py-2">Method</th><th>Path (under /api/v1)</th><th>Who</th><th>What</th></tr></thead>
          <tbody>
            {ENDPOINTS.map(([m, path, who, what]) => (
              <tr key={m + path} className="border-t border-slate-100 align-top">
                <td className="mono py-2 font-semibold">{m}</td>
                <td className="mono pr-3">{path}</td>
                <td className="whitespace-nowrap pr-3 text-xs text-slate-500">{who}</td>
                <td>{what}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="card space-y-2">
        <h2 className="h2">Record a State-of-Health test from a diagnostic bench</h2>
        <pre className="overflow-x-auto rounded-lg bg-ink p-4 text-xs text-slate-100">{SAMPLE}</pre>
      </section>
      <section className="card space-y-2 text-sm">
        <h2 className="h2">Verify without trusting VoltPass</h2>
        <p>
          Verification needs only the Registry and a chain RPC. The CLI in this repository does exactly what the web page does:
        </p>
        <pre className="overflow-x-auto rounded-lg bg-ink p-4 text-xs text-slate-100">npx tsx cli/voltpass.ts verify &quot;urn:tar:eip155.31337:0x…&quot; --registry http://localhost:6060/api/v1 --rpc http://localhost:8545</pre>
      </section>
    </div>
  );
}
