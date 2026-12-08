import { NextResponse } from "next/server";
import { body, handle, requireOrg, tarParam } from "@/server/http";
import { prepareEvent } from "@/server/ops";
import type { EventType } from "@/core/types";

export const dynamic = "force-dynamic";

/** PREPARE a lifecycle event { type, data }. Returns the draft to sign; then POST /ops/{opId}/commit. */
export const POST = handle(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const org = requireOrg(req);
  const b = await body<{ type: EventType; data: Record<string, unknown> }>(req);
  return NextResponse.json(await prepareEvent(org, tarParam((await params).id), b.type, b.data ?? {}), { status: 201 });
});
