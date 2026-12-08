"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { addEvent, issuePassport, repurpose, getPassportRow } from "@/lib/passport";
import { ensureOrgs } from "@/lib/orgs";
import { DEMO_BATTERY, restoreAll, seedDemo, tamperLatest } from "@/lib/demo";
import { getDb } from "@/lib/db";
import type { EventType } from "@/lib/types";

const num = (f: FormData, k: string) => Number(String(f.get(k) ?? "").replace(",", "."));
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const passportUrl = (tarId: string) => `/p/${encodeURIComponent(tarId)}`;

function fail(path: string, e: unknown): never {
  if (e && typeof e === "object" && "digest" in e && String((e as { digest: string }).digest).startsWith("NEXT_REDIRECT")) throw e;
  redirect(`${path}${path.includes("?") ? "&" : "?"}error=${encodeURIComponent((e as Error).message ?? String(e))}`);
}

export async function seedDemoAction() {
  let tarId: string;
  try {
    tarId = (await seedDemo()).tarId;
  } catch (e) {
    fail("/", e);
  }
  revalidatePath("/");
  redirect(passportUrl(tarId));
}

export async function setupAction() {
  try {
    await ensureOrgs();
  } catch (e) {
    fail("/", e);
  }
  revalidatePath("/");
  redirect("/?ok=Profiles+and+organisations+registered");
}

export async function issueAction(f: FormData) {
  let tarId: string;
  try {
    await ensureOrgs();
    const res = await issuePassport("cellforge", {
      ...DEMO_BATTERY,
      serial: str(f, "serial"),
      model: str(f, "model"),
      category: str(f, "category") as "EV" | "LMT" | "INDUSTRIAL",
      chemistry: str(f, "chemistry"),
      ratedCapacityKWh: num(f, "capacity"),
      weightKg: num(f, "weight"),
      manufacturingPlace: str(f, "place"),
      carbonKgCO2ePerKWh: num(f, "carbon"),
      recycledContent: { cobaltPct: num(f, "rcCo"), lithiumPct: num(f, "rcLi"), nickelPct: num(f, "rcNi"), leadPct: 0 },
    });
    tarId = res.tarId;
  } catch (e) {
    fail("/manufacturer", e);
  }
  redirect(passportUrl(tarId) + "?just=issued");
}

export async function eventAction(f: FormData) {
  const tarId = str(f, "tarId");
  const type = str(f, "type") as EventType;
  const org = str(f, "org");
  const back = `/service?id=${encodeURIComponent(tarId)}`;
  try {
    const data: Record<string, unknown> = {};
    if (type === "SOH_TEST") {
      const cap = num(f, "ratedKWh");
      const soh = num(f, "sohPct");
      data.sohPct = soh;
      data.remainingKWh = Math.round((cap * soh) / 10) / 10;
      data.cycles = num(f, "cycles");
      data.odometerKm = num(f, "odometerKm");
      data.method = str(f, "method");
      data.reportRef = str(f, "reportRef");
    } else if (type === "IMPORTED") {
      data.origin = str(f, "origin");
      data.declaration = str(f, "declaration");
      data.vin = str(f, "vin");
    } else if (type === "INSTALLED") {
      data.vin = str(f, "vin");
      data.make = str(f, "make");
      data.vehicleModel = str(f, "vehicleModel");
    } else if (type === "REPAIR") {
      data.work = str(f, "work");
      data.partsReplaced = str(f, "parts");
    }
    await addEvent(tarId, org, type, data);
  } catch (e) {
    fail(back, e);
  }
  redirect(passportUrl(tarId) + `?just=${type}`);
}

export async function listingAction(f: FormData) {
  const tarId = str(f, "tarId");
  const row = getPassportRow(tarId);
  if (!row) fail("/market", new Error("Unknown passport"));
  getDb()
    .prepare("INSERT INTO listings (passport_id, dealer, title, price_eur, claimed_soh, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .run(row.passport_id, str(f, "dealer"), str(f, "title"), num(f, "price"), num(f, "claim"), new Date().toISOString());
  revalidatePath("/market");
  redirect("/market");
}

export async function repurposeAction(f: FormData) {
  const tarId = str(f, "tarId");
  let newTar: string;
  try {
    const r = await repurpose(tarId, "diell", {
      model: str(f, "model"),
      ratedCapacityKWh: num(f, "capacity"),
      application: str(f, "application"),
      sohPct: num(f, "soh"),
    });
    newTar = r.newPassport.tarId;
  } catch (e) {
    fail(`/second-life?id=${encodeURIComponent(tarId)}`, e);
  }
  redirect(passportUrl(newTar) + "?just=repurposed");
}

export async function recycleAction(f: FormData) {
  const tarId = str(f, "tarId");
  try {
    await addEvent(tarId, "rikthim", "RECYCLED", {
      process: str(f, "process"),
      recovered: { lithium_kg: num(f, "li"), nickel_kg: num(f, "ni"), cobalt_kg: num(f, "co"), copper_kg: num(f, "cu") },
    });
  } catch (e) {
    fail(`/recycler?id=${encodeURIComponent(tarId)}`, e);
  }
  redirect(passportUrl(tarId) + "?just=RECYCLED");
}

export async function tamperAction(f: FormData) {
  const tarId = str(f, "tarId");
  try {
    tamperLatest(tarId, num(f, "fake") || 96);
  } catch (e) {
    fail("/console", e);
  }
  redirect(passportUrl(tarId));
}

export async function restoreAction() {
  const n = restoreAll();
  redirect(`/console?ok=${encodeURIComponent(`Restored ${n} tampered record(s)`)}`);
}
