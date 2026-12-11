import { NextResponse } from "next/server";
import { handle } from "@/server/http";
import { chain } from "@/server/clients";
import { config } from "@/server/config";
import { knownContracts } from "@/server/passports";
import { anchorHints } from "@/server/db";

export const dynamic = "force-dynamic";

/** Latest DCAPv2 anchoring events across all TAR contracts on the chain. */
export const GET = handle(async () => {
  const l = await chain.ledger({ fromBlock: config.chainFromBlock, addresses: knownContracts(), hints: anchorHints() });
  return NextResponse.json({ network: config.chainName, ...l, records: l.records.slice(0, 200) });
});
