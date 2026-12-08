import { NextResponse } from "next/server";
import { mayOpen, sealedSectionsFor } from "@/lib/passport";

/** Discloses a sealed section (data + salt) to a role allowed by the access policy. PoC: role is self-declared. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const passport = u.searchParams.get("passport") ?? "";
  const section = u.searchParams.get("section") ?? "";
  const role = u.searchParams.get("role") ?? "public";
  const row = sealedSectionsFor(passport).find((s) => s.section === section);
  if (!row) return NextResponse.json({ error: "Section not found" }, { status: 404 });
  if (!mayOpen(role, row.audience)) {
    return NextResponse.json({ error: `Restricted to ${row.audience}. The public can only see that this section exists and has not changed.` }, { status: 403 });
  }
  return NextResponse.json({ section, salt: row.salt, data: JSON.parse(row.data) });
}
