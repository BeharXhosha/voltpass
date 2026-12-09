import { NextResponse } from "next/server";
import { handle, tarParam } from "@/server/http";
import { chain } from "@/server/clients";
import { config } from "@/server/config";
import { parseTarId } from "@/core/chain";

export const dynamic = "force-dynamic";

/** The TAR contract's own on-chain history: one record per anchored version (tx, block, time, gas) and the freeze, if any. */
export const GET = handle(async (_req, { params }: { params: Promise<{ id: string }> }) => {
  const tarId = tarParam((await params).id);
  const { address, chainId } = parseTarId(tarId);
  const records = await chain.history(tarId, config.chainFromBlock);
  return NextResponse.json({ tarId, contract: address, chainId, network: config.chainName, records });
});
