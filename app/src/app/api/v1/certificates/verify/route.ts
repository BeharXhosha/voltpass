import { NextResponse } from "next/server";
import { handle } from "@/server/http";
import { verifyHealthCertificate } from "@/server/clients";

export const dynamic = "force-dynamic";

/** Verifies a Battery Health Certificate against the Compellio Registry and the TAR contract. Public. */
export const POST = handle(async (req) => {
  const cert = await req.json();
  return NextResponse.json(await verifyHealthCertificate(cert));
});
