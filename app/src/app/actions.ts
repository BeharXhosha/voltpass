"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ensureOrgs } from "@/server/orgs";
import { restoreAll, seedCategories, seedDemo, tamperLatest } from "@/server/demo";
import { getDb } from "@/server/db";
import { getPassportRow } from "@/server/passports";
import { config } from "@/server/config";

const num = (f: FormData, k: string) => Number(String(f.get(k) ?? "").replace(",", "."));
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const passportUrl = (tarId: string) => `/p/${encodeURIComponent(tarId)}`;

function fail(path: string, e: unknown): never {
  if (e && typeof e === "object" && "digest" in e && String((e as { digest: string }).digest).startsWith("NEXT_REDIRECT")) throw e;
  redirect(`${path}${path.includes("?") ? "&" : "?"}error=${encodeURIComponent((e as Error).message ?? String(e))}`);
}

function demoOnly() {
  if (!config.demoMode) throw new Error("Disabled outside demo mode");
}

/** Demo seed: the server plays six organisations' clients, each signing with its own key. */
export async function seedDemoAction() {
  let tarId: string;
  try {
    demoOnly();
    tarId = (await seedDemo()).tarId;
  } catch (e) {
    fail("/", e);
  }
  revalidatePath("/");
  redirect(passportUrl(tarId));
}

/** Adds an e-bike (LMT) and an industrial storage battery: the other two Art. 77 categories. */
export async function seedCategoriesAction() {
  let tarId: string;
  try {
    demoOnly();
    tarId = (await seedCategories()).bike.tarId;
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

/** Dealer listings are marketplace data, not passport data: they are never anchored. */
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

export async function tamperAction(f: FormData) {
  const tarId = str(f, "tarId");
  try {
    demoOnly();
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
