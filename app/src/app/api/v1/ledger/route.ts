import { NextResponse } from "next/server";
import { handle } from "@/server/http";
import { chain } from "@/server/clients";
import { config } from "@/server/config";

export const dynamic = "force-dynamic";

/** Latest DCAPv2 anchoring events across all TAR contracts on the chain. */
export const GET = handle(async () => {
  const l = await chain.ledger();
  return NextResponse.json({ network: config.chainName, ...l, records: l.records.slice(0, 200) });
});
