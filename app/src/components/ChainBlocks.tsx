import type { VersionCheck } from "@/core/verify";

const NAMES: Record<string, string> = {
  ISSUED: "Issued", INSTALLED: "Installed", SOH_TEST: "Health test", IMPORTED: "Imported", EXPORTED: "Exported",
  REPAIR: "Repair", OWNERSHIP_TRANSFER: "New owner", REPURPOSED: "Repurposed", REPURPOSED_FROM: "Second life", RECYCLED: "Recycled",
};

/** Every TAR version as a block: fingerprint recomputed now vs. the one stored in the smart contract. */
export function ChainBlocks({ versions }: { versions: VersionCheck[] }) {
  return (
    <div className="flex flex-wrap items-center gap-y-3 pb-1">
      {versions.map((x, i) => (
        <div key={x.version} className="anim-pop flex items-center" style={{ animationDelay: `${150 + i * 180}ms` }}>
          {i > 0 && <div className={`h-0.5 w-3 shrink-0 ${x.matchesChain ? "bg-volt" : "bg-alarm"}`} />}
          <div className={`w-[100px] shrink-0 rounded-xl border-2 p-2.5 ${x.matchesChain ? "border-green-300 bg-white" : "border-red-400 bg-alarm-soft"}`}>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-500">v{x.version}</span>
              <span className={`grid h-5 w-5 place-items-center rounded-full text-[11px] font-bold text-white ${x.matchesChain ? "bg-volt" : "bg-alarm"}`}>{x.matchesChain ? "✓" : "✕"}</span>
            </div>
            <p className="mt-1 truncate text-sm font-semibold">{NAMES[x.newEvents[0]] ?? x.newEvents[0] ?? "—"}</p>
            <p className="mono mt-1 !text-[10px] leading-tight text-slate-500">{x.recomputed.slice(0, 12)}…</p>
            <p className={`mt-0.5 text-[10px] font-medium ${x.matchesChain ? "text-green-700" : "text-red-700"}`}>{x.matchesChain ? "= on-chain" : "≠ on-chain"}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
