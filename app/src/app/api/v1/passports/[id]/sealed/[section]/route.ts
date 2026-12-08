import { NextResponse } from "next/server";
import { handle, tarParam } from "@/server/http";
import { authenticate } from "@/server/auth";
import { getPassportRow, mayOpen, sealedSectionsFor } from "@/server/passports";

export const dynamic = "force-dynamic";

/** Discloses a sealed section (data + salt) to organisations whose role may read it (Annex XIII access levels). */
export const GET = handle(async (req, { params }: { params: Promise<{ id: string; section: string }> }) => {
  const { id, section } = await params;
  const row = getPassportRow(tarParam(id));
  const s = row && sealedSectionsFor(row.passport_id).find((x) => x.section === section);
  if (!s) return NextResponse.json({ error: "Section not found" }, { status: 404 });
  const org = authenticate(req);
  if (!mayOpen(org?.role, s.audience)) {
    return NextResponse.json(
      { error: org ? `A ${org.role} may not open data for ${s.audience}.` : `Restricted to ${s.audience}. Sign in as an authorised organisation. The public can only see that this section exists and has not changed.` },
      { status: org ? 403 : 401 },
    );
  }
  return NextResponse.json({ section, audience: s.audience, salt: s.salt, data: JSON.parse(s.data), disclosedTo: org!.name });
});
