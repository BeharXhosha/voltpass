import { NextResponse } from "next/server";
import { handle, requireOrg } from "@/server/http";
import { revokeKey } from "@/server/orgs";

export const dynamic = "force-dynamic";

/** Revokes a signing key (anchored as a new Organization TAR version). Events signed before stay valid. */
export const DELETE = handle(async (req, { params }: { params: Promise<{ address: string }> }) => {
  const org = requireOrg(req);
  const keys = await revokeKey(org.id, (await params).address);
  return NextResponse.json({ keys });
});
