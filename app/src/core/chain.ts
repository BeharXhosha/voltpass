/**
 * Direct access to the DCAPv2 TAR contracts the Registry deploys.
 * Verification never trusts the Registry's own `checksum` field: it asks the contract.
 */
import { Contract, JsonRpcProvider, Wallet } from "ethers";
import type { CallLogger } from "./registry";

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

/** urn:tar:eip155.<chainId>:<address> → { chainId, address } */
export function parseTarId(tarId: string): { chainId: number; address: string } {
  const m = /^urn:tar:eip155\.(\d+):(0x)?([0-9a-fA-F]{40})$/.exec(tarId);
  if (!m) throw new Error(`Not a TAR id: ${tarId}`);
  return { chainId: Number(m[1]), address: "0x" + m[3] };
}

export function isTarId(s: string) {
  return /^urn:tar:eip155\.\d+:(0x)?[0-9a-fA-F]{40}$/.test(s);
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

export type ChainClient = ReturnType<typeof createChainClient>;

export function createChainClient(opts: { rpcUrl: string; log?: CallLogger; ownerKey?: string }) {
  const log = opts.log ?? (() => {});
  let provider: JsonRpcProvider | null = null;
  const getProvider = () => (provider ??= new JsonRpcProvider(opts.rpcUrl, undefined, { staticNetwork: true }));

  const contract = (tarId: string, withSigner = false) => {
    const { address } = parseTarId(tarId);
    if (withSigner && !opts.ownerKey) throw new Error("No owner key configured for contract writes");
    const runner = withSigner ? new Wallet(opts.ownerKey!, getProvider()) : getProvider();
    return new Contract(address, ABI, runner);
  };

  async function timed<T>(fn: string, tarId: string, run: () => Promise<T>): Promise<T> {
    const started = Date.now();
    const path = `${fn} @ ${parseTarId(tarId).address}`;
    try {
      const out = await run();
      log({ target: "chain", method: "eth_call", path, status: 200, ms: Date.now() - started });
      return out;
    } catch (e) {
      log({ target: "chain", method: "eth_call", path, status: 500, ms: Date.now() - started, note: (e as Error).message.slice(0, 120) });
      throw e;
    }
  }

  return {
    rpcUrl: opts.rpcUrl,

    async read(tarId: string): Promise<OnChainState> {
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
    },

    /**
     * DCAPv2.replace(successorId): links a TAR to its successor and freezes it on-chain
     * (any further push reverts with AssetTransferred). Only the contract owner (the Registry wallet) may call it.
     */
    async linkSuccessor(tarId: string, successorTarId: string): Promise<string> {
      const c = contract(tarId, true);
      const started = Date.now();
      const tx = await c.replace(successorTarId);
      const receipt = await tx.wait();
      log({ target: "chain", method: "tx", path: `replace(successor) @ ${parseTarId(tarId).address}`, status: 200, ms: Date.now() - started, note: receipt?.hash });
      return receipt?.hash ?? tx.hash;
    },

    async reachable(): Promise<boolean> {
      try {
        await getProvider().getBlockNumber();
        return true;
      } catch {
        return false;
      }
    },
  };
}
