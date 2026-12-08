import { NextResponse } from "next/server";
import { authenticate } from "./auth";
import { OpError } from "./ops";
import { RegistryError } from "@/core/registry";
import type { OrgAccount } from "./orgs";

/** Wraps a route handler: JSON errors with proper status codes. */
export function handle<A extends unknown[]>(fn: (req: Request, ...rest: A) => Promise<Response>) {
  return async (req: Request, ...rest: A): Promise<Response> => {
    try {
      return await fn(req, ...rest);
    } catch (e) {
      const err = e as Error;
      const status = e instanceof OpError ? e.status : e instanceof RegistryError ? 502 : 400;
      return NextResponse.json({ error: err.message }, { status });
    }
  };
}

export function requireOrg(req: Request): OrgAccount {
  const org = authenticate(req);
  if (!org) throw new OpError("Authentication required: sign in, or send Authorization: Bearer <API key>", 401);
  return org;
}

export async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new OpError("Request body must be JSON");
  }
}

export const tarParam = (raw: string) => decodeURIComponent(raw);
