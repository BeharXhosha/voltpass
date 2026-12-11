import { createChainClient } from "@/core/chain";
import { createRegistryClient } from "@/core/registry";
import { verifyPassport as coreVerify } from "@/core/verify";
import { config } from "./config";
import { anchorHints, logCall, recordAnchorBlock } from "./db";

/** Server-side Registry and chain clients; every call is written to the API log (Trust console). */
const baseChain = createChainClient({ rpcUrl: config.chainRpcUrl, log: logCall, ownerKey: config.registryWalletKey });
const baseRegistry = createRegistryClient({ baseUrl: config.registryUrl, log: logCall });

async function hinted<T extends { id: string }>(tarId: string | null, p: Promise<T>): Promise<T> {
  const r = await p;
  try { recordAnchorBlock(tarId ?? r.id, await baseChain.blockNumber()); } catch { /* hint only */ }
  return r;
}

export const registry: typeof baseRegistry = {
  ...baseRegistry,
  create: (data, note) => hinted(null, baseRegistry.create(data, note)),
  update: (id, data, note) => hinted(id, baseRegistry.update(id, data, note)),
};
export const chain: typeof baseChain = {
  ...baseChain,
  linkSuccessor: async (tarId, succ) => (await hinted(tarId, baseChain.linkSuccessor(tarId, succ).then((h) => ({ id: tarId, h })))).h,
  history: (tarId, fromBlock = config.chainFromBlock, hints = anchorHints(tarId)) => baseChain.history(tarId, fromBlock, hints),
};

export const verifyPassport = (tarId: string) => coreVerify(tarId, { registry, chain });

/** Health certificate for the SoH test anchored in `version` (default: the latest test). */
export async function certificateFor(tarId: string, version?: number) {
  const { buildCertificate } = await import("@/core/certificate");
  const latest = await registry.get<import("@/core/types").BatteryPassport>(tarId, "certificate: read passport");
  if (!latest) throw new Error("Passport not found");
  const tests = latest.data.events.filter((e) => e.type === "SOH_TEST");
  const n = version ?? tests.at(-1)?.seq;
  if (!n) throw new Error("This passport has no State-of-Health test yet");
  const st = await chain.read(tarId);
  const checksum = st.checksums[n - 1];
  if (!checksum) throw new Error(`Version ${n} is not anchored on-chain`);
  return buildCertificate(latest.data, tarId, n, checksum);
}

export const verifyHealthCertificate = async (cert: import("@/core/certificate").HealthCertificate) =>
  (await import("@/core/certificate")).verifyCertificate(cert, { registry, chain });

export const verifySelectiveDisclosure = async (p: import("@/core/disclosure").DisclosureProof) =>
  (await import("@/core/disclosure")).verifyDisclosure(p, { registry, chain });
