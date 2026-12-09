/**
 * Direct access to the DCAPv2 TAR contracts the Registry deploys.
 * Verification never trusts the Registry's own `checksum` field: it asks the contract.
 */
import { Contract, Interface, JsonRpcProvider, Wallet } from "ethers";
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

/** Events emitted by the DCAPv2 contract (topic0 = keccak of the signature). */
export const DCAP_EVENTS = new Interface([
  "event Updated(uint256 indexed version, string checksum)",
  "event Transferred(string successor)",
]);

/** One on-chain record of a TAR contract: a version anchored, or the contract frozen with a successor. */
export type ChainRecord = {
  kind: "version" | "transfer";
  /** 1-based Registry version (contract index + 1) */
  version?: number;
  checksum?: string;
  successor?: string;
  txHash: string;
  blockNumber: number;
  timestamp: number;
  gasUsed: number;
  from: string;
  contract: string;
};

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

  type RawLog = { address: string; topics: readonly string[]; data: string; transactionHash: string; blockNumber: number };
  const blockTime = new Map<number, number>();
  async function enrich(logs: readonly RawLog[]): Promise<ChainRecord[]> {
    const pr = getProvider();
    const out: ChainRecord[] = [];
    const receipts = await Promise.all(logs.map((l) => pr.getTransactionReceipt(l.transactionHash)));
    for (const [i, l] of logs.entries()) {
      const parsed = DCAP_EVENTS.parseLog({ topics: [...l.topics], data: l.data });
      if (!parsed) continue;
      if (!blockTime.has(l.blockNumber)) blockTime.set(l.blockNumber, (await pr.getBlock(l.blockNumber))?.timestamp ?? 0);
      const base = { txHash: l.transactionHash, blockNumber: l.blockNumber, timestamp: blockTime.get(l.blockNumber)!, gasUsed: Number(receipts[i]?.gasUsed ?? 0), from: receipts[i]?.from ?? "", contract: l.address };
      if (parsed.name === "Updated") out.push({ kind: "version", version: Number(parsed.args[0]) + 1, checksum: String(parsed.args[1]).toLowerCase(), ...base });
      else out.push({ kind: "transfer", successor: String(parsed.args[0]), ...base });
    }
    return out;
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

    /**
     * Reads the contract's own event log: which transaction anchored each version, in which block, when,
     * by which wallet, and at what gas cost. Independent of the Registry: only the chain RPC is used.
     */
    async history(tarId: string, fromBlock = 0): Promise<ChainRecord[]> {
      const { address } = parseTarId(tarId);
      const logs = await timed("eth_getLogs(Updated|Transferred)", tarId, () => getProvider().getLogs({ address, fromBlock, toBlock: "latest" }));
      return enrich(logs);
    },

    /** Latest anchoring events across every TAR contract on this chain (a live ledger of the network). */
    async ledger(span = 5000): Promise<{ chainId: number; latestBlock: number; records: ChainRecord[] }> {
      const pr = getProvider();
      const started = Date.now();
      const [latestBlock, net] = await Promise.all([pr.getBlockNumber(), pr.getNetwork()]);
      const topics = [[DCAP_EVENTS.getEvent("Updated")!.topicHash, DCAP_EVENTS.getEvent("Transferred")!.topicHash]];
      const logs = await pr.getLogs({ fromBlock: Math.max(0, latestBlock - span), toBlock: "latest", topics });
      log({ target: "chain", method: "eth_call", path: `eth_getLogs(all DCAPv2 events, last ${span} blocks)`, status: 200, ms: Date.now() - started });
      return { chainId: Number(net.chainId), latestBlock, records: (await enrich(logs)).reverse() };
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
