/**
 * A shareable selective-disclosure proof: one field of a sealed section, its salt and Merkle path,
 * plus the passport it belongs to. Checked against the Merkle root inside the anchored passport.
 */
import type { ChainClient } from "./chain";
import { rootFromProof, type FieldProof } from "./merkle";
import { sameHash } from "./canonical";
import type { RegistryClient } from "./registry";
import { verifyPassport } from "./verify";

export type DisclosureProof = FieldProof & { type: "SelectiveDisclosureProof"; tarId: string; passportId: string; root: string; disclosedBy: string; disclosedAt: string };

export async function verifyDisclosure(p: DisclosureProof, deps: { registry: RegistryClient; chain: ChainClient }) {
  const checks: { label: string; ok: boolean; detail: string }[] = [];
  if (p?.type !== "SelectiveDisclosureProof" || !Array.isArray(p.siblings)) return { ok: false, checks: [{ label: "Proof format", ok: false, detail: "Not a VoltPass selective-disclosure proof" }] };
  const computed = rootFromProof(p);
  checks.push({ label: "Merkle path", ok: sameHash(computed, p.root), detail: `Leaf "${p.key}" + ${p.siblings.length} sibling hashes → root ${computed.slice(0, 18)}…` });
  const v = await verifyPassport(p.tarId, deps);
  const ref = v.latest?.sealed.find((s) => s.section === p.section);
  checks.push({ label: "Root is anchored in the passport", ok: !!ref?.merkleRoot && sameHash(ref.merkleRoot, computed), detail: ref?.merkleRoot ? `Passport ${v.latest?.passportId} commits to root ${ref.merkleRoot.slice(0, 18)}… for "${p.section}" (${ref.fields} fields)` : "This passport has no Merkle root for that section" });
  checks.push({ label: "Passport verifies on-chain", ok: v.ok, detail: v.ok ? v.summary : v.problems[0] ?? "Passport does not verify" });
  return { ok: checks.every((c) => c.ok), checks };
}
