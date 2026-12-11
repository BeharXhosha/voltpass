import Link from "next/link";
import { PassportPicker } from "@/components/PassportPicker";
import { Flash } from "@/components/Flash";
import { OrgGate } from "@/components/OrgGate";
import { SignedForm } from "@/components/client/SignedForm";
import { resolvePassport } from "@/server/resolve";
import { registry } from "@/server/clients";
import type { BatteryPassport } from "@/core/types";

export const dynamic = "force-dynamic";

export default async function Service({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const tarId = await resolvePassport(sp);
  const tar = tarId ? await registry.get<BatteryPassport>(tarId, "load passport for workshop") : null;
  const p = tar?.data;
  const back = `/service${tarId ? `?id=${encodeURIComponent(tarId)}` : ""}`;
  const events = tarId ? `/api/v1/passports/${encodeURIComponent(tarId)}/events` : "";
  return (
    <div className="space-y-6">
      <Flash error={sp.error} />
      <div>
        <p className="label">Step 2 · certified workshops and customs</p>
        <h1 className="h1">Record what happens to the battery</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          Each record is signed in your browser with your organisation&apos;s own key and anchored as a new TAR version
          (<span className="mono">PUT /api/v1/TAR/{"{id}"}</span>). Earlier versions stay readable forever. VoltPass refuses to write on top of a
          version that no longer matches the chain, and refuses events your role may not record.
        </p>
      </div>
      <PassportPicker action="/service" selected={tarId} hint="The VIN search uses POST /api/v1/TAR/find on the Registry, so it also finds passports issued by other systems." />
      {sp.q && !tarId && <div className="card text-sm">No passport found in the Registry for “{sp.q}”.</div>}
      {p && tarId && tar && (
        <>
          <div className="card flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-semibold">{p.battery.model}</p>
              <p className="text-sm text-slate-600">{p.passportId} · version {tar.version} · last SoH {p.stateOfHealth ? `${p.stateOfHealth.pct} %` : "—"} · status {p.status}</p>
            </div>
            <Link href={`/p/${encodeURIComponent(tarId)}`} className="btn-ghost">Open passport</Link>
          </div>
          {p.status !== "original" ? (
            <div className="card text-sm">This passport is <b>{p.status}</b> and accepts no more events.</div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2">
              <div className="space-y-2">
                <h2 className="h2">Workshop</h2>
                <OrgGate roles={["workshop"]} back={back}>
                  {(org) => (
                    <div className="space-y-6">
                      <SignedForm orgId={org.id} registeredKeys={org.keys} endpoint={events} wrap="event" eventType="SOH_TEST" submitLabel={`Sign & anchor test as ${org.name}`}>
                        <h3 className="font-semibold">State-of-Health test</h3>
                        <div className="grid grid-cols-2 gap-2">
                          <In name="n:sohPct" label="SoH %" value="85.8" />
                          <In name="n:remainingKWh" label="Measured capacity kWh" value={String(Math.round(p.battery.ratedCapacityKWh * 0.858 * 10) / 10)} />
                          <In name="n:cycles" label="Cycles" value="720" />
                          <In name="n:odometerKm" label={p.battery.category === "INDUSTRIAL" ? "Odometer km (n/a)" : "Odometer km"} value={p.battery.category === "EV" ? "126000" : ""} required={p.battery.category === "EV"} />
                          <In name="n:socPct" label="State of charge at test %" value="60" />
                        </div>
                        <In name="method" label="Method" value={p.battery.category === "EV" ? "OBD BMS read-out + 30-min load test" : "BMS read-out + capacity test"} />
                        <In name="reportRef" label="Report ref." value="ATP-26-0104" />
                        <div>
                          <label className="label">Test report (PDF / photo, optional)</label>
                          <input type="file" name="evidence" className="input" accept="application/pdf,image/*" />
                          <p className="mt-1 text-[11px] text-slate-500">Stored by its SHA-256; the hash is signed and anchored with the event, so the file can never be swapped.</p>
                        </div>
                      </SignedForm>
                      <SignedForm orgId={org.id} registeredKeys={org.keys} endpoint={events} wrap="event" eventType="OWNERSHIP_TRANSFER" submitLabel="Sign & anchor handover" ghost>
                        <h3 className="font-semibold">Ownership transfer (handover inspection)</h3>
                        <div className="grid grid-cols-2 gap-2">
                          <In name="fromHolder" label="From" value={p.holder ?? "Auto Import Prishtina (dealer)"} />
                          <In name="toHolder" label="To" value="Private owner" />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="label">Reason</label>
                            <select name="reason" className="input" defaultValue="sale">
                              <option value="sale">Sale</option><option value="lease">Lease</option><option value="fleet">Fleet transfer</option><option value="inheritance">Inheritance</option><option value="other">Other</option>
                            </select>
                          </div>
                          <In name="n:odometerKm" label="Odometer km" value="126000" />
                        </div>
                        <input type="file" name="evidence" className="input" />
                      </SignedForm>
                      <SignedForm orgId={org.id} registeredKeys={org.keys} endpoint={events} wrap="event" eventType="REPAIR" submitLabel="Sign & anchor repair" ghost>
                        <h3 className="font-semibold">Repair</h3>
                        <In name="work" label="Work done" value="Replaced module 7 (cell imbalance)" />
                        <In name="partsReplaced" label="Parts" value="Module CF-M12, 1 pc" />
                        <input type="file" name="evidence" className="input" />
                      </SignedForm>
                      {!p.installedIn && !p.vehicle && p.battery.category === "EV" && (
                        <SignedForm orgId={org.id} registeredKeys={org.keys} endpoint={events} wrap="event" eventType="INSTALLED" submitLabel="Sign & anchor installation" ghost>
                          <h3 className="font-semibold">Install in vehicle</h3>
                          <input type="hidden" name="host" value="vehicle" />
                          <div className="grid grid-cols-3 gap-2">
                            <In name="vin" label="VIN" value="XKVP0EV24B0000912" />
                            <In name="make" label="Make" value="Arta" />
                            <In name="vehicleModel" label="Model" value="E-Compact 77" />
                          </div>
                        </SignedForm>
                      )}
                      {!p.installedIn && p.battery.category === "LMT" && (
                        <SignedForm orgId={org.id} registeredKeys={org.keys} endpoint={events} wrap="event" eventType="INSTALLED" submitLabel="Sign & anchor installation" ghost>
                          <h3 className="font-semibold">Install in e-bike / e-scooter</h3>
                          <input type="hidden" name="host" value="lmt" />
                          <div className="grid grid-cols-3 gap-2">
                            <In name="hostId" label="Frame number" value="RB-C28-104417" />
                            <In name="make" label="Make" value="Rruga Bikes" />
                            <In name="vehicleModel" label="Model" value="City 28 e-bike" />
                          </div>
                        </SignedForm>
                      )}
                      {!p.installedIn && p.battery.category === "INDUSTRIAL" && (
                        <SignedForm orgId={org.id} registeredKeys={org.keys} endpoint={events} wrap="event" eventType="INSTALLED" submitLabel="Sign & anchor installation" ghost>
                          <h3 className="font-semibold">Install at a site</h3>
                          <input type="hidden" name="host" value="site" />
                          <div className="grid grid-cols-2 gap-2">
                            <In name="hostId" label="Site / asset ID" value="SITE-XK-PR-0042" />
                            <In name="make" label="Operator" value="Diell Storage Ferizaj" />
                            <In name="vehicleModel" label="Application" value="Home solar storage" />
                            <In name="location" label="Location" value="Prishtina, XK" required={false} />
                          </div>
                        </SignedForm>
                      )}
                    </div>
                  )}
                </OrgGate>
              </div>
              <div className="space-y-2">
                <h2 className="h2">Customs</h2>
                <OrgGate roles={["customs"]} back={back}>
                  {(org) => (
                    <div className="space-y-6">
                      <SignedForm orgId={org.id} registeredKeys={org.keys} endpoint={events} wrap="event" eventType="IMPORTED" submitLabel={`Sign & anchor import as ${org.name}`}>
                        <h3 className="font-semibold">Import</h3>
                        <div className="grid grid-cols-3 gap-2">
                          <In name="origin" label="Origin (ISO)" value="DE" />
                          <In name="declaration" label="Declaration" value="XK-IM-2026-120551" />
                          <In name="vin" label="VIN" value={p.vehicle?.vin ?? ""} required={false} />
                        </div>
                      </SignedForm>
                      <SignedForm orgId={org.id} registeredKeys={org.keys} endpoint={events} wrap="event" eventType="EXPORTED" submitLabel="Sign & anchor export" ghost>
                        <h3 className="font-semibold">Export</h3>
                        <div className="grid grid-cols-2 gap-2">
                          <In name="destination" label="Destination (ISO)" value="AL" />
                          <In name="declaration" label="Declaration" value="XK-EX-2026-004417" />
                        </div>
                      </SignedForm>
                    </div>
                  )}
                </OrgGate>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function In({ name, label, value, required = true }: { name: string; label: string; value: string; required?: boolean }) {
  return (
    <div>
      <label className="label">{label}</label>
      <input name={name} defaultValue={value} className="input" required={required} />
    </div>
  );
}
