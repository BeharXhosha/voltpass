import fs from "node:fs";
import path from "node:path";
import { config } from "./config";
import { getDb } from "./db";
import { ensureOrgs, getOrg, simulatedWallet } from "./orgs";
import { commit, prepareEvent, prepareIssue, prepareRepurpose, type Committed, type Prepared } from "./ops";
import { signDraft } from "@/core/events";
import type { IssueInput } from "@/core/schema";
import type { EventType } from "@/core/types";

export const DEMO_BATTERY: IssueInput = {
  serial: "CF-P77-2023-000417",
  model: "CellForge P77 (77 kWh EV pack)",
  category: "EV",
  chemistry: "NMC 811 / graphite",
  ratedCapacityKWh: 77,
  nominalVoltageV: 400,
  weightKg: 493,
  expectedLifetimeCycles: 1500,
  manufacturingPlace: "Salzgitter, Germany",
  sourcing: { cellSupplier: "CellForge Cells GmbH (fictional)", cellOriginCountry: "DE", cathodeOriginCountry: "FI" },
  carbonKgCO2ePerKWh: 71,
  recycledContent: { cobaltPct: 16, lithiumPct: 6, nickelPct: 6, leadPct: 0 },
  hazardousSubstances: ["LiPF6 electrolyte", "Cobalt compounds", "Nickel compounds"],
  composition: { lithium_kg: 7.1, nickel_kg: 38.4, cobalt_kg: 4.8, manganese_kg: 4.5, graphite_kg: 52.0, aluminium_kg: 101.2, copper_kg: 29.7, steel_kg: 62.0 },
  dismantling: [
    "Discharge pack to < 5 % SoC and isolate HV connector",
    "Remove top cover (24 × M6 Torx)",
    "Disconnect BMS harness, remove 12 modules (4 × M8 each)",
    "Cells are laser-welded: send modules whole to hydrometallurgy",
  ],
  dueDiligence: { cobaltOrigin: "DRC (Kolwezi) via refiner in Finland", thirdPartyAudit: "RMI RMAP 2025", reportRef: "DD-2025-CF-118" },
};

/**
 * The demo seed plays the client of each organisation: it prepares, signs with that organisation's
 * own (simulated device) key and commits, exactly like the browser or an API integration does.
 */
async function asClient(orgId: string, prepare: () => Promise<Prepared>): Promise<Committed & { done: true }> {
  const wallet = await simulatedWallet(orgId);
  const org = getOrg(orgId);
  let p = await prepare();
  for (;;) {
    const r = await commit(org, p.opId, await signDraft(wallet, p.request.draft));
    if (r.done) return r;
    p = r.next;
  }
}

export const demoIssue = (input: IssueInput, at?: string) => asClient("cellforge", () => prepareIssue(getOrg("cellforge"), input, { at }));
export const demoEvent = (orgId: string, tarId: string, type: EventType, data: Record<string, unknown>) =>
  asClient(orgId, () => prepareEvent(getOrg(orgId), tarId, type, data));
export const demoRepurpose = (tarId: string, spec: { model: string; ratedCapacityKWh: number; application: string }) =>
  asClient("diell", () => prepareRepurpose(getOrg("diell"), tarId, spec));

/** Full demo scenario: one EV battery, born in Germany, tested twice, imported into Kosovo, tested again. */
export async function seedDemo() {
  await ensureOrgs();
  const serial = `CF-P77-2023-${String(Math.floor(Math.random() * 900000) + 100000)}`;
  const issued = await demoIssue({ ...DEMO_BATTERY, serial }, "2023-03-02T07:00:00Z");
  const id = issued.tarId;
  await demoEvent("cellforge", id, "INSTALLED", { at: "2023-04-12T09:00:00Z", vin: "XKVP0EV23A0000417", make: "Arta", vehicleModel: "E-Compact 77" });
  await demoEvent("echeck-muc", id, "SOH_TEST", { at: "2024-05-20T10:30:00Z", sohPct: 97.8, remainingKWh: 75.3, cycles: 180, odometerKm: 32100, socPct: 100, method: "Full discharge capacity test", reportRef: "ECM-24-0577" });
  await demoEvent("echeck-muc", id, "SOH_TEST", { at: "2025-09-03T14:10:00Z", sohPct: 92.4, remainingKWh: 71.1, cycles: 520, odometerKm: 88400, socPct: 100, method: "Full discharge capacity test", reportRef: "ECM-25-1932" });
  await demoEvent("dogana", id, "IMPORTED", { at: "2026-10-14T08:45:00Z", origin: "DE", declaration: "XK-IM-2026-118204", vin: "XKVP0EV23A0000417" });
  await demoEvent("autotest-pr", id, "SOH_TEST", { at: "2026-11-21T11:00:00Z", sohPct: 86.9, remainingKWh: 66.9, cycles: 690, odometerKm: 121350, socPct: 62, method: "OBD BMS read-out + 30-min load test", reportRef: "ATP-26-0091" });

  getDb()
    .prepare("INSERT INTO listings (passport_id, dealer, title, price_eur, claimed_soh, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .run(issued.passportId!, "AutoBazar Fushë Kosovë", "Arta E-Compact 77 · 2023 · 121,000 km · Battery 96 %", 17900, 96, new Date().toISOString());

  return issued;
}

// ---------------------------------------------------------------- tamper lab

function registryIndex(): { id: string; receipt: string; checksum: string; version: number }[] {
  const file = path.join(config.registryDataDir, "TARReceipts.csv");
  return fs
    .readFileSync(file, "utf8")
    .split(/\r?\n/)
    .filter(Boolean)
    .map((l) => l.split(";"))
    .map(([id, receipt, checksum, version]) => ({ id, receipt, checksum, version: Number(version) }));
}

export function tamperAvailable() {
  return !!config.registryDataDir && fs.existsSync(path.join(config.registryDataDir, "TARReceipts.csv"));
}

/**
 * Simulates an insider with write access to the Registry's off-chain storage:
 * rewrites the latest State-of-Health of a passport to `fakePct` directly in the stored JSON.
 */
export function tamperLatest(tarId: string, fakePct = 96) {
  if (!tamperAvailable()) throw new Error("Tamper lab needs REGISTRY_DATA_DIR pointing at the Registry's /data volume.");
  const rows = registryIndex().filter((r) => r.id === tarId);
  const latest = rows.sort((a, b) => b.version - a.version)[0];
  if (!latest) throw new Error("TAR not in the Registry index");
  const file = path.join(config.registryDataDir, `${latest.receipt}.json`);
  const backup = file + ".orig";
  if (!fs.existsSync(backup)) fs.copyFileSync(file, backup);
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  if (data.stateOfHealth) data.stateOfHealth.pct = fakePct;
  const lastSoh = [...(data.events ?? [])].reverse().find((e: { type: string }) => e.type === "SOH_TEST");
  if (lastSoh) lastSoh.data.sohPct = fakePct;
  fs.writeFileSync(file, JSON.stringify(data));
  return { version: latest.version, file: path.basename(file) };
}

export function restoreAll() {
  if (!tamperAvailable()) return 0;
  let n = 0;
  for (const f of fs.readdirSync(config.registryDataDir)) {
    if (f.endsWith(".json.orig")) {
      const full = path.join(config.registryDataDir, f);
      fs.copyFileSync(full, full.replace(/\.orig$/, ""));
      fs.unlinkSync(full);
      n++;
    }
  }
  return n;
}
