import { config } from "@/lib/config";
import { listPassports } from "@/lib/passport";
import { profileIds } from "@/lib/profiles";
import { listOrgs } from "@/lib/orgs";
import { tamperAvailable } from "@/lib/demo";
import { restoreAction, tamperAction } from "../actions";
import { ApiLog } from "@/components/ApiLog";
import { Flash } from "@/components/Flash";
import { short } from "@/components/Badge";

export const dynamic = "force-dynamic";

export default async function Console({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const passports = listPassports();
  const profiles = profileIds();
  const orgs = listOrgs();
  const canTamper = tamperAvailable();
  return (
    <div className="space-y-6">
      <Flash error={sp.error} ok={sp.ok} />
      <div>
        <p className="label">For judges and auditors</p>
        <h1 className="h1">Trust console</h1>
        <p className="mt-1 text-sm text-slate-600">Every call VoltPass makes to the Compellio Registry API and to the TAR contracts, live.</p>
      </div>

      <div className="grid gap-6 md:grid-cols-[1fr_360px]">
        <ApiLog />
        <div className="space-y-6">
          <section className="card space-y-3">
            <h2 className="h2">🧪 Tamper lab</h2>
            <p className="text-sm text-slate-600">
              Simulates an insider with write access to the Registry server: it rewrites the latest State of Health directly in the Registry&apos;s
              off-chain JSON store. Nothing on-chain changes, which is exactly why every reader catches it.
            </p>
            {canTamper ? (
              <>
                <form action={tamperAction} className="space-y-2">
                  <select name="tarId" className="input">
                    {passports.map((p) => <option key={p.tar_id} value={p.tar_id}>{p.passport_id} · {p.model}</option>)}
                  </select>
                  <div className="flex gap-2">
                    <input name="fake" defaultValue="96" className="input w-24" />
                    <button className="btn-danger flex-1">Rewrite SoH in the Registry store</button>
                  </div>
                </form>
                <form action={restoreAction}><button className="btn-ghost w-full">Restore original records</button></form>
              </>
            ) : (
              <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
                Set <span className="mono">REGISTRY_DATA_DIR</span> to the Registry&apos;s data volume to enable this (the Docker Compose setup does it for you).
              </p>
            )}
          </section>
          <section className="card space-y-2 text-xs">
            <h2 className="h2">Setup</h2>
            <p>Registry API: <span className="mono">{config.registryUrl}</span> (<a className="text-blue-700" href={config.registryUrl.replace(/\/api\/v1$/, "") + "/swagger"} target="_blank">Swagger</a>)</p>
            <p>Chain RPC: <span className="mono">{config.chainRpcUrl}</span></p>
            <p>Root schema profile: <span className="mono">{profiles.root ? short(profiles.root) : "—"}</span></p>
            <p>Battery Passport profile: <span className="mono">{profiles.battery ? short(profiles.battery) : "—"}</span></p>
            <p className="pt-2 font-medium">Organisation TARs (hold each signer&apos;s public key)</p>
            <ul className="space-y-1">
              {orgs.map((o) => (
                <li key={o.id}>{o.name} · <span className="mono text-slate-500">{o.tar_id ? short(o.tar_id, 16, 6) : "—"}</span></li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
