import { NextResponse } from "next/server";
import { handle, requireOrg } from "@/server/http";
import { keysOf } from "@/server/orgs";

export const dynamic = "force-dynamic";

/** The authenticated organisation, its Organization TAR and its published signing keys. */
export const GET = handle(async (req) => {
  const org = requireOrg(req);
  return NextResponse.json({ id: org.id, name: org.name, role: org.role, country: org.country, tarId: org.tar_id, keys: keysOf(org) });
});
