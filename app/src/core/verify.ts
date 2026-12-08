/**
 * Independent verification of a battery passport. Needs only a Registry endpoint and a chain RPC,
 * so it runs the same in the web app, the CLI, or any third party's system.
 *
 * For each version n reported by the Registry:
 *   1. recompute SHA-256(JCS(payload))                       (what the data says)
 *   2. read getChecksum(n-1) from the TAR contract over RPC  (what the chain says)
 *   3. compare; also compare with the Registry's own checksum field
 * Plus: version count Registry vs chain, the prevChecksum chain between versions,
 * every event signature against the keys in the signer's Organization TAR (itself verified on-chain),
 * event schema validity, and predecessor/successor links.
 */
import { sameHash, tarChecksum } from "./canonical";
import type { ChainClient, OnChainState } from "./chain";
import type { RegistryClient } from "./registry";
import { keyAllowed, orgKeys, recoverSigner } from "./events";
import { EventDataSchemas } from "./schema";
import type { BatteryPassport, OrganizationRecord } from "./types";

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
  signatureValid: boolean;
  prevLinkValid: boolean;
  schemaValid: boolean;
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

export async function verifyPassport(tarId: string, deps: { registry: RegistryClient; chain: ChainClient }): Promise<Verification> {
  const { registry, chain: chainClient } = deps;
  const orgCache = new Map<string, OrganizationRecord | null>();
  const problems: string[] = [];
  const checkedAt = new Date().toISOString();

  async function verifiedOrg(orgTar: string): Promise<OrganizationRecord | null> {
    if (orgCache.has(orgTar)) return orgCache.get(orgTar)!;
    let out: OrganizationRecord | null = null;
    const tar = await registry.get<OrganizationRecord>(orgTar, "read signer organisation").catch(() => null);
    if (tar) {
      // the organisation record itself must match the chain before its keys are trusted
      const st = await chainClient.read(orgTar).catch(() => null);
      if (st && sameHash(tarChecksum(tar.data), st.checksums[tar.version - 1]) && st.totalVersions === tar.version) out = tar.data;
    }
    orgCache.set(orgTar, out);
    return out;
  }

  const latest = await registry.get<BatteryPassport>(tarId, "verify: read latest");
  if (!latest) {
    return { tarId, ok: false, summary: "Not found in the Registry", latest: null, versions: [], events: [], chain: null, problems: ["TAR not found"], checkedAt };
  }

  let chain: OnChainState | null = null;
  try {
    chain = await chainClient.read(tarId);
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

  const events: EventCheck[] = [];
  for (const e of latest.data.events ?? []) {
    const signer = recoverSigner(e);
    const org = await verifiedOrg(e.actor.orgTar);
    const signatureValid = !!org && keyAllowed(orgKeys(org), signer, e.at);
    // event k is appended to version k-1: its prevChecksum must be that version's on-chain checksum
    const prevLinkValid = e.seq === 1 ? e.prevChecksum === null : sameHash(e.prevChecksum, chain?.checksums[e.seq - 2] ?? null);
    const schemaValid = EventDataSchemas[e.type]?.safeParse(e.data).success ?? false;
    if (!org) problems.push(`Event #${e.seq} (${e.type}): the signer's organisation record cannot be verified on-chain.`);
    else if (!signatureValid) problems.push(`Event #${e.seq} (${e.type}) is not signed by a key of ${e.actor.name}.`);
    if (!prevLinkValid) problems.push(`Event #${e.seq} (${e.type}) does not chain to the previous anchored version.`);
    if (!schemaValid) problems.push(`Event #${e.seq} (${e.type}) does not follow the Battery Passport profile schema.`);
    events.push({ seq: e.seq, type: e.type, actor: e.actor.name, signer, signatureValid, prevLinkValid, schemaValid });
  }

  if (chain) {
    const succ = latest.data.links?.successor ?? null;
    if (chain.successor && succ && chain.successor !== succ) problems.push("Successor link in the passport differs from the one recorded on-chain.");
  }

  const ok = problems.length === 0;
  const summary = ok
    ? `All ${versions.length} versions match the checksums anchored on-chain; ${events.length} signed events verified`
    : `${problems.length} problem${problems.length > 1 ? "s" : ""} found`;
  return { tarId, ok, summary, latest: latest.data, versions, events, chain, problems, checkedAt };
}
