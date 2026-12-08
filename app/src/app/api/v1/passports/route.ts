import { NextResponse } from "next/server";
import { body, handle, requireOrg } from "@/server/http";
import { listPassports } from "@/server/passports";
import { prepareIssue } from "@/server/ops";
import { resolvePassport } from "@/server/resolve";

export const dynamic = "force-dynamic";

/** GET ?q=<VIN|serial|TAR id> → matching passport, else the index of passports issued through this node. */
export const GET = handle(async (req) => {
  const q = new URL(req.url).searchParams.get("q");
  if (q) {
    const tarId = await resolvePassport({ q });
    return tarId ? NextResponse.json({ tarId }) : NextResponse.json({ error: "No passport found" }, { status: 404 });
  }
  return NextResponse.json(listPassports().map((p) => ({ passportId: p.passport_id, tarId: p.tar_id, serial: p.serial, model: p.model, vin: p.vin })));
});

/** PREPARE a new passport (manufacturer). Returns the ISSUED event draft to sign; then POST /ops/{opId}/commit. */
export const POST = handle(async (req) => {
  const org = requireOrg(req);
  const b = await body<{ input: unknown }>(req);
  return NextResponse.json(await prepareIssue(org, b.input), { status: 201 });
});
