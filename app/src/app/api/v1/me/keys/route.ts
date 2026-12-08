import { NextResponse } from "next/server";
import { body, handle, requireOrg } from "@/server/http";
import { registerDeviceKey } from "@/server/orgs";

export const dynamic = "force-dynamic";

/** Registers a signing key created on the caller's device (proof of possession required). Anchors a new Organization TAR version. */
export const POST = handle(async (req) => {
  const org = requireOrg(req);
  const b = await body<{ address: string; label: string; timestamp: string; proof: string }>(req);
  const keys = await registerDeviceKey(org.id, b);
  return NextResponse.json({ keys }, { status: 201 });
});
