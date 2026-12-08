import { registry } from "./registry";
import type { BatteryPassport } from "./types";

/** Resolves ?id= (TAR id) or ?q= (VIN / serial, via POST /TAR/find) to a TAR id. */
export async function resolvePassport(sp: { id?: string; q?: string }): Promise<string | undefined> {
  if (sp.id) return decodeURIComponent(sp.id);
  if (sp.q) {
    const hits = await registry.find<BatteryPassport>(sp.q.trim(), `find passport by "${sp.q.trim()}"`);
    const passports = hits.filter((h) => (h.data as BatteryPassport)?.["@type"] === "BatteryPassport");
    return passports[0]?.id;
  }
  return undefined;
}
