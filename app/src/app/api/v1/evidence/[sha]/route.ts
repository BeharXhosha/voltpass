import { NextResponse } from "next/server";
import { readEvidence } from "@/server/passports";

export const dynamic = "force-dynamic";

/** Downloads an evidence file. Its SHA-256 is the name: anyone can recompute it and compare with the anchored event. */
export async function GET(_req: Request, { params }: { params: Promise<{ sha: string }> }) {
  const f = readEvidence((await params).sha);
  if (!f) return NextResponse.json({ error: "not found" }, { status: 404 });
  return new NextResponse(new Uint8Array(f.bytes), {
    headers: { "content-type": f.mediaType, "content-disposition": `inline; filename="${f.name.replace(/"/g, "")}"`, "cache-control": "public, max-age=31536000, immutable" },
  });
}
