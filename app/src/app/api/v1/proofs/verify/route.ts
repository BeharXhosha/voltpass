import { NextResponse } from "next/server";
import { handle } from "@/server/http";
import { verifySelectiveDisclosure } from "@/server/clients";

export const dynamic = "force-dynamic";

/** Verifies a selective-disclosure proof against the Merkle root anchored in the passport. Public. */
export const POST = handle(async (req) => NextResponse.json(await verifySelectiveDisclosure(await req.json())));
