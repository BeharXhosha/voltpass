/**
 * Battery Health Certificate: a portable, self-contained proof of one State-of-Health test.
 *
 * It carries the workshop's signed event verbatim plus a pointer to where it was anchored
 * (TAR id, version, contract, checksum). Anyone holding the file (a bank, a buyer, an insurer)
 * can check it with only a Registry endpoint and a chain RPC: no account, no trust in VoltPass.
 *
 * Verification:
 *   1. the human-readable result equals the signed event data          (file not edited)
 *   2. the event signature recovers to the signer named in the file    (EIP-191)
 *   3. Registry version n contains exactly this event                  (was really recorded)
 *   4. SHA-256(JCS(version n)) == getChecksum(n-1) on the TAR contract (was anchored, unchanged)
 *   5. the whole passport verifies, incl. the signer's key in its Organization TAR at that time
 *   + informative: newer tests since, and the passport's current status
 */
import { jcs, sameHash, tarChecksum } from "./canonical";
import type { ChainClient } from "./chain";
import { parseTarId } from "./chain";
import { recoverSigner } from "./events";
import type { RegistryClient } from "./registry";
import type { BatteryPassport, PassportEvent } from "./types";
import { verifyPassport } from "./verify";

export const CERTIFICATE_CONTEXT = "https://voltpass.eu/ns/battery-health-certificate/v1";

export type HealthCertificate = {
  "@context": typeof CERTIFICATE_CONTEXT;
  type: "BatteryHealthCertificate";
  issuedAt: string;
  passport: { tarId: string; passportId: string; model: string; serial: string; category: string; vin: string | null };
  result: Record<string, unknown>;
  issuer: { name: string; orgTar: string; signer: string };
  anchor: { tarVersion: number; checksum: string; chainId: number; contract: string };
  /** the signed lifecycle event, exactly as anchored */
  event: PassportEvent;
};

export type CertificateCheck = { label: string; ok: boolean; detail: string };
export type CertificateVerification = {
  ok: boolean;
  checks: CertificateCheck[];
  newerTests: { sohPct: number; at: string; by: string }[];
  currentStatus: string | null;
};

/** Builds the certificate for the SoH test anchored in `version` (version k holds event k). */
export function buildCertificate(p: BatteryPassport, tarId: string, version: number, onChainChecksum: string): HealthCertificate {
  const event = p.events.find((e) => e.seq === version);
  if (!event || event.type !== "SOH_TEST") throw new Error(`Version ${version} is not a State-of-Health test`);
  const { address, chainId } = parseTarId(tarId);
  return {
    "@context": CERTIFICATE_CONTEXT,
    type: "BatteryHealthCertificate",
    issuedAt: new Date().toISOString(),
    passport: { tarId, passportId: p.passportId, model: p.battery.model, serial: p.battery.serial, category: p.battery.category, vin: p.vehicle?.vin ?? null },
    result: { ...event.data, measuredAt: event.at },
    issuer: { name: event.actor.name, orgTar: event.actor.orgTar, signer: recoverSigner(event) ?? "" },
    anchor: { tarVersion: version, checksum: onChainChecksum.toLowerCase(), chainId, contract: address },
    event,
  };
}

export async function verifyCertificate(cert: HealthCertificate, deps: { registry: RegistryClient; chain: ChainClient }): Promise<CertificateVerification> {
  const checks: CertificateCheck[] = [];
  const add = (label: string, ok: boolean, detail: string) => checks.push({ label, ok, detail });
  const fail = (label: string, detail: string): CertificateVerification => {
    add(label, false, detail);
    return { ok: false, checks, newerTests: [], currentStatus: null };
  };

  if (cert?.type !== "BatteryHealthCertificate" || !cert.event || !cert.anchor || !cert.passport) return fail("Certificate format", "Not a VoltPass Battery Health Certificate");
  const { event, anchor } = cert;
  const n = anchor.tarVersion;

  const { measuredAt, ...shown } = cert.result ?? {};
  const resultMatches = jcs(shown) === jcs(event.data) && measuredAt === event.at;
  add("Result matches the signed record", resultMatches, resultMatches ? "The values printed on the certificate are the ones the workshop signed" : "The certificate's values differ from the signed event: it was edited");

  const signer = recoverSigner(event);
  add("Workshop signature", !!signer && sameHash(signer, cert.issuer.signer), signer ? `EIP-191 signature recovers to ${signer}` : "Signature does not recover");

  let address: string;
  try {
    address = parseTarId(cert.passport.tarId).address;
  } catch {
    return fail("Passport id", "Not a TAR id");
  }
  add("Contract", sameHash(address, anchor.contract), `TAR contract ${address}`);

  const tar = await deps.registry.getVersion<BatteryPassport>(cert.passport.tarId, n, `certificate: read v${n}`).catch(() => null);
  if (!tar) return fail(`Registry version ${n}`, "The Registry has no such version");
  const recorded = tar.data.events?.find((e) => e.seq === event.seq);
  const inRegistry = !!recorded && jcs(recorded) === jcs(event);
  add(`Recorded in Registry version ${n}`, inRegistry, inRegistry ? "Compellio Registry returns this exact signed event in that version" : "The event in the Registry differs from the certificate");

  const st = await deps.chain.read(cert.passport.tarId).catch(() => null);
  const onChain = st?.checksums[n - 1] ?? null;
  const recomputed = tarChecksum(tar.data);
  const anchored = sameHash(recomputed, onChain) && sameHash(onChain, anchor.checksum);
  add("Anchored on-chain, unchanged", anchored, onChain ? `SHA-256(JCS(v${n})) = ${recomputed.slice(0, 18)}…, getChecksum(${n - 1}) = ${onChain.slice(0, 18)}…` : "Cannot read the contract");

  const v = await verifyPassport(cert.passport.tarId, deps);
  const ev = v.events.find((e) => e.seq === event.seq);
  const keyOk = !!ev?.signatureValid;
  add("Signer's key belonged to the workshop", keyOk, keyOk ? `Key listed in ${event.actor.name}'s Organization TAR (verified on-chain) at ${event.at.slice(0, 10)}` : "The key is not in the signer's Organization TAR at that time");
  add("Whole passport verifies", v.ok, v.ok ? v.summary : v.problems[0] ?? "Passport does not verify");

  const newerTests = (v.latest?.events ?? [])
    .filter((e) => e.type === "SOH_TEST" && e.seq > event.seq)
    .map((e) => ({ sohPct: Number(e.data.sohPct), at: e.at, by: e.actor.name }));

  return { ok: checks.every((c) => c.ok), checks, newerTests, currentStatus: v.latest?.status ?? null };
}
