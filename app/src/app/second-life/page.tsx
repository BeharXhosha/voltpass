import Link from "next/link";
import { repurposeAction } from "../actions";
import { PassportPicker } from "@/components/PassportPicker";
import { Submit } from "@/components/Submit";
import { Flash } from "@/components/Flash";
import { resolvePassport } from "@/lib/resolve";
import { registry } from "@/lib/registry";
import type { BatteryPassport } from "@/lib/types";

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
        <p className="label">Step 4 · acting as Diell Storage Ferizaj (repurposer)</p>
        <h1 className="h1">Give the battery a second life</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          Under Art. 77(6) a repurposed battery gets a <b>new passport linked to the original</b>. VoltPass does it in three anchored steps:
          <span className="mono"> POST /TAR</span> for the new passport (with <span className="mono">predecessor</span>),
          <span className="mono"> PUT /TAR/{"{old}"}</span> to close the original, and <span className="mono">DCAPv2.replace(successor)</span> on the original&apos;s
          contract so it is frozen on-chain and nobody can add versions to it afterwards.
        </p>
      </div>
      <PassportPicker action="/second-life" selected={tarId} />
      {p && tarId && (
        p.status !== "original" ? (
          <div className="card text-sm">This passport is already <b>{p.status}</b>. <Link className="text-blue-700" href={`/p/${encodeURIComponent(tarId)}`}>Open it</Link>.</div>
        ) : (
          <form action={repurposeAction} className="card grid gap-4 md:grid-cols-2">
            <input type="hidden" name="tarId" value={tarId} />
            <div className="md:col-span-2 text-sm text-slate-600">
              Original: <b>{p.battery.model}</b> · {p.passportId} · last anchored SoH <b>{p.stateOfHealth?.pct ?? "—"} %</b>
            </div>
            <div><label className="label">New product</label><input name="model" className="input" defaultValue="Diell Home 60 · second-life home storage" /></div>
            <div><label className="label">Application</label><input name="application" className="input" defaultValue="Residential solar storage, Ferizaj" /></div>
            <div><label className="label">Usable capacity (kWh)</label><input name="capacity" className="input" defaultValue={Math.round(p.battery.ratedCapacityKWh * (p.stateOfHealth?.pct ?? 80) / 100 * 0.9)} /></div>
            <div><label className="label">SoH at repurposing %</label><input name="soh" className="input" defaultValue={p.stateOfHealth?.pct ?? 80} /></div>
            <div className="md:col-span-2"><Submit pendingText="New TAR + closing original + replace() on-chain…">Repurpose & link passports</Submit></div>
          </form>
        )
      )}
    </div>
  );
}
