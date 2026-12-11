import Link from "next/link";
import { chain } from "@/server/clients";
import { getDb } from "@/server/db";
import { knownContracts } from "@/server/passports";
import { anchorHints } from "@/server/db";
import { config } from "@/server/config";
import { short } from "@/components/Badge";
import { TxLink, fmtGas, fmtTime } from "@/components/TxLink";

export const dynamic = "force-dynamic";

/** Live view of the chain: every DCAPv2 anchoring transaction, mapped to the passport or organisation it belongs to. */
export default async function LedgerPage() {
  const ledger = await chain.ledger({ fromBlock: config.chainFromBlock, addresses: knownContracts(), hints: anchorHints() }).catch((e) => { console.error("ledger", e); return null; });
  const db = getDb();
  const names = new Map<string, { label: string; href: string; kind: string }>();
  for (const r of db.prepare("SELECT passport_id, tar_id, model FROM passports").all() as { passport_id: string; tar_id: string; model: string }[])
    names.set(r.tar_id.split(":").pop()!.toLowerCase(), { label: r.model, href: `/p/${encodeURIComponent(r.tar_id)}`, kind: "Battery passport" });
  for (const r of db.prepare("SELECT name, tar_id FROM org_accounts WHERE tar_id IS NOT NULL").all() as { name: string; tar_id: string }[])
    names.set(r.tar_id.split(":").pop()!.toLowerCase(), { label: r.name, href: "/console", kind: "Organization TAR" });

  if (!ledger) return <div className="card">The chain at {config.chainRpcUrl} is not reachable.</div>;
  const recs = ledger.records;
  const contracts = new Set(recs.map((r) => r.contract.toLowerCase()));
  const passports = [...contracts].filter((c) => names.get(c)?.kind === "Battery passport").length;
  const deploys = recs.filter((r) => r.kind === "version" && r.version === 1).length;
  const gas = recs.reduce((a, r) => a + r.gasUsed, 0);
  const updates = recs.filter((r) => r.kind === "version" && r.version! > 1);
  const avgUpdate = updates.length ? Math.round(updates.reduce((a, r) => a + r.gasUsed, 0) / updates.length) : 0;

  return (
    <div className="space-y-6">
      <section className="anim-rise rounded-3xl bg-gradient-to-br from-ink to-[#0f2c22] p-8 text-white">
        <p className="text-xs font-semibold uppercase tracking-[.2em] text-green-300">On-chain ledger</p>
        <h1 className="mt-2 text-3xl font-bold md:text-4xl">Every passport version is a transaction you can check</h1>
        <p className="mt-2 max-w-3xl text-white/70">
          Read live from the chain&apos;s JSON-RPC (<span className="mono">eth_getLogs</span> on the DCAPv2 <span className="mono">Updated</span> and <span className="mono">Transferred</span> events). Each battery passport and each organisation is its own TAR smart contract, deployed and updated by the Compellio Registry.
        </p>
        <div className="mt-6 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Big k="Network" v={`id ${ledger.chainId}`} sub={config.chainName} />
          <Big k="Latest block" v={ledger.latestBlock.toLocaleString("en-GB")} />
          <Big k="TAR contracts" v={String(contracts.size)} sub={`${passports} battery passports`} />
          <Big k="Anchoring txs" v={String(recs.length)} sub={`${deploys} deployments`} />
          <Big k="Gas, update" v={fmtGas(avgUpdate)} sub="avg. per new version" />
          <Big k="Gas, total" v={fmtGas(gas)} />
        </div>
      </section>

      <section className="card">
        <h2 className="h2">Latest anchoring transactions</h2>
        <p className="mb-3 text-sm text-slate-500">Newest first. Version 1 of a TAR is the contract deployment; later versions call the contract with the new SHA-256 checksum.</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="text-left text-xs uppercase text-slate-500">
              <tr><th className="py-2">Block</th><th>Time</th><th>TAR</th><th>Event</th><th>Checksum / successor</th><th>Tx</th><th className="text-right">Gas</th></tr>
            </thead>
            <tbody>
              {recs.slice(0, 60).map((r) => {
                const n = names.get(r.contract.toLowerCase());
                return (
                  <tr key={r.txHash + r.contract} className="border-t border-slate-100">
                    <td className="py-2 mono">{r.blockNumber}</td>
                    <td className="text-xs text-slate-500">{fmtTime(r.timestamp).slice(11)}</td>
                    <td>
                      {n ? <Link href={n.href} className="font-medium hover:underline">{n.label}</Link> : <span className="mono text-xs">{short(r.contract, 8, 4)}</span>}
                      <span className="block text-[11px] text-slate-500">{n?.kind ?? "TAR"} · <span className="mono">{short(r.contract, 8, 4)}</span></span>
                    </td>
                    <td>{r.kind === "transfer" ? <span className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-white">🔒 frozen</span> : r.version === 1 ? <span className="rounded bg-green-100 px-1.5 py-0.5 text-xs text-green-800">deploy · v1</span> : <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">v{r.version}</span>}</td>
                    <td className="mono text-xs">{r.kind === "transfer" ? short(r.successor ?? "", 14, 6) : short(r.checksum ?? "", 12, 6)}</td>
                    <td className="text-xs"><TxLink hash={r.txHash} /></td>
                    <td className="text-right mono text-xs">{fmtGas(r.gasUsed)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Big({ k, v, sub }: { k: string; v: string; sub?: string }) {
  return (
    <div className="rounded-2xl bg-white/10 p-4">
      <p className="text-[10px] uppercase tracking-wider text-white/60">{k}</p>
      <p className="mt-1 text-xl font-bold">{v}</p>
      {sub && <p className="text-[11px] text-white/60">{sub}</p>}
    </div>
  );
}
