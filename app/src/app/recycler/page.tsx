import Link from "next/link";
import { recycleAction } from "../actions";
import { PassportPicker } from "@/components/PassportPicker";
import { Submit } from "@/components/Submit";
import { Flash } from "@/components/Flash";
import { SealedSections } from "@/components/SealedSections";
import { resolvePassport } from "@/lib/resolve";
import { verifyPassport } from "@/lib/verify";
import { VerifiedBadge } from "@/components/Badge";

export const dynamic = "force-dynamic";

export default async function Recycler({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const tarId = await resolvePassport(sp);
  const v = tarId ? await verifyPassport(tarId) : null;
  const p = v?.latest;
  return (
    <div className="space-y-6">
      <Flash error={sp.error} />
      <div>
        <p className="label">Step 5 · acting as Rikthim Recycling Mitrovicë</p>
        <h1 className="h1">End of life</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          The recycler opens the sealed composition and dismantling sections (select “Recycler” as reader), checks them against the digests anchored
          by the manufacturer, and records the recovered materials as the final version.
        </p>
      </div>
      <PassportPicker action="/recycler" selected={tarId} />
      {p && tarId && v && (
        <div className="grid gap-6 md:grid-cols-[1fr_340px]">
          <div className="card space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold">{p.battery.model}</p>
                <p className="text-sm text-slate-600">{p.passportId} · {p.battery.weightKg} kg · {p.battery.chemistry} · status {p.status}</p>
              </div>
              <VerifiedBadge ok={v.ok} />
            </div>
            {p.status === "recycled" ? (
              <p className="text-sm">Already recycled. <Link className="text-blue-700" href={`/p/${encodeURIComponent(tarId)}`}>Open passport</Link></p>
            ) : v.chain?.transferred ? (
              <p className="text-sm">This passport is frozen; the battery continues in its <Link className="text-blue-700" href={`/p/${encodeURIComponent(v.chain.successor)}`}>successor passport</Link>.</p>
            ) : (
              <form action={recycleAction} className="grid gap-3 md:grid-cols-4">
                <input type="hidden" name="tarId" value={tarId} />
                <div className="md:col-span-4"><label className="label">Process</label><input name="process" className="input" defaultValue="Mechanical pre-treatment + hydrometallurgy" /></div>
                <div><label className="label">Lithium kg</label><input name="li" className="input" defaultValue="6.2" /></div>
                <div><label className="label">Nickel kg</label><input name="ni" className="input" defaultValue="36.5" /></div>
                <div><label className="label">Cobalt kg</label><input name="co" className="input" defaultValue="4.6" /></div>
                <div><label className="label">Copper kg</label><input name="cu" className="input" defaultValue="28.9" /></div>
                <div className="md:col-span-4"><Submit>Record recycling & anchor final version</Submit></div>
              </form>
            )}
          </div>
          <SealedSections passportId={p.passportId} sealed={p.sealed} />
        </div>
      )}
    </div>
  );
}
