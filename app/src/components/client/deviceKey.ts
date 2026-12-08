"use client";
/**
 * The organisation's signing key for THIS browser. Generated locally, kept in localStorage, never sent
 * anywhere: only its address and a proof-of-possession signature go to the server, which publishes the
 * address as a new version of the Organization TAR.
 */
import { Wallet } from "ethers";

const storeKey = (orgId: string) => `voltpass.key.${orgId}`;

export function loadDeviceKey(orgId: string): Wallet | null {
  if (typeof window === "undefined") return null;
  const pk = window.localStorage.getItem(storeKey(orgId));
  try {
    return pk ? new Wallet(pk) : null;
  } catch {
    return null;
  }
}

/** Must match deviceRegistrationMessage() on the server. */
export function registrationMessage(orgId: string, address: string, timestamp: string) {
  return `VoltPass signing key registration\norganisation: ${orgId}\nkey: ${address.toLowerCase()}\ntime: ${timestamp}`;
}

export async function createDeviceKey(orgId: string, label: string): Promise<Wallet> {
  const existing = loadDeviceKey(orgId);
  const w = existing ?? (Wallet.createRandom() as unknown as Wallet);
  if (!existing) window.localStorage.setItem(storeKey(orgId), w.privateKey);
  const timestamp = new Date().toISOString();
  const proof = await w.signMessage(registrationMessage(orgId, w.address, timestamp));
  const r = await fetch("/api/v1/me/keys", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ address: w.address, label, timestamp, proof }),
  });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `HTTP ${r.status}`);
  return w;
}

export function forgetDeviceKey(orgId: string) {
  window.localStorage.removeItem(storeKey(orgId));
}

export function deviceLabel() {
  const ua = navigator.userAgent;
  const os = /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "macOS" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Linux/.test(ua) ? "Linux" : "device";
  const br = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "browser";
  return `${br} on ${os}`;
}
