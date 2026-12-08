import { NextResponse } from "next/server";
import { body, handle, requireOrg, tarParam } from "@/server/http";
import { prepareRepurpose } from "@/server/ops";

export const dynamic = "force-dynamic";

/** PREPARE a second life { model, ratedCapacityKWh, application }. Two signatures: the commit returns `next`. */
export const POST = handle(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const org = requireOrg(req);
  const b = await body<{ model: string; ratedCapacityKWh: number; application: string }>(req);
  return NextResponse.json(await prepareRepurpose(org, tarParam((await params).id), { model: String(b.model), ratedCapacityKWh: Number(b.ratedCapacityKWh), application: String(b.application) }), { status: 201 });
});
