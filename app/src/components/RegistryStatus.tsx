import { config } from "@/server/config";
import { chain } from "@/server/clients";

async function registryUp() {
  try {
    const r = await fetch(config.registryUrl.replace(/\/api\/v1$/, "") + "/swagger/index.html", { cache: "no-store", signal: AbortSignal.timeout(1500) });
    return r.ok;
  } catch {
    return false;
  }
}

export async function RegistryStatus() {
  const [reg, ch] = await Promise.all([registryUp(), chain.reachable()]);
  const dot = (ok: boolean) => <span className={`inline-block h-2 w-2 rounded-full ${ok ? "bg-volt" : "bg-alarm"}`} />;
  return (
    <div className="hidden items-center gap-3 text-xs text-slate-500 2xl:flex" title={`${config.registryUrl} · ${config.chainRpcUrl}`}>
      <span className="flex items-center gap-1">{dot(reg)} Registry API</span>
      <span className="flex items-center gap-1">{dot(ch)} Chain</span>
    </div>
  );
}
