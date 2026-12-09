import { config } from "@/server/config";
import { short } from "@/components/Badge";

/** A transaction hash, linked to the block explorer when one is configured (public testnet / mainnet). */
export function TxLink({ hash, head = 10, tail = 6 }: { hash: string; head?: number; tail?: number }) {
  const label = <span className="mono">{short(hash, head, tail)}</span>;
  if (!config.explorerTxUrl) return <span title={hash}>{label}</span>;
  return (
    <a href={config.explorerTxUrl.replace("{hash}", hash)} target="_blank" rel="noreferrer" className="text-volt underline decoration-dotted" title={hash}>
      {label} ↗
    </a>
  );
}

export const fmtGas = (g: number) => (g >= 1e6 ? `${(g / 1e6).toFixed(2)} M` : g >= 1e3 ? `${Math.round(g / 1e3)} k` : String(g));
export const fmtTime = (ts: number) => (ts ? new Date(ts * 1000).toISOString().replace("T", " ").slice(0, 19) + " UTC" : "—");
