/**
 * Selective disclosure for sealed passport sections (Annex XIII "legitimate interest" / "authorities" data).
 *
 * Each field of a sealed section becomes a Merkle leaf with its own salt, and only the root is anchored
 * in the passport (and so on-chain through the TAR checksum). An authorised holder can later prove ONE
 * field (e.g. the cobalt mass to a buyer, or one dismantling step to a workshop) with a short proof,
 * without revealing any other field. Per-field salts stop anyone from guessing values from leaf hashes.
 *
 *   leaf  = SHA-256(0x00 ‖ JCS({section, key, value, salt_k}))      salt_k = SHA-256(sectionSalt ‖ ":" ‖ key)
 *   node  = SHA-256(0x01 ‖ left ‖ right)                              (domain separation: no leaf/node confusion)
 *   order = keys sorted (objects) or by index (arrays); an odd node is carried up unchanged
 */
import { concat, getBytes } from "ethers";
import { jcs, sameHash, sha256Bytes, sha256Hex } from "./canonical";

export type MerkleStep = { hash: string; side: "L" | "R" };
export type FieldProof = { section: string; key: string; value: unknown; salt: string; index: number; siblings: MerkleStep[] };

const LEAF = new Uint8Array([0]);
const NODE = new Uint8Array([1]);

export function fieldsOf(data: unknown): [string, unknown][] {
  if (Array.isArray(data)) return data.map((v, i) => [String(i), v]);
  if (data && typeof data === "object") return Object.entries(data as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return [["value", data]];
}

export const fieldSalt = (sectionSalt: string, key: string) => sha256Hex(`${sectionSalt}:${key}`);

export function leafHash(section: string, key: string, value: unknown, salt: string): string {
  return sha256Bytes(getBytes(concat([LEAF, new TextEncoder().encode(jcs({ key, salt, section, value }))])));
}

const nodeHash = (l: string, r: string) => sha256Bytes(getBytes(concat([NODE, getBytes(l), getBytes(r)])));

function levels(leaves: string[]): string[][] {
  const out = [leaves];
  while (out[out.length - 1].length > 1) {
    const cur = out[out.length - 1];
    const next: string[] = [];
    for (let i = 0; i < cur.length; i += 2) next.push(i + 1 < cur.length ? nodeHash(cur[i], cur[i + 1]) : cur[i]);
    out.push(next);
  }
  return out;
}

function leavesFor(section: string, sectionSalt: string, data: unknown) {
  const f = fieldsOf(data);
  return { fields: f, leaves: f.map(([k, v]) => leafHash(section, k, v, fieldSalt(sectionSalt, k))) };
}

export function merkleRoot(section: string, sectionSalt: string, data: unknown): { root: string; fields: number } {
  const { leaves } = leavesFor(section, sectionSalt, data);
  if (!leaves.length) return { root: sha256Hex(""), fields: 0 };
  const lv = levels(leaves);
  return { root: lv[lv.length - 1][0], fields: leaves.length };
}

export function merkleProof(section: string, sectionSalt: string, data: unknown, key: string): FieldProof {
  const { fields, leaves } = leavesFor(section, sectionSalt, data);
  const index = fields.findIndex(([k]) => k === key);
  if (index < 0) throw new Error(`No field "${key}" in ${section}`);
  const siblings: MerkleStep[] = [];
  let i = index;
  for (const level of levels(leaves).slice(0, -1)) {
    const sib = i % 2 === 0 ? i + 1 : i - 1;
    if (sib < level.length) siblings.push({ hash: level[sib], side: i % 2 === 0 ? "R" : "L" });
    i = Math.floor(i / 2);
  }
  return { section, key, value: fields[index][1], salt: fieldSalt(sectionSalt, key), index, siblings };
}

/** Recomputes the root from one disclosed field and its sibling path. */
export function rootFromProof(p: FieldProof): string {
  let h = leafHash(p.section, p.key, p.value, p.salt);
  for (const s of p.siblings) h = s.side === "R" ? nodeHash(h, s.hash) : nodeHash(s.hash, h);
  return h;
}

export const verifyFieldProof = (p: FieldProof, root: string) => sameHash(rootFromProof(p), root);
