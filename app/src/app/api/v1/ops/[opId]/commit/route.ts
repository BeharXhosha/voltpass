import { NextResponse } from "next/server";
import { body, handle, requireOrg } from "@/server/http";
import { commit } from "@/server/ops";

export const dynamic = "force-dynamic";

/** COMMIT a prepared operation with the client's signature over `request.payload`. May return `next` (a second draft to sign). */
export const POST = handle(async (req, { params }: { params: Promise<{ opId: string }> }) => {
  const org = requireOrg(req);
  const b = await body<{ signature: string }>(req);
  return NextResponse.json(await commit(org, (await params).opId, String(b.signature ?? "")));
});
