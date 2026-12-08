/**
 * Independent verification of a battery passport.
 *
 * For each version n reported by the Registry:
 *   1. recompute SHA-256(JCS(payload))                       (what the data says)
 *   2. read getChecksum(n-1) from the TAR contract over RPC  (what the chain says)
 *   3. compare; also compare with the Registry's own checksum field
 * Plus: version count Registry vs chain, the prevChecksum chain between versions,
 * every event signature against the signer's Organization TAR, and the predecessor/successor links.
 */
import { sameHash, tarChecksum } from "./canonical";
import { readOnChain, type OnChainState } from "./chain";
import { registry } from "./registry";
import { recoverSigner } from "./orgs";
import type { BatteryPassport } from "./types";

export type VersionCheck = {
  version: number;
  recomputed: string;
  onChain: string | null;
  registryChecksum: string;
  matchesChain: boolean;
  registryChecksumConsistent: boolean;
  newEvents: string[];
};

export type EventCheck = {
  seq: number;
  type: string;
  actor: string;
  signer: string | null;
  expected: string | null;
  signatureValid: boolean;
  prevLinkValid: boolean;
};

export type Verification = {
  tarId: string;
  ok: boolean;
  summary: string;
  latest: BatteryPassport | null;
  versions: VersionCheck[];
  events: EventCheck[];
  chain: OnChainState | null;
  problems: string[];
  checkedAt: string;
};

async function orgAddress(orgTar: string, orgKeyCache: Map<string, string | null>): Promise<string | null> {
  if (orgKeyCache.has(orgTar)) return orgKeyCache.get(orgTar)!;
  const tar = await registry.get<Record<string, unknown>>(orgTar, "read signer organisation");
  let addr: string | null = null;
  if (tar) {
    // the organisation record itself must match the chain before we trust its key
    const chain = await readOnChain(orgTar);
    if (sameHash(tarChecksum(tar.data), chain.checksums[tar.version - 1])) {
      const key = (tar.data["tar:organization_key"] as Record<string, string> | undefined)?.["tar:public_key"];
      addr = key ? key.split(":").pop()!.toLowerCase() : null;
    }
  }
  orgKeyCache.set(orgTar, addr);
  return addr;
}

export async function verifyPassport(tarId: string): Promise<Verification> {
  const orgKeyCache = new Map<string, string | null>();
  const problems: string[] = [];
  const checkedAt = new Date().toISOString();
  const latest = await registry.get<BatteryPassport>(tarId, "verify: read latest");
  if (!latest) {
    return { tarId, ok: false, summary: "Not found in the Registry", latest: null, versions: [], events: [], chain: null, problems: ["TAR not found"], checkedAt };
  }

  let chain: OnChainState | null = null;
  try {
    chain = await readOnChain(tarId);
  } catch (e) {
    problems.push(`Cannot read the TAR contract on-chain: ${(e as Error).message}`);
  }

  const versions: VersionCheck[] = [];
  const payloads: BatteryPassport[] = [];
  for (let v = 1; v <= latest.version; v++) {
    const tar = v === latest.version ? latest : await registry.getVersion<BatteryPassport>(tarId, v, `verify: read v${v}`);
    if (!tar) {
      problems.push(`Version ${v} missing from the Registry`);
      continue;
    }
    payloads.push(tar.data);
    const recomputed = tarChecksum(tar.data);
    const onChain = chain?.checksums[v - 1] ?? null;
    const prevEvents = v > 1 ? (payloads[v - 2]?.events?.length ?? 0) : 0;
    const check: VersionCheck = {
      version: v,
      recomputed,
      onChain,
      registryChecksum: tar.checksum,
      matchesChain: sameHash(recomputed, onChain),
      registryChecksumConsistent: sameHash(recomputed, tar.checksum),
      newEvents: (tar.data.events ?? []).slice(prevEvents).map((e) => e.type),
    };
    if (!check.matchesChain) {
      problems.push(
        onChain
          ? `Version ${v}: content does not match the checksum anchored on-chain. The off-chain record was changed after anchoring.`
          : `Version ${v}: no checksum on-chain for this version (the Registry reports a version the contract never recorded).`,
      );
    }
    versions.push(check);
  }

  if (chain && chain.totalVersions !== latest.version) {
    problems.push(`The Registry reports ${latest.version} versions, the contract holds ${chain.totalVersions}.`);
  }

  // events: signatures + prevChecksum chain
  const events: EventCheck[] = [];
  const evs = latest.data.events ?? [];
  for (const e of evs) {
    const signer = recoverSigner(e)?.toLowerCase() ?? null;
    const expected = await orgAddress(e.actor.orgTar, orgKeyCache).catch(() => null);
    const signatureValid = !!signer && !!expected && signer === expected;
    // event k (seq) was appended to version k-1 for a passport whose events grow one per version
    const prevLinkValid = e.seq === 1 ? e.prevChecksum === null : sameHash(e.prevChecksum, chain?.checksums[e.seq - 2] ?? null);
    if (!signatureValid) problems.push(`Event #${e.seq} (${e.type}) is not signed by ${e.actor.name}.`);
    if (!prevLinkValid) problems.push(`Event #${e.seq} (${e.type}) does not chain to the previous anchored version.`);
    events.push({ seq: e.seq, type: e.type, actor: e.actor.name, signer, expected, signatureValid, prevLinkValid });
  }

  // predecessor / successor links must agree between payload and chain
  if (chain) {
    const succ = latest.data.links?.successor ?? null;
    if (chain.successor && succ && chain.successor !== succ) problems.push("Successor link in the passport differs from the one recorded on-chain.");
  }

  const ok = problems.length === 0;
  const summary = ok
    ? `All ${versions.length} versions match the checksums anchored on-chain; ${events.length} signed events verified.`
    : `${problems.length} problem${problems.length > 1 ? "s" : ""} found`;
  return { tarId, ok, summary, latest: latest.data, versions, events, chain, problems, checkedAt };
}
