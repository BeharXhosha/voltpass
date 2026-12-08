#!/usr/bin/env -S npx tsx
/**
 * VoltPass CLI: verify a battery passport without trusting the VoltPass server.
 * Uses only the Compellio Registry API and a chain RPC (the same core code as the web app).
 *
 *   npx tsx cli/voltpass.ts verify <TAR id | VIN | serial> [--registry URL] [--rpc URL] [--json]
 *   npx tsx cli/voltpass.ts history <TAR id>
 */
import { createRegistryClient } from "../src/core/registry";
import { createChainClient, isTarId } from "../src/core/chain";
import { verifyPassport } from "../src/core/verify";
import type { BatteryPassport } from "../src/core/types";

const args = process.argv.slice(2);
const flag = (n: string, d: string) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : d;
};
const positional = args.filter((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
const [cmd, target] = positional;

const registry = createRegistryClient({ baseUrl: flag("registry", process.env.REGISTRY_URL ?? "http://localhost:6060/api/v1") });
const chain = createChainClient({ rpcUrl: flag("rpc", process.env.CHAIN_RPC_URL ?? "http://localhost:8545") });

const c = { g: (s: string) => `\x1b[32m${s}\x1b[0m`, r: (s: string) => `\x1b[31m${s}\x1b[0m`, d: (s: string) => `\x1b[2m${s}\x1b[0m`, b: (s: string) => `\x1b[1m${s}\x1b[0m` };

async function resolve(t: string): Promise<string> {
  if (isTarId(t)) return t;
  const hits = await registry.find<BatteryPassport>(t);
  const best = hits.find((h) => h.data?.status === "original") ?? hits[0];
  if (!best) throw new Error(`No TAR found in the Registry for "${t}"`);
  return best.id;
}

async function main() {
  if (!cmd || !target || !["verify", "history"].includes(cmd)) {
    console.log("usage: voltpass verify|history <TAR id | VIN | serial> [--registry URL] [--rpc URL] [--json]");
    process.exit(2);
  }
  const tarId = await resolve(target);
  const v = await verifyPassport(tarId, { registry, chain });
  if (args.includes("--json")) {
    console.log(JSON.stringify(v, null, 2));
    process.exit(v.ok ? 0 : 1);
  }
  const p = v.latest;
  console.log(c.b(`\n${p?.battery.model ?? tarId}`));
  console.log(c.d(`${tarId}\n${p?.passportId ?? ""} · status ${p?.status ?? "?"} · contract owner ${v.chain?.owner ?? "?"}`));
  if (p?.stateOfHealth) console.log(`State of Health: ${c.b(p.stateOfHealth.pct + " %")} (${p.stateOfHealth.measuredAt.slice(0, 10)}, ${p.stateOfHealth.by})`);
  console.log("\nversion  event            recomputed       on-chain         ");
  for (const x of v.versions) {
    const mark = x.matchesChain ? c.g("✔") : c.r("✖");
    console.log(`  v${String(x.version).padEnd(5)} ${(x.newEvents.join(",") || "-").padEnd(16)} ${x.recomputed.slice(0, 14)}…  ${(x.onChain ?? "none").slice(0, 14)}…  ${mark}`);
  }
  if (cmd === "history" || v.events.some((e) => !e.signatureValid)) {
    console.log("\nevents");
    for (const e of v.events) {
      console.log(`  #${e.seq} ${e.type.padEnd(15)} ${e.actor.padEnd(34)} ${e.signatureValid ? c.g("signed ✔") : c.r("signature ✖")}`);
    }
  }
  console.log("\n" + (v.ok ? c.g(`✔ TRUSTED: ${v.summary}`) : c.r(`✖ DO NOT TRUST: ${v.summary}`)));
  for (const pr of v.problems) console.log(c.r("  - " + pr));
  process.exit(v.ok ? 0 : 1);
}

main().catch((e) => {
  console.error(c.r(`error: ${(e as Error).message}`));
  process.exit(3);
});
