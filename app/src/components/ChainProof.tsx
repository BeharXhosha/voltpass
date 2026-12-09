import type { ChainRecord } from "@/core/chain";
import type { VersionCheck } from "@/core/verify";
import { short } from "@/components/Badge";
import { TxLink, fmtGas, fmtTime } from "@/components/TxLink";
import { config } from "@/server/config";

/**
 * Per-version proof table: the fingerprint recomputed from the Registry data, the one stored in the
 * contract, and the transaction that anchored it (read from the contract's own Updated events).
 */
export function ChainProof({ versions, history, address, chainId, owner }: { versions: VersionCheck[]; history: ChainRecord[] | null; address?: string; chainId?: number; owner?: string }) {
  const tx = new Map(history?.filter((h) => h.kind === "version").map((h) => [h.version!, h]) ?? []);
  const transfer = history?.find((h) => h.kind === "transfer");
  const deploy = tx.get(1);
  const totalGas = history?.reduce((a, h) => a + h.gasUsed, 0) ?? 0;
  return (
    <div className="space-y-3 text-xs">
      <div className="grid gap-2 sm:grid-cols-4">
        <Stat k="Network" v={`${config.chainName} · id ${chainId ?? "?"}`} />
        <Stat k="TAR contract (DCAPv2)" v={address ? short(address, 10, 6) : "?"} mono />
        <Stat k="Deployed in" v={deploy ? `block ${deploy.blockNumber}` : "—"} sub={deploy ? fmtTime(deploy.timestamp) : undefined} />
        <Stat k="Gas used, all versions" v={history ? fmtGas(totalGas) : "—"} sub={owner ? `owner ${short(owner, 8, 4)}` : undefined} />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px]">
          <thead className="text-left uppercase text-slate-500">
            <tr><th className="py-1">v</th><th>SHA-256(JCS(data)) now</th><th>getChecksum(v-1)</th><th>Anchoring tx</th><th>Block</th><th>Gas</th><th /></tr>
          </thead>
          <tbody className="font-mono">
            {versions.map((x) => {
              const h = tx.get(x.version);
              return (
                <tr key={x.version} className="border-t border-slate-100">
                  <td className="py-1.5">{x.version}</td>
                  <td className={x.matchesChain ? "" : "text-red-700"}>{short(x.recomputed, 10, 6)}</td>
                  <td>{x.onChain ? short(x.onChain, 10, 6) : "— none —"}</td>
                  <td>{h ? <TxLink hash={h.txHash} /> : "—"}</td>
                  <td>{h ? h.blockNumber : "—"}</td>
                  <td>{h ? fmtGas(h.gasUsed) : "—"}{x.version === 1 && h ? <span className="text-slate-400"> (deploy)</span> : null}</td>
                  <td>{x.matchesChain ? "✔" : "✖"}</td>
                </tr>
              );
            })}
            {transfer && (
              <tr className="border-t border-slate-100 bg-slate-50">
                <td className="py-1.5">🔒</td>
                <td colSpan={2} className="font-sans">replace() · frozen, successor {short(transfer.successor ?? "", 18, 6)}</td>
                <td><TxLink hash={transfer.txHash} /></td>
                <td>{transfer.blockNumber}</td>
                <td>{fmtGas(transfer.gasUsed)}</td>
                <td />
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="text-slate-500">Transactions are read from the contract&apos;s own <span className="mono">Updated(version, checksum)</span> and <span className="mono">Transferred(successor)</span> events over JSON-RPC, without asking the Registry or VoltPass.</p>
    </div>
  );
}

function Stat({ k, v, sub, mono }: { k: string; v: string; sub?: string; mono?: boolean }) {
  return (
    <div className="rounded-lg bg-slate-50 p-2.5">
      <p className="text-[10px] uppercase tracking-wide text-slate-500">{k}</p>
      <p className={`font-semibold ${mono ? "mono" : ""}`}>{v}</p>
      {sub && <p className="text-[10px] text-slate-500">{sub}</p>}
    </div>
  );
}
