import { NextResponse } from "next/server";
import { handle, tarParam } from "@/server/http";
import { verifyPassport } from "@/server/clients";

export const dynamic = "force-dynamic";

/** Full independent verification: every version against its TAR contract, signatures, schema, hash chain. */
export const GET = handle(async (_req, { params }: { params: Promise<{ id: string }> }) => {
  const v = await verifyPassport(tarParam((await params).id));
  return NextResponse.json(v, { status: v.latest ? 200 : 404 });
});
