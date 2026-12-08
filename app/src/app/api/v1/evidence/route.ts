import { NextResponse } from "next/server";
import { handle, requireOrg } from "@/server/http";
import { storeEvidence } from "@/server/passports";
import { OpError } from "@/server/ops";

export const dynamic = "force-dynamic";

/** Upload an evidence file (multipart field "file", max 10 MB). Returns the Evidence object to include in an event. */
export const POST = handle(async (req) => {
  const org = requireOrg(req);
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new OpError('Send the file as multipart field "file"');
  if (file.size > 10_000_000) throw new OpError("File too large (max 10 MB)");
  const ev = storeEvidence(org.id, file.name, file.type || "application/octet-stream", new Uint8Array(await file.arrayBuffer()));
  return NextResponse.json(ev, { status: 201 });
});
