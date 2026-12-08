import { NextResponse } from "next/server";
import { verifyPassport } from "@/lib/verify";

export const dynamic = "force-dynamic";

/** Machine-readable verification of any battery passport TAR. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = await verifyPassport(decodeURIComponent(id));
  return NextResponse.json(v, { status: v.latest ? 200 : 404 });
}
