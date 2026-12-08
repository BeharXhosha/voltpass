import canonicalize from "canonicalize";
import { createHash, randomBytes } from "node:crypto";

/** RFC 8785 JSON Canonicalization Scheme. */
export function jcs(value: unknown): string {
  const out = canonicalize(value);
  if (out === undefined) throw new Error("Value cannot be canonicalised");
  return out;
}

/** 0x-prefixed lowercase SHA-256 of a UTF-8 string. */
export function sha256Hex(text: string): string {
  return "0x" + createHash("sha256").update(text, "utf8").digest("hex");
}

/** The TAR checksum as the Registry and the TAR contract define it: SHA-256(JCS(payload)). */
export function tarChecksum(payload: unknown): string {
  return sha256Hex(jcs(payload));
}

export function sameHash(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  return a.toLowerCase().replace(/^0x/, "") === b.toLowerCase().replace(/^0x/, "");
}

export function newSalt(): string {
  return randomBytes(16).toString("hex");
}

/**
 * Digest of a sealed (access-restricted) passport section.
 * Only this digest is anchored; the section and its salt are disclosed to authorised readers,
 * who recompute the digest and compare it with the anchored one.
 */
export function sealedDigest(section: string, salt: string, data: unknown): string {
  return sha256Hex(jcs({ data, salt, section }));
}
