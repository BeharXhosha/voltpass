import Link from "next/link";
import { eventAction } from "../actions";
import { PassportPicker } from "@/components/PassportPicker";
import { Submit } from "@/components/Submit";
import { Flash } from "@/components/Flash";
import { resolvePassport } from "@/lib/resolve";
import { registry } from "@/lib/registry";
import { listOrgs } from "@/lib/orgs";
import type { BatteryPassport } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function Service({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const tarId = await resolvePassport(sp);
  const tar = tarId ? await registry.get<BatteryPassport>(tarId, "load passport for workshop") : null;
  const p = tar?.data;
  const workshops = listOrgs().filter((o) => o.role === "workshop");
  return (
    <div className="space-y-6">
      <Flash error={sp.error} />
      <div>
        <p className="label">Step 2 · certified workshops and customs</p>
        <h1 className="h1">Record what happens to the battery</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          Each record is signed with the organisation&apos;s own key and anchored as a new TAR version (<span className="mono">PUT /api/v1/TAR/{"{id}"}</span>).
          Earlier versions stay readable forever. VoltPass refuses to write on top of a version that no longer matches the chain.
        </p>
      </div>
      <PassportPicker action="/service" selected={tarId} hint="The VIN search uses POST /api/v1/TAR/find on the Registry, so it also finds passports issued by other systems." />
      {sp.q && !tarId && <div className="card text-sm">No passport found in the Registry for “{sp.q}”.</div>}
      {p && tarId && (
        <>
          <div className="card flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-semibold">{p.battery.model}</p>
              <p className="text-sm text-slate-600">{p.passportId} · version {tar.version} · last SoH {p.stateOfHealth ? `${p.stateOfHealth.pct} %` : "—"} · status {p.status}</p>
            </div>
            <Link href={`/p/${encodeURIComponent(tarId)}`} className="btn-ghost">Open passport</Link>
          </div>
          <div className="grid gap-6 md:grid-cols-2">
            <form action={eventAction} className="card space-y-3">
              <h2 className="h2">State-of-Health test</h2>
              <input type="hidden" name="tarId" value={tarId} />
              <input type="hidden" name="type" value="SOH_TEST" />
              <input type="hidden" name="ratedKWh" value={p.battery.ratedCapacityKWh} />
              <Select name="org" label="Workshop" options={workshops.map((w) => [w.id, w.name])} />
              <div className="grid grid-cols-3 gap-2">
                <In name="sohPct" label="SoH %" value="85.8" />
                <In name="cycles" label="Cycles" value="720" />
                <In name="odometerKm" label="Odometer km" value="126000" />
              </div>
              <In name="method" label="Method" value="OBD BMS read-out + 30-min load test" />
              <In name="reportRef" label="Report ref." value="ATP-26-0104" />
              <Submit>Sign & anchor test</Submit>
            </form>
            <div className="space-y-6">
              <form action={eventAction} className="card space-y-3">
                <h2 className="h2">Import into Kosovo</h2>
                <input type="hidden" name="tarId" value={tarId} />
                <input type="hidden" name="type" value="IMPORTED" />
                <input type="hidden" name="org" value="dogana" />
                <div className="grid grid-cols-3 gap-2">
                  <In name="origin" label="Origin" value="DE" />
                  <In name="declaration" label="Declaration" value="XK-IM-2026-120551" />
                  <In name="vin" label="VIN" value={p.vehicle?.vin ?? ""} />
                </div>
                <Submit className="btn-ghost">Sign as Kosovo Customs & anchor</Submit>
              </form>
              <form action={eventAction} className="card space-y-3">
                <h2 className="h2">Repair</h2>
                <input type="hidden" name="tarId" value={tarId} />
                <input type="hidden" name="type" value="REPAIR" />
                <Select name="org" label="Workshop" options={workshops.map((w) => [w.id, w.name])} />
                <In name="work" label="Work done" value="Replaced module 7 (cell imbalance)" />
                <In name="parts" label="Parts" value="Module CF-M12, 1 pc" />
                <Submit className="btn-ghost">Sign & anchor repair</Submit>
              </form>
              {!p.vehicle && (
                <form action={eventAction} className="card space-y-3">
                  <h2 className="h2">Install in vehicle</h2>
                  <input type="hidden" name="tarId" value={tarId} />
                  <input type="hidden" name="type" value="INSTALLED" />
                  <input type="hidden" name="org" value="cellforge" />
                  <div className="grid grid-cols-3 gap-2">
                    <In name="vin" label="VIN" value="XKVP0EV24B0000912" />
                    <In name="make" label="Make" value="Arta" />
                    <In name="vehicleModel" label="Model" value="E-Compact 77" />
                  </div>
                  <Submit className="btn-ghost">Anchor installation</Submit>
                </form>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function In({ name, label, value }: { name: string; label: string; value: string }) {
  return (
    <div>
      <label className="label">{label}</label>
      <input name={name} defaultValue={value} className="input" required />
    </div>
  );
}

function Select({ name, label, options }: { name: string; label: string; options: string[][] }) {
  return (
    <div>
      <label className="label">{label}</label>
      <select name={name} className="input">
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </div>
  );
}
