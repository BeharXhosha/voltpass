import { NextResponse } from "next/server";
import { registry } from "@/server/clients";

export const dynamic = "force-dynamic";

/** Proxies GET /api/v1/TAR/{id} so the raw TAR is reachable even when the Registry is only on the internal network. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tar = await registry.get(decodeURIComponent(id), "raw TAR view");
  return tar ? NextResponse.json(tar) : NextResponse.json({ error: "not found" }, { status: 404 });
}
