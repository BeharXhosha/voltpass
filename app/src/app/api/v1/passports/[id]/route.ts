import { NextResponse } from "next/server";
import { handle, tarParam } from "@/server/http";
import { registry } from "@/server/clients";

export const dynamic = "force-dynamic";

/** Latest version of a passport, straight from the Compellio Registry (GET /api/v1/TAR/{id}). Use /verify to check it. */
export const GET = handle(async (_req, { params }: { params: Promise<{ id: string }> }) => {
  const tar = await registry.get(tarParam((await params).id), "API read passport");
  return tar ? NextResponse.json(tar) : NextResponse.json({ error: "not found" }, { status: 404 });
});
