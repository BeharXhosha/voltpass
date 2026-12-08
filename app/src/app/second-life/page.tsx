import Link from "next/link";
import { PassportPicker } from "@/components/PassportPicker";
import { Flash } from "@/components/Flash";
import { OrgGate } from "@/components/OrgGate";
import { SignedForm } from "@/components/client/SignedForm";
import { resolvePassport } from "@/server/resolve";
import { registry } from "@/server/clients";
import type { BatteryPassport } from "@/core/types";

export const dynamic = "force-dynamic";

export default async function SecondLife({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const tarId = await resolvePassport(sp);
  const tar = tarId ? await registry.get<BatteryPassport>(tarId, "load passport for repurposing") : null;
  const p = tar?.data;
  return (
    <div className="space-y-6">
      <Flash error={sp.error} />
      <div>
        <p className="label">Step 4 · repurposer</p>
        <h1 className="h1">Give the battery a second life</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          Under Art. 77(6) a repurposed battery gets a <b>new passport linked to the original</b>. You sign twice: the new passport
          (<span className="mono">POST /TAR</span>, with <span className="mono">predecessor</span>) and the closing event on the original
          (<span className="mono">PUT /TAR/{"{old}"}</span>). VoltPass then calls <span className="mono">DCAPv2.replace(successor)</span> on the original&apos;s
          contract, so it is frozen on-chain and nobody can add versions to it afterwards.
        </p>
      </div>
      <PassportPicker action="/second-life" selected={tarId} />
      {p && tarId && (
        p.status !== "original" ? (
          <div className="card text-sm">This passport is already <b>{p.status}</b>. <Link className="text-blue-700" href={`/p/${encodeURIComponent(tarId)}`}>Open it</Link>.</div>
        ) : (
          <OrgGate roles={["repurposer"]} back={`/second-life?id=${encodeURIComponent(tarId)}`}>
            {(org) => (
              <SignedForm orgId={org.id} registeredKeys={org.keys} endpoint={`/api/v1/passports/${encodeURIComponent(tarId)}/repurpose`} wrap="none" eventType="REPURPOSED_FROM" submitLabel="Sign both & link passports" className="card grid gap-4 md:grid-cols-2">
                <div className="md:col-span-2 text-sm text-slate-600">
                  Original: <b>{p.battery.model}</b> · {p.passportId} · last anchored SoH <b>{p.stateOfHealth?.pct ?? "—"} %</b>
                </div>
                <div><label className="label">New product</label><input name="model" className="input" defaultValue="Diell Home 60 · second-life home storage" /></div>
                <div><label className="label">Application</label><input name="application" className="input" defaultValue="Residential solar storage, Ferizaj" /></div>
                <div><label className="label">Usable capacity (kWh)</label><input name="n:ratedCapacityKWh" className="input" defaultValue={Math.round(p.battery.ratedCapacityKWh * (p.stateOfHealth?.pct ?? 80) / 100 * 0.9)} /></div>
              </SignedForm>
            )}
          </OrgGate>
        )
      )}
    </div>
  );
}
