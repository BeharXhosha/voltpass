"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Wallet } from "ethers";
import { createDeviceKey, deviceLabel, loadDeviceKey } from "./deviceKey";

/** State of this browser's key for an organisation: missing, present but not registered, or registered. */
export function useDeviceKey(orgId: string, registered: string[]) {
  const router = useRouter();
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = () => setWallet(loadDeviceKey(orgId));
    load();
    setReady(true);
    // other forms on the page (or other tabs) may register the key
    window.addEventListener("voltpass-key", load);
    window.addEventListener("storage", load);
    return () => {
      window.removeEventListener("voltpass-key", load);
      window.removeEventListener("storage", load);
    };
  }, [orgId]);

  const isRegistered = !!wallet && registered.map((a) => a.toLowerCase()).includes(wallet.address.toLowerCase());

  const register = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      setWallet(await createDeviceKey(orgId, deviceLabel()));
      window.dispatchEvent(new Event("voltpass-key"));
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [orgId, router]);

  return { wallet, ready, isRegistered, register, busy, error };
}
