import { NextResponse } from "next/server";
import { handle, tarParam } from "@/server/http";
import { authenticate } from "@/server/auth";
import { getPassportRow, mayOpen, sealedSectionsFor } from "@/server/passports";
import { merkleProof } from "@/core/merkle";
import type { DisclosureProof } from "@/core/disclosure";

export const dynamic = "force-dynamic";

/**
 * Selective disclosure: an organisation allowed to open the section gets a proof for ONE field
 * (?field=cobalt_kg), which it can pass on to a third party who may not see the rest of the section.
 */
export const GET = handle(async (req, { params }: { params: Promise<{ id: string; section: string }> }) => {
  const { id, section } = await params;
  const tarId = tarParam(id);
  const row = getPassportRow(tarId);
  const s = row && sealedSectionsFor(row.passport_id).find((x) => x.section === section);
  if (!s) return NextResponse.json({ error: "Section not found" }, { status: 404 });
  const org = authenticate(req);
  if (!mayOpen(org?.role, s.audience)) return NextResponse.json({ error: `Restricted to ${s.audience}` }, { status: org ? 403 : 401 });
  const field = new URL(req.url).searchParams.get("field") ?? "";
  const fp = merkleProof(section, s.salt, JSON.parse(s.data), field);
  const { merkleRoot } = await import("@/core/merkle");
  const proof: DisclosureProof = { type: "SelectiveDisclosureProof", tarId, passportId: row!.passport_id, root: merkleRoot(section, s.salt, JSON.parse(s.data)).root, disclosedBy: org!.name, disclosedAt: new Date().toISOString(), ...fp };
  return new NextResponse(JSON.stringify(proof, null, 2), { headers: { "content-type": "application/json", "content-disposition": `attachment; filename="proof-${row!.passport_id}-${section}-${field}.json"` } });
});
