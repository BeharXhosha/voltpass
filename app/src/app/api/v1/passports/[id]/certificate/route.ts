import { NextResponse } from "next/server";
import { handle, tarParam } from "@/server/http";
import { certificateFor } from "@/server/clients";

export const dynamic = "force-dynamic";

/** Battery Health Certificate (JSON) for the SoH test in ?version=n, default the latest test. */
export const GET = handle(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const v = new URL(req.url).searchParams.get("version");
  const cert = await certificateFor(tarParam((await params).id), v ? Number(v) : undefined);
  return new NextResponse(JSON.stringify(cert, null, 2), {
    headers: { "content-type": "application/json", "content-disposition": `attachment; filename="battery-health-${cert.passport.passportId}-v${cert.anchor.tarVersion}.json"` },
  });
});
