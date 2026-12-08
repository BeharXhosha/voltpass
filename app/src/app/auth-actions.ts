"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { clearSession, currentOrg, setSession } from "@/server/auth";
import { checkPassword, createApiKey, ensureOrgs, findOrg, revokeApiKey, revokeKey } from "@/server/orgs";
import { config } from "@/server/config";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const safeBack = (b: string) => (b.startsWith("/") && !b.startsWith("//") ? b : "/");

export async function loginAction(f: FormData) {
  const back = safeBack(str(f, "back") || "/account");
  if (!findOrg(str(f, "org")) && config.demoMode) await ensureOrgs();
  const org = findOrg(str(f, "org"));
  if (!org || !checkPassword(org, str(f, "password"))) redirect(`/login?error=${encodeURIComponent("Wrong organisation or password")}&back=${encodeURIComponent(back)}`);
  await setSession(org.id);
  redirect(back);
}

/** Demo mode only: one-click sign-in as a demo organisation (the demo password is public anyway). */
export async function demoLoginAction(f: FormData) {
  if (!config.demoMode) redirect("/login");
  if (!findOrg(str(f, "org"))) await ensureOrgs();
  const org = findOrg(str(f, "org"));
  if (!org) redirect("/login?error=Unknown+organisation");
  await setSession(org.id);
  redirect(safeBack(str(f, "back")));
}

export async function logoutAction() {
  await clearSession();
  redirect("/");
}

export async function revokeKeyAction(f: FormData) {
  const org = await currentOrg();
  if (!org) redirect("/login");
  await revokeKey(org.id, str(f, "address"));
  revalidatePath("/account");
  redirect("/account?ok=Key+revoked+(new+Organization+TAR+version+anchored)");
}

export async function createApiKeyAction(_: unknown, f: FormData): Promise<{ token?: string; error?: string }> {
  const org = await currentOrg();
  if (!org) return { error: "Sign in first" };
  const token = createApiKey(org.id, str(f, "label"));
  revalidatePath("/account");
  return { token };
}

export async function revokeApiKeyAction(f: FormData) {
  const org = await currentOrg();
  if (!org) redirect("/login");
  revokeApiKey(org.id, str(f, "id"));
  revalidatePath("/account");
}
