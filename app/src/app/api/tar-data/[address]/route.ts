import { NextResponse } from "next/server";
import { registry } from "@/server/clients";

export const dynamic = "force-dynamic";

/**
 * Target of the TAR contract's dataUri(version): the Registry is started with
 * DCAP__UriPrefix=<this app>/api/tar-data/, so a wallet or explorer that only knows the contract
 * can still fetch the payload.
 */
export async function GET(_: Request, { params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  const chainId = process.env.CHAIN_ID ?? "31337";
  const tar = await registry.get(`urn:tar:eip155.${chainId}:${address}`, "dataUri lookup");
  if (!tar) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json(tar.data);
}
