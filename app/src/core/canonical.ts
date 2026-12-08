/**
 * Canonical JSON and hashing. Browser- and Node-safe (no node:crypto), so the same code
 * runs in the web app, the CLI and the reader's browser.
 */
import canonicalize from "canonicalize";
import { hexlify, randomBytes, sha256, toUtf8Bytes } from "ethers";

/** RFC 8785 JSON Canonicalization Scheme. */
export function jcs(value: unknown): string {
  const out = canonicalize(value);
  if (out === undefined) throw new Error("Value cannot be canonicalised");
  return out;
}

/** 0x-prefixed lowercase SHA-256 of a UTF-8 string. */
export function sha256Hex(text: string): string {
  return sha256(toUtf8Bytes(text));
}

/** SHA-256 of raw bytes (evidence files). */
export function sha256Bytes(bytes: Uint8Array): string {
  return sha256(bytes);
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
  return hexlify(randomBytes(16)).slice(2);
}

/**
 * Digest of a sealed (access-restricted) passport section. Only the digest is anchored; the section
 * and its salt are disclosed to authorised readers, who recompute it.
 */
export function sealedDigest(section: string, salt: string, data: unknown): string {
  return sha256Hex(jcs({ data, salt, section }));
}
