/**
 * Authentication: a signed session cookie for people using the portals, and Bearer API keys for
 * integrations (workshop diagnostic tools, dealer sites). Either way the caller is an organisation.
 * Being authenticated only lets an organisation ASK to append an event; the event itself must still
 * carry a signature from one of the organisation's own keys.
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getSetting, setSetting } from "./db";
import { findOrg, orgForApiKey, type OrgAccount } from "./orgs";

const COOKIE = "vp_session";
const TTL_MS = 12 * 3600 * 1000;

function secret(): string {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  let s = getSetting("session.secret");
  if (!s) {
    s = randomBytes(32).toString("hex");
    setSetting("session.secret", s);
  }
  return s;
}

const mac = (v: string) => createHmac("sha256", secret()).update(v).digest("base64url");

export function makeSessionValue(orgId: string): string {
  const v = `${orgId}.${Date.now() + TTL_MS}`;
  return `${v}.${mac(v)}`;
}

function parseSession(value: string | undefined): OrgAccount | undefined {
  if (!value) return undefined;
  const i = value.lastIndexOf(".");
  const v = value.slice(0, i);
  const sig = value.slice(i + 1);
  const expected = mac(v);
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return undefined;
  const [orgId, exp] = v.split(".");
  if (Number(exp) < Date.now()) return undefined;
  return findOrg(orgId);
}

/** Current organisation in a server component / server action. */
export async function currentOrg(): Promise<OrgAccount | undefined> {
  return parseSession((await cookies()).get(COOKIE)?.value);
}

export async function setSession(orgId: string) {
  (await cookies()).set(COOKIE, makeSessionValue(orgId), { httpOnly: true, sameSite: "lax", path: "/", maxAge: TTL_MS / 1000 });
}

export async function clearSession() {
  (await cookies()).delete(COOKIE);
}

/** Organisation behind an API request: Bearer API key, or the session cookie. */
export function authenticate(req: Request): OrgAccount | undefined {
  const auth = req.headers.get("authorization");
  if (auth?.startsWith("Bearer ")) return orgForApiKey(auth.slice(7).trim());
  const cookie = req.headers.get("cookie") ?? "";
  const m = new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`).exec(cookie);
  return parseSession(m ? decodeURIComponent(m[1]) : undefined);
}
