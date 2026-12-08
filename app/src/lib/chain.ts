/**
 * Direct, read-mostly access to the DCAPv2 TAR contracts the Registry deploys.
 * Verification never trusts the Registry's own `checksum` field: it asks the contract.
 */
import { Contract, JsonRpcProvider, Wallet } from "ethers";
import { config } from "./config";
import { logCall } from "./db";

const ABI = [
  "function getChecksum(uint256 version) view returns (bytes32)",
  "function totalVersions() view returns (uint256)",
  "function hasChecksum(bytes32 checksum) view returns (bool)",
  "function owner() view returns (address)",
  "function predecessor() view returns (string)",
  "function successor() view returns (string)",
  "function isTransferred() view returns (bool)",
  "function replace(string successorId)",
];

let provider: JsonRpcProvider | null = null;
function getProvider() {
  if (!provider) provider = new JsonRpcProvider(config.chainRpcUrl, undefined, { staticNetwork: true });
  return provider;
}

/** urn:tar:eip155.<chainId>:<address> → { chainId, address } */
export function parseTarId(tarId: string): { chainId: number; address: string } {
  const m = /^urn:tar:eip155\.(\d+):(0x)?([0-9a-fA-F]{40})$/.exec(tarId);
  if (!m) throw new Error(`Not a TAR id: ${tarId}`);
  return { chainId: Number(m[1]), address: "0x" + m[3] };
}

function contract(tarId: string, withSigner = false) {
  const { address } = parseTarId(tarId);
  const runner = withSigner ? new Wallet(config.registryWalletKey, getProvider()) : getProvider();
  return new Contract(address, ABI, runner);
}

async function timed<T>(fn: string, tarId: string, run: () => Promise<T>): Promise<T> {
  const started = Date.now();
  try {
    const out = await run();
    logCall({ target: "chain", method: "eth_call", path: `${fn} @ ${parseTarId(tarId).address}`, status: 200, ms: Date.now() - started });
    return out;
  } catch (e) {
    logCall({ target: "chain", method: "eth_call", path: `${fn} @ ${parseTarId(tarId).address}`, status: 500, ms: Date.now() - started, note: (e as Error).message.slice(0, 120) });
    throw e;
  }
}

export type OnChainState = {
  address: string;
  chainId: number;
  owner: string;
  totalVersions: number;
  /** index i holds the checksum of Registry version i+1 */
  checksums: string[];
  predecessor: string;
  successor: string;
  transferred: boolean;
};

export async function readOnChain(tarId: string): Promise<OnChainState> {
  const c = contract(tarId);
  const { address, chainId } = parseTarId(tarId);
  const [total, owner, predecessor, successor, transferred] = await timed("totalVersions/owner/predecessor/successor", tarId, () =>
    Promise.all([
      c.totalVersions() as Promise<bigint>,
      c.owner() as Promise<string>,
      c.predecessor() as Promise<string>,
      c.successor() as Promise<string>,
      c.isTransferred() as Promise<boolean>,
    ]),
  );
  const n = Number(total);
  const checksums = await timed(`getChecksum(0..${n - 1})`, tarId, () =>
    Promise.all(Array.from({ length: n }, (_, i) => c.getChecksum(i) as Promise<string>)),
  );
  return { address, chainId, owner, totalVersions: n, checksums, predecessor, successor, transferred };
}

/**
 * DCAPv2.replace(successorId): links a TAR to its successor and freezes it on-chain
 * (any further push reverts with AssetTransferred). Used when a battery is repurposed
 * and gets a new passport linked to the original (Battery Regulation Art. 77(6)).
 */
export async function linkSuccessor(tarId: string, successorTarId: string): Promise<string> {
  const c = contract(tarId, true);
  const started = Date.now();
  const tx = await c.replace(successorTarId);
  const receipt = await tx.wait();
  logCall({ target: "chain", method: "tx", path: `replace(successor) @ ${parseTarId(tarId).address}`, status: 200, ms: Date.now() - started, note: receipt?.hash });
  return receipt?.hash ?? tx.hash;
}

export async function chainReachable(): Promise<boolean> {
  try {
    await getProvider().getBlockNumber();
    return true;
  } catch {
    return false;
  }
}
