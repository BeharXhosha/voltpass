import { registry } from "./clients";
import { isTarId } from "@/core/chain";
import type { BatteryPassport } from "@/core/types";

/** Resolves ?id= (TAR id) or ?q= (TAR id, VIN or serial, via POST /TAR/find) to a TAR id. */
export async function resolvePassport(sp: { id?: string; q?: string }): Promise<string | undefined> {
  if (sp.id) return decodeURIComponent(sp.id);
  const q = sp.q?.trim();
  if (!q) return undefined;
  if (isTarId(q)) return q;
  const hits = await registry.find<BatteryPassport>(q, `find passport by "${q}"`);
  // prefer the live (non-frozen) passport when several match
  const passports = hits.filter((h) => h.data?.["@type"] === "BatteryPassport");
  passports.sort((a, b) => Number(a.data.status === "original") - Number(b.data.status === "original"));
  return passports.find((p) => p.data.status === "original")?.id ?? passports[0]?.id;
}
